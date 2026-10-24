"""Three isolated regressions for actual help actions, panel history and late playback."""
from pathlib import Path
import json, os, shutil
from playwright.sync_api import sync_playwright

R = Path(__file__).resolve().parents[2]
URL = (R / 'index.html').as_uri()
KEY = 'between_listening_v2'


def wait_route(page, path):
    page.wait_for_function('''hash => {
      const main = document.querySelector('#main');
      return location.hash === hash && main.dataset.location === hash &&
        main.getAttribute('aria-busy') === 'false';
    }''', arg='#/' + path)


def route(page, path):
    page.evaluate('hash => location.hash = hash', '#/' + path)
    wait_route(page, path)


def state(page):
    return page.evaluate('key => JSON.parse(localStorage.getItem(key))', KEY)


def stage(page, number):
    page.locator(f'button[data-stage="{number}"]').click()
    if page.locator('#confirm-read').evaluate('dialog => dialog.open'):
        page.locator('[data-action="confirm-read"]').click()
    assert page.locator(f'button[data-stage="{number}"]').get_attribute('aria-current') == 'step'


def help_count(page):
    return sum(e['type'] == 'reveal' and e['stage'] == 3
               for e in state(page)['sessions']['c02-19']['events'])


def open_bank(page):
    page.locator('[data-action="toggle-word-mode"]').click()
    page.locator('.word-token[data-word="picture"]').first.click()
    page.wait_for_selector('#word-dialog[open]')


with sync_playwright() as p:
    candidates = [os.environ.get('BETWEEN_BROWSER'), shutil.which('chromium'),
                  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome']
    executable = next((x for x in candidates if x and Path(x).exists()), None)
    browser = p.chromium.launch(**({'executable_path': executable} if executable else {}),
                               args=['--no-sandbox'])
    report = {'status': 'running', 'cases': [], 'errors': [],
              'limits': ['Isolated Chromium regression, not device or screen reader acceptance.',
                         'Native play is called; one returned Promise is delayed to test cancellation.']}
    for case in ['help-actions', 'panel-history', 'late-review-play']:
        context = browser.new_context(viewport={'width': 1440, 'height': 1000})
        page = context.new_page()
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto(URL + '#/' + ('library' if case == 'panel-history' else 'room/c02-19'))
        if case == 'help-actions':
            wait_route(page, 'room/c02-19')
            stage(page, 3)
            assert page.locator('#draft, [data-action="attempt"]').count() == 0
            original = page.locator('#memorization-original')
            reveal = page.locator('[data-action="reveal"]')
            assert original.is_hidden() and reveal.get_attribute('aria-expanded') == 'false'
            assert help_count(page) == 0
            reveal.click()
            assert original.is_visible() and reveal.get_attribute('aria-expanded') == 'true'
            assert help_count(page) == 1
            open_bank(page)
            # No editor context for this word: the learner opens the dictionary and picks a sense.
            page.locator('#word-content .dictionary-details summary').click()
            page.locator('#word-sense').select_option('0')
            page.locator('[data-action="toggle-word"]').click()
            page.wait_for_function('JSON.parse(localStorage.between_listening_v2).wordContexts.length === 1')
            page.wait_for_timeout(100)  # Drain redraw tasks before checking actual action history.
            assert help_count(page) == 1
            page.get_by_role('button', name='关闭释义', exact=True).click()
            assert original.is_visible()
            reveal.click()
            assert original.is_hidden() and help_count(page) == 1
            reveal.click()  # An explicit second view is a real second help action.
            assert original.is_visible()
            assert help_count(page) == 2
        elif case == 'panel-history':
            wait_route(page, 'library')
            page.locator('[data-carousel-slide][data-active="true"] a').click()
            wait_route(page, 'room/c02-19')
            stage(page, 1)
            page.locator('.full-transcript > summary').click()
            open_bank(page)
            page.locator('.room-heading a').click()  # Real link must remove the temporary panel entry.
            wait_route(page, 'story/c02-19')
            assert not page.locator('#word-dialog').evaluate('e => e.open')
            page.go_back()
            wait_route(page, 'room/c02-19')
            page.go_back()
            wait_route(page, 'library')
        else:
            wait_route(page, 'room/c02-19')
            stage(page, 1)
            page.locator('.room-tools > summary').click()
            page.locator('#note').fill('Isolated late-play regression note')
            page.wait_for_function('Number(document.querySelector("#seek").max) > 1')
            route(page, 'notebook?view=notes')
            page.evaluate('''() => {
              const nativePlay = HTMLMediaElement.prototype.play;
              HTMLMediaElement.prototype.play = function() {
                return nativePlay.call(this).then(() => new Promise(resolve => {
                  window.releaseReviewPlay = resolve;
                }));
              };
            }''')
            page.locator('[data-action="review-range"]').click()
            page.wait_for_function('typeof window.releaseReviewPlay === "function"')
            route(page, 'room/c05-18')
            assert state(page)['active'] == 'c05-18'
            page.evaluate('window.releaseReviewPlay()')
            page.wait_for_timeout(100)
            assert state(page)['active'] == 'c05-18'
            assert page.locator('#track-title').get_attribute('href') == '#/room/c05-18'
        assert not errors, (case, errors)
        report['cases'].append(case)
        context.close()
    browser.close()
    report['status'] = 'passed'
    (R / 'qa/reports').mkdir(parents=True, exist_ok=True)
    (R / 'qa/reports/review-integrity-report.json').write_text(json.dumps(report, indent=2) + '\n')
    print('Passed: actual help actions, panel link history, deferred native playback cancellation.')
