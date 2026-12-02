"""Real library discovery, nine board filters, and local audio; isolated contexts contain no seed progress."""
from pathlib import Path
from urllib.parse import urlparse
import hashlib, json, math, os, re, shutil, subprocess, sys
from playwright.sync_api import sync_playwright

R = Path(__file__).resolve().parents[2]
DIST = R / 'dist'
CHAPTERS = json.loads((R / 'data/chapters.json').read_text())
BY_ID = {c['id']: c for c in CHAPTERS}
SOURCES = {s['id']: s for s in json.loads((R / 'data/sources.json').read_text())['recordings']}
KEY = 'between_listening_v2'
REPORT = {'status': 'running', 'layouts': [], 'categories': [], 'pageErrors': [],
          'limits': ['Browser viewport and keyboard checks do not replace device, screen reader or human listening acceptance.',
                     'Native Chromium mouse-wheel input is not a phone touch gesture test.',
                     'MP3 prefix decoding and native playback do not prove full-content alignment or learning gains.']}


def audit_audio():
    import imageio_ffmpeg
    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    rows = []
    for chapter in CHAPTERS:
        source = SOURCES[chapter['id']]
        path = R / chapter['audio']
        assert source['path'] == chapter['audio'] and path.is_file()
        assert hashlib.sha256(path.read_bytes()).hexdigest() == source['sha256']
        result = subprocess.run([ffmpeg, '-hide_banner', '-i', str(path), '-t', '0.1', '-f', 'null', '-'],
                                capture_output=True, text=True, check=True)
        assert 'Audio: mp3' in result.stderr, chapter['id']
        match = re.search(r'Duration: (\d+):(\d+):(\d+\.\d+)', result.stderr)
        assert match, chapter['id']
        h, m, s = map(float, match.groups())
        duration = h * 3600 + m * 60 + s
        assert abs(duration - chapter['duration']) <= .5, chapter['id']
        rows.append({'chapter': chapter['id'], 'path': chapter['audio'], 'bytes': path.stat().st_size,
                     'sha256Verified': True, 'codec': 'mp3', 'decodedPrefixSeconds': .1,
                     'mediaDurationSeconds': duration, 'catalogDurationSeconds': chapter['duration']})
    REPORT['audioFiles'] = {'count': len(rows), 'totalBytes': sum(r['bytes'] for r in rows),
                            'mediaDurationSeconds': sum(r['mediaDurationSeconds'] for r in rows), 'recordings': rows}


def wait_route(page, name):
    page.wait_for_function('''name => {
      const main = document.querySelector('#main');
      return main?.dataset.route === name && main.dataset.location === location.hash &&
        main.getAttribute('aria-busy') !== 'true';
    }''', arg=name)


def route(page, path):
    page.evaluate('path => location.hash = "#/" + path', path)
    wait_route(page, path.split('?')[0].split('/')[0])


def open_page(browser, base, viewport, reduced=True):
    context = browser.new_context(viewport=viewport, reduced_motion='reduce' if reduced else 'no-preference')
    page = context.new_page()
    page.set_default_timeout(15000)
    errors, requests = [], []
    page.on('pageerror', lambda error: errors.append(str(error)))
    def request(record):
        parsed = urlparse(record.url)
        assert parsed.scheme not in ('http', 'https') or parsed.hostname == '127.0.0.1', record.url
        requests.append(parsed.path)
    page.on('request', request)
    page.add_init_script('''(() => {
      window.__qaAudios = []; window.__qaAudioPlays = 0;
      const NativeAudio = window.Audio;
      window.Audio = function(...args) {
        const audio = new NativeAudio(...args);
        audio.addEventListener('play', () => window.__qaAudioPlays++);
        window.__qaAudios.push(audio); return audio;
      };
      window.Audio.prototype = NativeAudio.prototype;
    })();''')
    page.goto(base + '#/library', wait_until='domcontentloaded')
    wait_route(page, 'library')
    return context, page, errors, requests


def finish(context, errors):
    REPORT['pageErrors'].extend(errors)
    assert not errors, errors
    context.close()


def no_progress(page):
    assert page.evaluate('(key) => localStorage.getItem(key)', KEY) is None
    assert page.evaluate('() => window.__qaAudioPlays === 0 && window.__qaAudios.every(a => a.paused && !a.currentSrc)')


