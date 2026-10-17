"""Unsaved actions must say so, with real localStorage in isolated contexts."""
from pathlib import Path
from tempfile import TemporaryDirectory
import json, os, shutil
from playwright.sync_api import sync_playwright

R = Path(__file__).resolve().parents[2]
KEY = 'between_listening_v2'
URL = (R / 'index.html').as_uri()


def route(page, path):
    destination = '#/' + path
    page.evaluate('(hash) => location.hash = hash', destination)
    page.wait_for_function('''hash => {
      const main = document.querySelector('#main');
      return main?.dataset.location === hash && main.getAttribute('aria-busy') === 'false';
    }''', arg=destination)


def stored(page):
    return page.evaluate('(key) => localStorage.getItem(key)', KEY)


def stage(page, number):
    page.locator(f'button[data-stage="{number}"]').click()
    if page.locator('#confirm-read').evaluate('dialog => dialog.open'):
        page.locator('[data-action="confirm-read"]').click()
    assert page.locator(f'button[data-stage="{number}"]').get_attribute('aria-current') == 'step'


def legacy_fixture():
    # Historic text attempts are injected only into isolated native storage.
    # The current recording UI does not create or revise these text records.
    return {'version': 2, 'active': 'alice-1', 'words': [], 'clips': [],
            'sessions': {'alice-1': {
                'position': 0, 'stage': 0, 'note': 'The original isolated record.',
                'passage': 0, 'events': [], 'marks': [], 'companion': False,
                'showTranscript': True, 'drafts': {'0': {
                    'first': 'The immutable first historic text attempt.',
                    'current': 'The historic text revision, also preserved.'}}}}}


