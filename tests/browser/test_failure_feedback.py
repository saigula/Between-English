"""Unsaved actions must say so, with real localStorage in isolated contexts."""
from contextlib import contextmanager
from pathlib import Path
from tempfile import TemporaryDirectory
import json, os, shutil, subprocess, sys
from playwright.sync_api import sync_playwright

R = Path(__file__).resolve().parents[2]
KEY = 'between_listening_v2'
URL = (R / 'index.html').as_uri()
ANNOTATION = 'study/c01-23?tab=original&sentence=0'
FIRST_SENTENCE = json.loads((R / 'data/timings.json').read_text())['c01-23']['sentences'][0]['text']


@contextmanager
def served_entry():
    with subprocess.Popen([sys.executable, 'tools/serve.py', 'dist', '--port', '0'],
                          cwd=R, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True) as server:
        try:
            port = int(server.stdout.readline())
            yield f'http://127.0.0.1:{port}/index.html'
        finally:
            server.terminate()


def route(page, path):
    destination = '#/' + path
    page.evaluate('(hash) => location.hash = hash', destination)
    page.wait_for_function('''hash => {
      const main = document.querySelector('#main');
      return main?.dataset.location === hash && main.getAttribute('aria-busy') === 'false';
    }''', arg=destination)


def stored(page):
    return page.evaluate('(key) => localStorage.getItem(key)', KEY)


def legacy_fixture():
    # Historic text attempts are injected only into isolated native storage.
    # The current recording UI does not create or revise these text records.
    return {'version': 2, 'active': 'c01-23', 'words': [], 'clips': [],
            'sessions': {'c01-23': {
                'position': 0, 'stage': 0, 'note': 'The original isolated record.',
                'sentenceNotes': [{'index': 0, 'quote': FIRST_SENTENCE, 'text': 'The saved sentence note.'}],
                'passage': 0, 'events': [], 'marks': [], 'companion': False,
                'showTranscript': True, 'drafts': {'0': {
                    'first': 'The immutable first historic text attempt.',
                    'current': 'The historic text revision, also preserved.'}}}}}


with served_entry() as http_entry, sync_playwright() as p:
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
        # An HTTP origin gives both tabs the same native storage across browsers.
        entry = http_entry if fault == 'conflict' else URL
        page.goto(entry + '#/' + ANNOTATION)
        page.wait_for_selector('#sentence-note')
        assert page.locator('#sentence-note').input_value() == 'The saved sentence note.'
        expected = stored(page)
        assert json.loads(expected)['sessions']['c01-23']['drafts'] == fixture['sessions']['c01-23']['drafts']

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
            peer.goto(entry + '#/library')
            peer.wait_for_selector('.article-card')
            assert stored(peer) == expected
            expected = peer.evaluate('''key => {
              const value = JSON.parse(localStorage.getItem(key));
              value.sessions['c01-23'].note = 'Saved by the other isolated page.';
              const raw = JSON.stringify(value);
              localStorage.setItem(key, raw);
              return raw;
            }''', KEY)

        unsaved_note = 'My unsaved study note, entered in this isolated test.'
        page.locator('#sentence-note').fill(unsaved_note)
        page.locator('#sentence-note-form button[type="submit"]').click()
        warning = page.locator('#storage-warning')
        assert warning.is_visible() and '导出' in warning.inner_text() and '备份' in warning.inner_text(), fault
        assert '保存失败' in page.locator('#sentence-note-status').inner_text(), fault
        assert page.locator('#sentence-note').input_value() == unsaved_note
        assert stored(page) == expected, (fault, 'note', 'existing records were overwritten')

        # Mark a sentence in listen view; persistence failure must keep localStorage intact.
        route(page, 'listen/c01-23')
        page.locator('[data-action="toggle-sent-mark"]').first.click()
        assert warning.is_visible() and stored(page) == expected, (fault, 'mark')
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
        assert rescued['sessions']['c01-23']['drafts'] == fixture['sessions']['c01-23']['drafts']
        assert rescued['sessions']['c01-23']['note'] == fixture['sessions']['c01-23']['note']
        assert rescued['sessions']['c01-23']['sentenceNotes'] == fixture['sessions']['c01-23']['sentenceNotes']
        assert stored(page) == expected
        assert not errors, (fault, errors)
        context.close()

    context = browser.new_context()
    page = context.new_page()
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(URL + '#/' + ANNOTATION)
    page.locator('#sentence-note').fill('The original isolated record.')
    page.locator('#sentence-note-form button[type="submit"]').click()
    page.wait_for_function('''key => {
      const state = JSON.parse(localStorage.getItem(key) || '{}');
      return state.sessions?.['c01-23']?.sentenceNotes?.[0]?.text === 'The original isolated record.';
    }''', arg=KEY)
    first = json.loads(stored(page))
    second = json.loads(stored(page))
    first['sessions']['c01-23']['sentenceNotes'][0]['text'] = 'Slow file A must never replace the latest choice.'
    second['sessions']['c01-23']['sentenceNotes'][0]['text'] = 'Latest file B was confirmed.'
    second['clips'] = [{'chapter': 'c01-23', 'paragraph': 1}]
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
    page.wait_for_function('() => window.fileAReading === true')
    control.set_input_files({'name': 'fast-B.json', 'mimeType': 'application/json',
                             'buffer': json.dumps(second).encode()})
    page.locator("#confirm-import[open]").wait_for()
    assert '1 段摘录' in page.locator('#import-summary').inner_text()
    page.locator('[data-action="confirm-import"]').click()
    page.wait_for_function('''key => {
      const state = JSON.parse(localStorage.getItem(key));
      return state.sessions['c01-23'].sentenceNotes[0].text === 'Latest file B was confirmed.' &&
        !document.querySelector('#confirm-import').open;
    }''', arg=KEY)
    expected = stored(page)
    page.evaluate('window.releaseFileA()')
    page.wait_for_function('() => window.fileAReleased === true')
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
    'quota': {'noteFeedback': True, 'markFeedback': True, 'priorRecordPreserved': True},
    'conflict': {'noteFeedback': True, 'markFeedback': True, 'priorRecordPreserved': True},
    'historicFirstAndCurrentTextPreserved': True,
    'historicTextSource': 'isolated native localStorage fixture; not current UI output',
    'rescueExport': True,
    'importSelectionRace': True,
    'errors': errors,
}, indent=2) + '\n')
print('PASS: native quota/conflict failures protect records and allow rescue export; a late native File read cannot replace the latest confirmed import.')