def no_overflow(page, name):
    box = page.evaluate('''() => ({width: innerWidth,
      scrollWidth: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth)})''')
    assert box['scrollWidth'] <= box['width'] + 1, (name, box)
    REPORT['layouts'].append({'name': name, **box})


def matching(filters):
    result = []
    for c in CHAPTERS:
        if any(filters.get(k, 'all') not in ('all', c[k]) for k in ('topic', 'collection', 'difficulty')): continue
        length = filters.get('length', 'all')
        if length == 'short' and c['duration'] > 300: continue
        if length == 'medium' and not 300 < c['duration'] <= 450: continue
        if length == 'long' and c['duration'] <= 450: continue
        result.append(c['id'])
    return sorted(result)


def check_categories(page):
    choices = page.locator('.board-choice').evaluate_all(
        'els => els.map(e => ({id: e.dataset.category, count: Number(e.querySelector(".fine").textContent.replace(/\\D+/g, ""))}))'
    )
    assert [x['id'] for x in choices] == [f'c0{i}' for i in range(1, 10)]
    for choice in choices:
        board = choice['id']
        expected = matching({'collection': board})
        assert len(expected) == choice['count'] and expected
        page.locator(f'.board-choice[data-category="{board}"]').click()
        page.wait_for_function('id => document.querySelector(`.board-choice[data-category="${id}"]`)?.getAttribute("aria-current") === "page"', arg=board)
        actual = []
        pages = math.ceil(len(expected) / 10)
        for p_num in range(1, pages + 1):
            if p_num > 1:
                page.locator('#library-page').select_option(f'#/library?collection={board}&page={p_num}')
                page.wait_for_function('n => document.querySelector("#main")?.dataset.location?.includes("page=" + n)', arg=p_num)
            actual.extend(page.locator('.article-card').evaluate_all('els => els.map(e => e.dataset.chapter)'))
        assert actual == expected, (board, actual, expected)
        REPORT['categories'].append({'id': board, 'count': choice['count'], 'actualChapters': actual})
        no_overflow(page, 'board/' + board)
    page.locator('.board-clear').click()
    page.wait_for_function('() => document.querySelector(".board-clear")?.getAttribute("aria-current") === "page"')
    no_progress(page)


def check_filters(page):
    page.locator('#catalog-filter-toggle').click()
    assert page.locator('#catalog-filter-fields').is_visible()
    page.locator('#difficulty-filter').select_option('lighter')
    page.wait_for_function('() => location.hash.includes("difficulty=lighter")')
    expected_lighter = matching({'difficulty': 'lighter'})
    assert str(len(expected_lighter)) in page.locator('#catalog-heading').inner_text()
    page.locator('#length-filter').select_option('short')
    page.wait_for_function('() => location.hash.includes("length=short")')
    expected_short_lighter = matching({'difficulty': 'lighter', 'length': 'short'})
    assert str(len(expected_short_lighter)) in page.locator('#catalog-heading').inner_text()
    page.locator('#library-search').fill('冰岛')
    page.get_by_role('button', name='搜索', exact=True).click()
    page.wait_for_function('() => document.querySelectorAll(".article-card").length === 0 || document.querySelector("#catalog-heading")')
    page.get_by_role('link', name='重置筛选', exact=True).click()
    page.wait_for_function('() => document.querySelector("#main")?.dataset.location === "#/library"')
    assert str(len(CHAPTERS)) in page.locator('#catalog-heading').inner_text()
    no_progress(page)


def check_catalog_scroll(page):
    steps = [
        ('.board-choice[data-category="c07"]', '#/library?collection=c07'),
        ('.catalog-pages [aria-label="下一页"]', '#/library?collection=c07&page=2'),
        ('.catalog-pages [aria-label="上一页"]', '#/library?collection=c07'),
        ('#library-page', '#/library?collection=c07&page=2'),
        ('.catalog-pages [aria-label="下一页"]', '#/library?collection=c07&page=3'),
        ('.board-choice[data-category="c01"]', '#/library?collection=c01'),
    ]
    for selector, destination in steps:
        control = page.locator(selector)
        control.scroll_into_view_if_needed()
        before = page.evaluate('() => [window.scrollY, document.querySelector("#main").scrollTop]')
        if selector == '#library-page':
            control.select_option(destination)
        else:
            control.click()
        page.wait_for_function('hash => document.querySelector("#main").dataset.location === hash', arg=destination)
        after = page.evaluate('''() => new Promise(resolve => requestAnimationFrame(() => resolve(
          [document.scrollingElement, document.querySelector('#main')].map(scroller => ({
            top: scroller.scrollTop, max: scroller.scrollHeight - scroller.clientHeight,
          }))
        )))''')
        for top, scroller in zip(before, after):
            assert abs(scroller['top'] - min(top, scroller['max'])) <= 2, (selector, before, after)
    no_progress(page)