with sync_playwright() as p:
    candidates = [os.environ.get('BETWEEN_BROWSER'), shutil.which('chromium'),
                  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome']
    executable = next((x for x in candidates if x and Path(x).exists()), None)
    browser = p.chromium.launch(**({'executable_path': executable} if executable else {}),
                               args=['--no-sandbox'])
    for fault in ['quota', 'conflict']:
        context = browser.new_context(accept_downloads=True)
        errors = []
        page = context.new_page()
        page.on('pageerror', lambda error: errors.append(str(error)))
        fixture = legacy_fixture()
        page.add_init_script(f'localStorage.setItem({json.dumps(KEY)}, {json.dumps(json.dumps(fixture))});')
        page.goto(URL + '#/room/alice-1')
        page.wait_for_selector('button[data-stage="0"][aria-current="step"]')
        assert page.locator('#note').count() == 0
        stage(page, 1)
        page.wait_for_selector('#note', state='attached')
        page.locator('.room-tools > summary').click()
        assert page.locator('#note').input_value() == fixture['sessions']['alice-1']['note']
        expected = stored(page)
        assert json.loads(expected)['sessions']['alice-1']['drafts'] == fixture['sessions']['alice-1']['drafts']

        if fault == 'quota':
            # Fault only the native write boundary for this app's key. Reads,
            # all other keys, and localStorage itself remain native.
            page.evaluate('''key => {
              const setItem = Storage.prototype.setItem;
              window.failureWrites = 0;
              Storage.prototype.setItem = function(k, value) {
                if (this === localStorage && k === key) {
                  window.failureWrites++;
                  throw new DOMException('Isolated quota failure', 'QuotaExceededError');
                }
                return setItem.call(this, k, value);
              };
            }''', KEY)
        else:
            # Another page writes an independently changed valid record using
            # the browser's actual storage, so the first page must reject it.
            peer = context.new_page()
            peer.goto(URL + '#/library')
            peer.wait_for_selector('.editor-pick')
            expected = peer.evaluate('''key => {
              const value = JSON.parse(localStorage.getItem(key));
              value.sessions['alice-1'].note = 'Saved by the other isolated page.';
              const raw = JSON.stringify(value);
              localStorage.setItem(key, raw);
              return raw;
            }''', KEY)

        unsaved_note = 'My unsaved study note, entered in this isolated test.'
        page.locator('#note').fill(unsaved_note)
        warning = page.locator('#storage-warning')
        assert warning.is_visible() and '导出' in warning.inner_text() and '备份' in warning.inner_text(), fault
        assert page.locator('#note').input_value() == unsaved_note
        assert stored(page) == expected, (fault, 'note', 'existing records were overwritten')
        page.locator('.full-transcript > summary').click()
        page.locator('.full-transcript [data-action="collect"][data-paragraph="0"]').click()
        message = page.locator('#toast').inner_text()
        assert '尚未保存' in message and '导出备份' in message, (fault, 'collect', message)
        assert '摘录已更新' not in message, message
        assert warning.is_visible() and stored(page) == expected, (fault, 'collect')
        if fault == 'quota':
            assert page.evaluate('window.failureWrites') >= 1
        else:
            assert '另一页面' in page.locator('#storage-warning').inner_text()

        # Failed persistence still allows the user to rescue the in-page work.
        route(page, 'about')
        with page.expect_download() as event:
            page.locator('[data-action="export"]').click()
        with TemporaryDirectory() as directory:
            target = Path(directory) / 'backup.json'
            event.value.save_as(target)
            rescued = json.loads(target.read_text())
        assert rescued['sessions']['alice-1']['note'] == unsaved_note
        assert rescued['sessions']['alice-1']['drafts'] == fixture['sessions']['alice-1']['drafts']
        assert rescued['clips'] == [{'chapter': 'alice-1', 'paragraph': 0}]
        assert stored(page) == expected
        assert not errors, (fault, errors)
        context.close()

    context = browser.new_context()
    page = context.new_page()
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(URL + '#/room/alice-1')
    page.wait_for_selector('button[data-stage="0"][aria-current="step"]')
    stage(page, 1)
    page.wait_for_selector('#note', state='attached')
    page.locator('.room-tools > summary').click()
    page.locator('#note').fill('The original isolated record.')
    first = json.loads(stored(page))
    second = json.loads(stored(page))
    first['sessions']['alice-1']['note'] = 'Slow file A must never replace the latest choice.'
    second['sessions']['alice-1']['note'] = 'Latest file B was confirmed.'
    second['clips'] = [{'chapter': 'alice-1', 'paragraph': 1}]
    route(page, 'about')
    # Read the actual File data; delay only the result of the named first file.
    page.evaluate('''() => {
      const text = File.prototype.text;
      const gate = new Promise(resolve => { window.releaseFileA = resolve; });
      File.prototype.text = function() {
        const content = text.call(this);
        if (this.name !== 'slow-A.json') return content;
        window.fileAReading = true;
        return Promise.all([content, gate]).then(([value]) => {
          window.fileAReleased = true;
          return value;
        });
      };
    }''')
    control = page.locator('#import-file')
    control.set_input_files({'name': 'slow-A.json', 'mimeType': 'application/json',
                             'buffer': json.dumps(first).encode()})
    page.wait_for_function('window.fileAReading === true')
    control.set_input_files({'name': 'fast-B.json', 'mimeType': 'application/json',
                             'buffer': json.dumps(second).encode()})
    page.wait_for_function("document.querySelector('#confirm-import').open")
    assert '1 段摘录' in page.locator('#import-summary').inner_text()
    page.locator('[data-action="confirm-import"]').click()
    page.wait_for_function('''key => {
      const state = JSON.parse(localStorage.getItem(key));
      return state.sessions['alice-1'].note === 'Latest file B was confirmed.' &&
        !document.querySelector('#confirm-import').open;
    }''', arg=KEY)
    expected = stored(page)
    page.evaluate('window.releaseFileA()')
    page.wait_for_function('window.fileAReleased === true')
    assert not page.locator('#confirm-import').evaluate('dialog => dialog.open')
    assert stored(page) == expected, 'late file A replaced confirmed file B'
    assert json.loads(expected)['clips'] == second['clips']
    assert not errors, ('import selection race', errors)
    context.close()
    browser.close()

(R / 'qa/reports').mkdir(parents=True, exist_ok=True)
(R / 'qa/reports/failure-feedback-report.json').write_text(json.dumps({
    'status': 'passed',
    'nativeStorage': True,
    'quota': {'noteFeedback': True, 'collectFeedback': True, 'priorRecordPreserved': True},
    'conflict': {'noteFeedback': True, 'collectFeedback': True, 'priorRecordPreserved': True},
    'historicFirstAndCurrentTextPreserved': True,
    'historicTextSource': 'isolated native localStorage fixture; not current UI output',
    'rescueExport': True,
    'importSelectionRace': True,
    'errors': errors,
}, indent=2) + '\n')
print('PASS: native quota/conflict failures protect records and allow rescue export; a late native File read cannot replace the latest confirmed import.')
