"""Three isolated regressions for actual word/help actions, dialog history and late playback."""
from pathlib import Path
import json, os, shutil
from playwright.sync_api import sync_playwright

R = Path(__file__).resolve().parents[2]
URL = (R / 'index.html').as_uri()
KEY = 'between_listening_v2'


def wait_route(page, path):
    page.wait_for_function('''hash => {
      const main = document.querySelector('#main');
      return location.hash === hash && main?.dataset.location === hash &&
        main.getAttribute('aria-busy') === 'false';
    }''', arg='#/' + path)


def route(page, path):
    page.evaluate('hash => location.hash = hash', '#/' + path)
    wait_route(page, path)


def state(page):
    return page.evaluate('key => JSON.parse(localStorage.getItem(key))', KEY)


def event_count(page, event_type):
    return sum(e['type'] == event_type
               for e in state(page)['sessions']['c02-19']['events'])


def open_word(page):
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
        page.set_default_timeout(5000)
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto(URL + '#/' + ('library?collection=c02' if case == 'panel-history' else 'study/c02-19?tab=recite'))
        if case == 'help-actions':
            wait_route(page, 'study/c02-19?tab=recite')
            assert page.locator('#draft, [data-action="attempt"]').count() == 0
            page.locator('#study-source > summary').click()
            assert event_count(page, 'word-open') == 0
            open_word(page)
            page.wait_for_selector('#word-content .lesson-disclosure summary')
            assert event_count(page, 'word-open') == 1
            page.locator('#word-content .lesson-disclosure summary').click()
            page.locator('#word-content .sense-choice').first.click()
            page.wait_for_function('() => JSON.parse(localStorage.between_listening_v2).wordContexts.length === 1')
            assert event_count(page, 'word-add') == 1
            page.get_by_role('button', name='关闭释义', exact=True).click()
            assert not page.locator('#word-dialog').evaluate('e => e.open')
            # Recitation disclosure toggles cleanly without fabricating study events.
            recite_box = page.locator('.lesson-disclosure[id^="recite-paragraph-"]').first
            assert recite_box.evaluate('e => e.open')
            recite_box.locator('summary').click()
            assert not recite_box.evaluate('e => e.open')
            recite_box.locator('summary').click()
            assert recite_box.evaluate('e => e.open')
        elif case == 'panel-history':
            wait_route(page, 'library?collection=c02')
            first_study = page.locator('.article-card a[href^="#/study/"]').first
            target_id = first_study.get_attribute('href').split('/')[-1]
            first_study.click()
            wait_route(page, f'study/{target_id}')
            page.locator('#study-source > summary').click()
            page.locator('.word-token').first.click()
            page.wait_for_selector('#word-dialog[open]')
            page.get_by_role('button', name='关闭释义', exact=True).click()
            assert not page.locator('#word-dialog').evaluate('e => e.open')
            page.locator('.practice-shortcut').click()
            wait_route(page, f'listen/{target_id}')
            page.go_back()
            wait_route(page, f'study/{target_id}')
            page.go_back()
            wait_route(page, 'library?collection=c02')
        else:
            wait_route(page, 'study/c02-19?tab=recite')
            route(page, 'listen/c02-19')
            page.locator('[data-action="toggle-sent-mark"]').first.click()
            page.wait_for_function('() => JSON.parse(localStorage.between_listening_v2).sessions["c02-19"].marks.length === 1')
            route(page, 'notebook?view=marks')
            page.evaluate('''() => {
              const nativePlay = HTMLMediaElement.prototype.play;
              HTMLMediaElement.prototype.play = function() {
                return nativePlay.call(this).then(() => new Promise(resolve => {
                  window.releaseReviewPlay = resolve;
                }));
              };
            }''')
            page.locator('[data-action="review-range"]').first.click()
            page.wait_for_function('() => typeof window.releaseReviewPlay === "function"')
            route(page, 'listen/c05-18')
            assert state(page)['active'] == 'c05-18'
            page.evaluate('window.releaseReviewPlay()')
            page.wait_for_timeout(100)
            assert state(page)['active'] == 'c05-18'
            assert page.locator('#main h1').inner_text().strip() != ''
            assert page.locator('#nav-listen').get_attribute('href') == '#/listen/c05-18'
        assert not errors, (case, errors)
        report['cases'].append(case)
        context.close()
    browser.close()
    report['status'] = 'passed'
    (R / 'qa/reports').mkdir(parents=True, exist_ok=True)
    (R / 'qa/reports/review-integrity-report.json').write_text(json.dumps(report, indent=2) + '\n')
    print('Passed: actual word/help actions, dialog link history, deferred native playback cancellation.')