def check_playback(browser, base):
    context, page, errors, requests = open_page(browser, base, {'width': 1440, 'height': 1000})
    route(page, 'listen/c01-23')
    page.wait_for_function('() => Number(document.querySelector("#listen-seek")?.max) > 1')
    assert page.evaluate('() => window.__qaAudioPlays') == 0
    page.locator('#listen-play').click()
    page.wait_for_function('() => Number(document.querySelector("#listen-seek")?.value) > 0.3')
    before = float(page.locator('#listen-seek').input_value())
    route(page, 'library')
    page.wait_for_selector('#mini-player:not([hidden])')
    page.wait_for_timeout(450)
    assert page.locator('#mini-play').get_attribute('aria-label') == '暂停'
    assert page.locator('.resume-banner').count() == 1
    route(page, 'about')
    route(page, 'listen/c01-23')
    page.wait_for_function('(before) => Number(document.querySelector("#listen-seek")?.value) > before + 0.3', arg=before)
    media = page.evaluate('''() => ({instances: __qaAudios.length, plays: __qaAudioPlays,
      source: __qaAudios[0].currentSrc, paused: __qaAudios[0].paused,
      chapters: Object.keys(JSON.parse(localStorage.between_listening_v2).sessions)})''')
    assert media['instances'] == 1 and media['plays'] == 1 and not media['paused']
    assert media['source'].endswith('/' + CHAPTERS[0]['audio']) and media['chapters'] == ['c01-23']
    page.locator('#listen-play').click()
    REPORT['nativePlaybackAcrossRoutes'] = media
    finish(context, errors)


REPORT_PATH = R / 'qa/reports/library-discovery-report.json'
REPORT_PATH.parent.mkdir(parents=True, exist_ok=True)
REPORT_PATH.write_text(json.dumps(REPORT, ensure_ascii=False, indent=2) + '\n')
server = None
try:
    audit_audio()
    (R / 'qa/screenshots').mkdir(parents=True, exist_ok=True)
    server = subprocess.Popen([sys.executable, 'tools/serve.py', str(DIST), '--port', '0'], cwd=R,
                              stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True)
    port = int(server.stdout.readline())
    base = f'http://127.0.0.1:{port}/index.html'
    with sync_playwright() as playwright:
        candidates = [os.environ.get('BETWEEN_BROWSER'), shutil.which('chromium'), '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome']
        executable = next((p for p in candidates if p and Path(p).exists()), None)
        browser = playwright.chromium.launch(**({'executable_path': executable} if executable else {}), args=['--no-sandbox'])
        for name, viewport in [('320', {'width': 320, 'height': 640}), ('390', {'width': 390, 'height': 844}),
                               ('short-landscape', {'width': 667, 'height': 320})]:
            context, page, errors, requests = open_page(browser, base, viewport)
            no_progress(page); no_overflow(page, name)
            page.screenshot(path=str(R / f'qa/screenshots/library-discovery-{name}.png'), full_page=True)
            if name == '390':
                check_catalog_scroll(page)
            assert not [p for p in requests if p.endswith('.mp3') or '/content/' in p]
            finish(context, errors)
        context, page, errors, requests = open_page(browser, base, {'width': 1440, 'height': 1000})
        check_catalog_scroll(page)
        check_categories(page); check_filters(page)
        REPORT['browsingCreatesNoProgressOrAudio'] = True
        assert not [p for p in requests if p.endswith('.mp3') or '/content/' in p]
        finish(context, errors)
        check_playback(browser, base)
        browser.close()
    REPORT['status'] = 'passed'
    REPORT_PATH.write_text(json.dumps(REPORT, ensure_ascii=False, indent=2) + '\n')
    print('PASS: nine boards, filters, pagination, catalog scroll preservation, responsive library, and local audio continuity.')
except Exception as error:
    REPORT.update(status='failed', error=f'{type(error).__name__}: {error}')
    REPORT_PATH.write_text(json.dumps(REPORT, ensure_ascii=False, indent=2) + '\n')
    raise
finally:
    if server:
        server.terminate(); server.wait(timeout=10)
