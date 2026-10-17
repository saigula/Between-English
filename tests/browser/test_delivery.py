"""Verify the packaged app with isolated native storage over HTTP and moved file://.

Network failures are intentional in failure contexts. Unexpected JavaScript errors
are always failures; console resource errors are reported separately.
"""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Thread
from urllib.parse import urljoin, urlparse
import json, os, re, shutil, time
from playwright.sync_api import sync_playwright

R = Path(__file__).resolve().parents[2]
DIST = R / 'dist'
KEY = 'between_listening_v2'
CHAPTERS = json.loads((R / 'data/chapters.json').read_text())
BY_ID = {c['id']: c for c in CHAPTERS}
MANIFEST = json.loads((R / 'build/content-manifest.json').read_text())


def resource_path(resource):
    return '/' + resource['path'].lstrip('/')


DICTIONARY = resource_path(MANIFEST['dictionary'])
CHAPTER_PATHS = {cid: resource_path(ref) for cid, ref in MANIFEST['chapters'].items()}
CONTENT_PATHS = set(CHAPTER_PATHS.values()) | {DICTIONARY}
report = {'http': {}, 'movedFile': {}, 'pageErrors': [], 'intentionalResourceErrors': []}


class StaticFiles(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def copyfile(self, source, output):
        # Closing an isolated context cancels in-flight audio responses.
        try:
            super().copyfile(source, output)
        except (BrokenPipeError, ConnectionResetError):
            pass


def session(**values):
    return {'position': 0, 'stage': 0, 'note': '', 'passage': 0,
            'drafts': {}, 'events': [], 'marks': [], 'companion': False,
            'showTranscript': True, **values}


def history():
    return {'version': 2, 'active': 'alice-1', 'words': ['book'],
            'sessions': {
                'alice-1': session(note='A book, kept in a personal note.'),
                'alice-2': session(stage=3, drafts={
                    '0': {'first': 'A book, my first saved attempt.',
                          'current': 'A book, my revised saved attempt.'}})},
            'clips': [{'chapter': 'wilde-1', 'paragraph': 0}]}


def saved(page):
    return page.evaluate('(key)=>localStorage.getItem(key)', KEY)


def state(page):
    raw = saved(page)
    return None if raw is None else json.loads(raw)


def wait_route(page, name):
    page.wait_for_function('''name => {
      const main = document.querySelector('main');
      return main && main.dataset.route === name && main.dataset.location === location.hash &&
        main.getAttribute('aria-busy') !== 'true';
    }''', arg=name)


def route(page, path, name=None):
    # Wait for hashchange dispatch, including when two notebook views share a route name.
    page.evaluate('''path => new Promise(resolve => {
      const target = '#/' + path;
      if (location.hash === target) return resolve();
      addEventListener('hashchange', () => resolve(), {once: true});
      location.hash = target;
    })''', path)
    if name:
        wait_route(page, name)


def stage(page, number):
    page.locator(f'button[data-stage="{number}"]').click()
    if page.locator('#confirm-read').evaluate('dialog => dialog.open'):
        page.locator('[data-action="confirm-read"]').click()
    assert page.locator(f'button[data-stage="{number}"]').get_attribute('aria-current') == 'step'


def content_requests(requests):
    return [canonical for path in requests for canonical in CONTENT_PATHS
            if path == canonical or path.endswith(canonical)]


def watch(page, *, intentional=False):
    requests, errors = [], []
    def requested(request):
        parsed = urlparse(request.url)
        requests.append(parsed.path)
        assert parsed.scheme not in ['http', 'https'] or parsed.hostname == '127.0.0.1', request.url
    page.on('request', requested)
    page.on('pageerror', lambda error: errors.append(str(error)))
    if intentional:
        page.on('console', lambda message: report['intentionalResourceErrors'].append(message.text)
                if message.type == 'error' else None)
    return requests, errors


def open_page(browser, url, initial=None, *, intentional=False):
    context = browser.new_context(viewport={'width': 1440, 'height': 1000}, accept_downloads=True)
    page = context.new_page()
    if initial is not None:
        page.add_init_script(f'localStorage.setItem({json.dumps(KEY)}, {json.dumps(initial)});')
    requests, errors = watch(page, intentional=intentional)
    page.goto(url)
    return context, page, requests, errors


def original_text(locator):
    return locator.evaluate('''el => {
      const copy = el.cloneNode(true);
      copy.querySelectorAll('rt').forEach(rt => rt.remove());
      return copy.textContent;
    }''')


def finish(context, errors):
    report['pageErrors'].extend(errors)
    assert not errors, errors
    context.close()


def check_initial_and_player(browser, base):
    context, page, requests, errors = open_page(browser, base)
    page.wait_for_selector('.landing-hero')
    assert saved(page) is None
    assert content_requests(requests) == [], content_requests(requests)
    route(page, 'library', 'library')
    assert page.locator('[data-library-carousel]').count() == 1
    assert page.locator('[data-carousel-slide]').count() == 5
    assert page.locator('.chapter-card, #library-filter').count() == 0
    route(page, 'story/alice-1', 'story/alice-1')
    assert content_requests(requests) == [], content_requests(requests)
    assert saved(page) is None
    route(page, 'room/alice-1', 'room/alice-1')
    assert page.locator('#note').count() == 0
    assert page.locator('button[data-stage="0"]').get_attribute('aria-current') == 'step'
    page.wait_for_function('Number(document.querySelector("#seek").max)>1')
    assert sorted(content_requests(requests)) == sorted([CHAPTER_PATHS['alice-1'], DICTIONARY])
    page.locator('#play').click()
    page.wait_for_function('Number(document.querySelector("#seek").value)>0.3')
    before = float(page.locator('#seek').input_value())
    route(page, 'library', 'library')
    page.wait_for_function('(before)=>Number(document.querySelector("#seek").value)>before+.3', arg=before)
    assert page.locator('#play').get_attribute('aria-label') == '暂停'
    route(page, 'room/alice-1', 'room/alice-1')
    assert page.locator('#play').get_attribute('aria-label') == '暂停'
    page.locator('#play').click()
    assert sorted(content_requests(requests)) == sorted([CHAPTER_PATHS['alice-1'], DICTIONARY])
    for path in requests:
        assert not path.endswith('.json'), path  # Manifest is compiled; no file:// fetch fallback.
    scripts = page.locator('script[src]').evaluate_all('(els)=>els.map(e=>e.getAttribute("src"))')
    styles = page.locator('link[rel="stylesheet"]').evaluate_all('(els)=>els.map(e=>e.getAttribute("href"))')
    assert any(re.search(r'app[.-][a-f0-9]{8,}\.js$', value) for value in scripts), scripts
    assert len(styles) == 1 and re.search(r'app[.-][a-f0-9]{8,}\.css$', styles[0]), styles
    cache_headers = {}
    for asset in [scripts[0], styles[0], MANIFEST['chapters']['alice-1']['path'], MANIFEST['dictionary']['path']]:
        response = page.request.get(urljoin(base, asset))
        assert response.status == 200 and response.headers.get('last-modified'), asset
        cached = page.request.get(urljoin(base, asset), headers={'If-Modified-Since': response.headers['last-modified']})
        assert cached.status == 304, (asset, cached.status)
        cache_headers[asset] = {'lastModified': response.headers['last-modified'], 'conditionalStatus': cached.status}
    report['http']['initialContentRequests'] = []
    report['http']['roomContentRequests'] = content_requests(requests)
    report['http']['playbackAcrossRoutes'] = True
    report['http']['contentReusedWithoutNewRequest'] = True
    report['http']['hashedScriptAndStyles'] = True
    report['http']['staticServerConditionalCache'] = cache_headers
    report['http']['externalRequests'] = []
    finish(context, errors)


def check_delayed_navigation(browser, base):
    context, page, requests, errors = open_page(browser, base + '#/library')
    wait_route(page, 'library')
    pending = []
    pattern = '**' + CHAPTER_PATHS['alice-1']
    page.route(pattern, lambda intercepted: pending.append(intercepted))
    route(page, 'room/alice-1')
    page.wait_for_selector('main[aria-busy="true"]')
    page.wait_for_function('document.querySelector("main").getAttribute("aria-busy")==="true"')
    assert pending
    assert saved(page) is None
    route(page, 'room/alice-2', 'room/alice-2')
    current = state(page)
    assert current['active'] == 'alice-2' and set(current['sessions']) == {'alice-2'}
    pending.pop().fulfill(status=200, content_type='text/javascript',
                         body=(DIST / MANIFEST['chapters']['alice-1']['path']).read_bytes())
    page.wait_for_timeout(250)
    wait_route(page, 'room/alice-2')
    current = state(page)
    assert current['active'] == 'alice-2' and set(current['sessions']) == {'alice-2'}
    assert page.locator('#track-title').get_attribute('href') == '#/room/alice-2'
    report['http']['staleChapterCannotCommitRouteOrSession'] = True
    finish(context, errors)


def check_resource_failure(browser, base, kind, resource):
    original = json.dumps(history(), ensure_ascii=False)
    context = browser.new_context(viewport={'width': 1440, 'height': 1000})
    page = context.new_page()
    page.add_init_script(f'localStorage.setItem({json.dumps(KEY)}, {json.dumps(original)});')
    requests, errors = watch(page, intentional=True)
    pattern = '**' + resource
    pending = []
    if kind == '404':
        page.route(pattern, lambda intercepted: intercepted.fulfill(status=404, body='missing'))
    elif kind == 'no-registration':
        page.route(pattern, lambda intercepted: intercepted.fulfill(status=200,
                   content_type='text/javascript', body='/* intentionally missing registration */'))
    elif kind == 'timeout':
        page.route(pattern, lambda intercepted: pending.append(intercepted))
    else:
        page.route(pattern, lambda intercepted: intercepted.abort('connectionfailed'))
    page.goto(base + '#/library')
    wait_route(page, 'library')
    assert content_requests(requests) == [], content_requests(requests)
    started = time.monotonic()
    route(page, 'room/alice-3')
    page.wait_for_selector('[data-action="retry-route"]')
    elapsed = time.monotonic() - started
    assert page.locator('main').get_attribute('aria-busy') != 'true'
    assert saved(page) == original, kind
    assert 'alice-3' not in state(page)['sessions']
    assert state(page)['active'] == 'alice-1'
    if kind == 'timeout':
        assert pending and 19 <= elapsed < 30, elapsed
        pending.pop().abort()
    page.unroute(pattern)
    page.locator('[data-action="retry-route"]').click()
    wait_route(page, 'room/alice-3')
    assert state(page)['active'] == 'alice-3'
    assert state(page)['sessions']['alice-1'] == history()['sessions']['alice-1']
    assert state(page)['clips'] == history()['clips']
    assert state(page)['sessions']['alice-2']['drafts'] == history()['sessions']['alice-2']['drafts']
    failure = {'kind': kind, 'path': resource}
    if kind == 'timeout': failure['elapsedSeconds'] = round(elapsed, 2)
    report['http'].setdefault('recoverableResourceFailures', []).append(failure)
    finish(context, errors)


def check_import_without_transcripts(browser, base):
    context, page, requests, errors = open_page(browser, base + '#/about')
    wait_route(page, 'about')
    assert content_requests(requests) == []
    valid = history()
    count = len(BY_ID['alice-1']['paragraphs'])
    valid['sessions']['alice-1']['passage'] = count - 1
    valid['sessions']['alice-1']['marks'] = [{'start': 0, 'end': 1, 'paragraph': count - 1}]
    valid['sessions']['alice-1']['drafts'][str(count - 1)] = {'first': 'Saved', 'current': 'Saved'}
    valid['clips'] = [{'chapter': 'alice-1', 'paragraph': count - 1}]
    for boundary in ['passage', 'mark', 'draft', 'clip']:
        candidate = json.loads(json.dumps(valid))
        saved_session = candidate['sessions']['alice-1']
        if boundary == 'passage': saved_session['passage'] = count
        elif boundary == 'mark': saved_session['marks'][0]['paragraph'] = count
        elif boundary == 'draft': saved_session['drafts'][str(count)] = saved_session['drafts'].pop(str(count - 1))
        else: candidate['clips'][0]['paragraph'] = count
        page.locator('#toast').evaluate('(el)=>el.hidden=true')
        page.locator('#import-file').set_input_files({'name': 'invalid.json', 'mimeType': 'application/json',
                                                     'buffer': json.dumps(candidate).encode()})
        page.wait_for_selector('#toast:not([hidden])')
        assert not page.locator('#confirm-import').is_visible(), boundary
        assert saved(page) is None
    page.locator('#import-file').set_input_files({'name': 'valid.json', 'mimeType': 'application/json',
                                                 'buffer': json.dumps(valid).encode()})
    page.wait_for_selector('#confirm-import[open]')
    page.locator('[data-action="cancel-import"]').click()
    assert saved(page) is None and content_requests(requests) == []
    report['http']['metadataValidatesImportBoundaries'] = ['passage', 'mark', 'draft', 'clip']
    report['http']['validLastParagraphBackupDoesNotRequireTranscript'] = True
    finish(context, errors)


def check_word_context_import(browser, base):
    original = json.dumps(history(), ensure_ascii=False)
    candidate = history()
    candidate['wordContexts'] = [{'chapter': 'alice-1', 'paragraph': 0,
        'word': 'bank', 'sourceQuote': 'on the bank',
        'sourceSentence': BY_ID['alice-1']['paragraphs'][0],
        'meaning': None, 'partOfSpeech': None, 'senseId': None, 'addedAt': 1}]
    invalid = json.loads(json.dumps(candidate))
    invalid['wordContexts'][0].update(sourceQuote='bank of the moon',
                                    sourceSentence='Alice sat at the bank of the moon.')
    context, page, requests, errors = open_page(browser, base + '#/about', original)
    wait_route(page, 'about')
    assert content_requests(requests) == [] and saved(page) == original
    page.locator('#import-file').set_input_files({'name': 'invented-context.json',
        'mimeType': 'application/json', 'buffer': json.dumps(invalid).encode()})
    page.wait_for_selector('#toast:not([hidden])')
    assert '语境生词记录无效' in page.locator('#toast').inner_text()
    assert content_requests(requests) == [CHAPTER_PATHS['alice-1']]
    assert not page.locator('#confirm-import').is_visible() and saved(page) == original
    page.locator('#import-file').set_input_files({'name': 'valid-context.json',
        'mimeType': 'application/json', 'buffer': json.dumps(candidate).encode()})
    page.wait_for_selector('#confirm-import[open]')
    assert saved(page) == original
    page.locator('[data-action="cancel-import"]').click()
    assert saved(page) == original and not page.locator('#confirm-import').is_visible()
    finish(context, errors)

    context, page, requests, errors = open_page(browser, base + '#/about', original,
                                               intentional=True)
    wait_route(page, 'about')
    assert content_requests(requests) == []
    pattern = '**' + CHAPTER_PATHS['alice-1']
    page.route(pattern, lambda intercepted: intercepted.fulfill(status=404, body='missing'))
    page.locator('#import-file').set_input_files({'name': 'unavailable-context.json',
        'mimeType': 'application/json', 'buffer': json.dumps(candidate).encode()})
    page.wait_for_selector('#toast:not([hidden])')
    assert '内容文件无法读取' in page.locator('#toast').inner_text()
    assert not page.locator('#confirm-import').is_visible() and saved(page) == original
    assert content_requests(requests) == [CHAPTER_PATHS['alice-1']]
    page.unroute(pattern)
    page.locator('#import-file').set_input_files({'name': 'recovered-context.json',
        'mimeType': 'application/json', 'buffer': json.dumps(candidate).encode()})
    page.wait_for_selector('#confirm-import[open]')
    assert saved(page) == original
    page.locator('[data-action="confirm-import"]').click()
    page.wait_for_function('(key)=>JSON.parse(localStorage.getItem(key)).wordContexts?.length===1', arg=KEY)
    wait_route(page, 'about')
    assert state(page) == candidate
    assert state(page)['sessions']['alice-2']['drafts']['0']['first'] == history()['sessions']['alice-2']['drafts']['0']['first']
    assert content_requests(requests) == [CHAPTER_PATHS['alice-1'], CHAPTER_PATHS['alice-1']]
    report['http']['wordContextImport'] = {
        'loadsReferencedSourceBeforeConfirmation': True, 'inventedSourceRejectedWithoutWrite': True,
        'explicitConfirmationAndCancelProtection': True, 'missingSourceRejectedWithoutWrite': True,
        'retryAfterSourceRecovery': True, 'firstAttemptAndContextPreserved': True,
        'fields': list(candidate['wordContexts'][0])}
    finish(context, errors)


def check_history_views(browser, base):
    original = json.dumps(history(), ensure_ascii=False)
    context, page, requests, errors = open_page(browser, base + '#/library', original)
    wait_route(page, 'library')
    assert content_requests(requests) == [] and saved(page) == original
    route(page, 'notebook?view=notes', 'notebook')
    assert 'personal note' in page.locator('.saved-notes').inner_text()
    assert page.locator('.saved-notes [data-word="book"] rt').count() == 0
    assert content_requests(requests) == [DICTIONARY]
    route(page, 'notebook?view=attempts', 'notebook')
    assert 'first saved attempt' in page.locator('.attempt-list').inner_text()
    page.locator('.attempt-card details').evaluate('(el)=>el.open=true')
    assert original_text(page.locator('.attempt-card details p')) == BY_ID['alice-2']['paragraphs'][0]
    assert content_requests(requests) == [DICTIONARY, CHAPTER_PATHS['alice-2']]
    route(page, 'notebook?view=clips', 'notebook')
    assert original_text(page.locator('.clipping blockquote')) == BY_ID['wilde-1']['paragraphs'][0]
    assert content_requests(requests) == [DICTIONARY, CHAPTER_PATHS['alice-2'], CHAPTER_PATHS['wilde-1']]
    assert saved(page) == original
    with page.expect_download() as pending:
        page.locator('[data-action="export-notes"]').click()
    text = Path(pending.value.path()).read_text()
    assert 'personal note' in text and BY_ID['wilde-1']['paragraphs'][0] in text
    report['http']['historyRestoredWithCatalogOnly'] = True
    report['http']['notebookOnlyLoadsReferencedTranscripts'] = content_requests(requests)
    finish(context, errors)


def check_export_snapshot_during_restore(browser, base):
    original = json.dumps(history(), ensure_ascii=False)
    context, page, requests, errors = open_page(browser, base + '#/notebook?view=notes', original)
    wait_route(page, 'notebook')
    assert content_requests(requests) == [DICTIONARY]
    pending = []
    page.route('**' + CHAPTER_PATHS['wilde-1'], lambda intercepted: pending.append(intercepted))
    with page.expect_request('**' + CHAPTER_PATHS['wilde-1']):
        page.locator('[data-action="export-notes"]').click()
    assert pending
    route(page, 'about', 'about')
    replacement = {'version': 2, 'active': None, 'sessions': {}, 'words': [],
                   'clips': [{'chapter': 'alice-3', 'paragraph': 0}]}
    page.locator('#import-file').set_input_files({'name': 'replacement.json', 'mimeType': 'application/json',
                                                 'buffer': json.dumps(replacement).encode()})
    page.wait_for_selector('#confirm-import[open]')
    page.locator('[data-action="confirm-import"]').click()
    page.wait_for_function('(key)=>JSON.parse(localStorage.getItem(key)).clips[0].chapter==="alice-3"', arg=KEY)
    wait_route(page, 'about')
    assert state(page) == replacement
    assert CHAPTER_PATHS['alice-3'] not in content_requests(requests)
    with page.expect_download() as downloaded:
        pending.pop().fulfill(status=200, content_type='text/javascript',
                             body=(DIST / MANIFEST['chapters']['wilde-1']['path']).read_bytes())
    exported = Path(downloaded.value.path()).read_text()
    assert 'personal note' in exported and BY_ID['wilde-1']['paragraphs'][0] in exported
    assert BY_ID['alice-3']['paragraphs'][0] not in exported
    assert state(page) == replacement
    report['http']['exportKeepsSnapshotDuringImportRestore'] = True
    finish(context, errors)


def check_moved_file(browser):
    with TemporaryDirectory(prefix='between-delivery-') as temporary:
        moved = Path(temporary) / 'Moved listening room'
        shutil.copytree(DIST, moved)
        context, page, requests, errors = open_page(browser, (moved / 'index.html').as_uri())
        urls = page.evaluate('performance.getEntriesByType("resource").map(entry=>entry.name)')
        page.on('request', lambda request: urls.append(request.url))
        page.wait_for_selector('.landing-hero')
        assert saved(page) is None and content_requests(requests) == []
        assert page.locator('.seal-scene .seal').is_visible()
        route(page, 'room/alice-1', 'room/alice-1')
        assert sorted(content_requests(requests)) == sorted([CHAPTER_PATHS['alice-1'], DICTIONARY])
        page.locator('#play').click()
        page.wait_for_function('Number(document.querySelector("#seek").value)>.3')
        page.locator('#play').click()
        stage(page, 1)
        assert not page.locator('.full-transcript').evaluate('el => el.open')
        page.locator('.room-tools > summary').click()
        page.locator('#note').fill('Moved offline record')
        page.locator('.full-transcript > summary').click()
        assert page.locator('.paragraph').count() == len(BY_ID['alice-1']['paragraphs'])
        page.locator('#word-mode').click()
        page.locator('.word-token[data-word="book"]').first.click()
        assert page.locator('#word-title').inner_text() == 'book'
        page.keyboard.press('Escape')
        page.wait_for_function('!history.state?.betweenWord')
        page.reload()
        wait_route(page, 'room/alice-1')
        assert page.locator('#note').input_value() == 'Moved offline record'
        assert not [url for url in urls if url.startswith(('http:', 'https:'))]
        # Every file request is resolved against the copied artifact, never the source checkout.
        assert all(str(R) not in url for url in urls)
        assert all(url.startswith(moved.as_uri() + '/') for url in urls)
        report['movedFile'] = {'directoryRelocation': True, 'landingCreatesNoRecord': True,
                               'localIllustration': True, 'lazyChapterAndDictionary': True,
                               'bundledAudioPlays': True, 'nativeStorageReload': True, 'externalRequests': []}
        finish(context, errors)


assert (DIST / 'index.html').is_file(), 'Build dist before running delivery checks'
server = ThreadingHTTPServer(('127.0.0.1', 0), partial(StaticFiles, directory=str(DIST)))
thread = Thread(target=server.serve_forever, daemon=True)
thread.start()
try:
    with sync_playwright() as playwright:
        candidates = [os.environ.get('BETWEEN_BROWSER'), shutil.which('chromium'),
                      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome']
        executable = next((path for path in candidates if path and Path(path).exists()), None)
        browser = playwright.chromium.launch(**({'executable_path': executable} if executable else {}),
                                             args=['--no-sandbox'])
        base = f'http://127.0.0.1:{server.server_port}/index.html'
        check_initial_and_player(browser, base)
        check_delayed_navigation(browser, base)
        for kind in ['404', 'no-registration', 'connection-aborted']:
            for resource in [CHAPTER_PATHS['alice-3'], DICTIONARY]:
                check_resource_failure(browser, base, kind, resource)
        check_resource_failure(browser, base, 'timeout', CHAPTER_PATHS['alice-3'])
        check_import_without_transcripts(browser, base)
        check_word_context_import(browser, base)
        check_history_views(browser, base)
        check_export_snapshot_during_restore(browser, base)
        check_moved_file(browser)
        browser.close()
finally:
    server.shutdown()
    server.server_close()
    thread.join()

(R / 'qa/reports/delivery-report.json').write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n')
print('PASS: packaged HTTP and moved file://, lazy resources, stale routes, seven recoverable failures, protected history and imports.')
