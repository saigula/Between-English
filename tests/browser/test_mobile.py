"""Phone-portrait layouts and the word/lyrics behaviour added for them; desktop keeps its layout.

Isolated contexts start with empty storage; every record checked here is created by the clicks below.
"""
from pathlib import Path
import json, os, shutil, subprocess, sys
from playwright.sync_api import sync_playwright

R = Path(__file__).resolve().parents[2]
DIST = R / 'dist'
CHAPTERS = json.loads((R / 'data/chapters.json').read_text())
COLLECTIONS = json.loads((R / 'data/collections.json').read_text())
TIMINGS = json.loads((R / 'data/timings.json').read_text())
MAIN = 'c04-19'
REPORT = {'status': 'running', 'viewports': [], 'pageErrors': [],
          'limits': ['Chromium touch emulation is not a real phone; device and screen-reader acceptance remain manual.']}


def wait_route(page, name):
    page.wait_for_function('''name => {
      const main = document.querySelector('#main');
      return main?.dataset.route === name && main.getAttribute('aria-busy') !== 'true';
    }''', arg=name)


def route(page, path):
    page.evaluate('path => location.hash = "#/" + path', path)
    wait_route(page, path.split('?')[0])


def state(page):
    return json.loads(page.evaluate('localStorage.getItem("between_listening_v2")') or '{}')


def no_overflow(page, label):
    width = page.evaluate('[document.documentElement.scrollWidth, innerWidth]')
    assert width[0] <= width[1], (label, width)


def open_page(browser, base, viewport):
    context = browser.new_context(viewport=viewport, reduced_motion='reduce', has_touch=viewport['width'] < 800)
    page = context.new_page()
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(base + '#/library')
    wait_route(page, 'library')
    return context, page, errors


def finish(context, errors):
    REPORT['pageErrors'].extend(errors)
    assert not errors, errors
    context.close()


def stage(page, n):
    page.locator(f'[data-action="stage"][data-stage="{n}"]').click()
    if page.locator('#confirm-read').evaluate('e => e.open'):
        page.locator('[data-action="confirm-read"]').click()
    page.wait_for_function('n => document.querySelector(".room-layout")?.dataset.roomStage === String(n)', arg=n)


def tap_word_and_save(page, scope, word):
    """Tap a word without word mode, choose a dictionary sense explicitly, save it."""
    if page.locator('#word-mode').count():
        assert page.locator('#word-mode').get_attribute('aria-pressed') == 'false'
    page.locator(f'{scope} .word-token[data-word="{word}"]').first.click()
    page.wait_for_function('document.querySelector("#word-dialog").open')
    assert page.locator('#word-content #word-sense').is_visible(), 'sense choice must be visible without expanding'
    save = page.locator('#word-content [data-action="toggle-word"]')
    if save.inner_text() == '收录生词':
        if save.is_disabled():
            page.locator('#word-sense').select_option('0')
        save.click()
    page.keyboard.press('Escape')
    page.wait_for_function('!document.querySelector("#word-dialog").open')


def check_room(page, viewport):
    route(page, f'room/{MAIN}')
    assert page.locator('#loop').get_attribute('aria-pressed') == 'true', 'whole-chapter loop defaults on'
    for n in range(4):
        stage(page, n)
        geometry = page.evaluate('''() => {
          const t = document.querySelector('.room-transport').getBoundingClientRect();
          const p = document.querySelector('.room-page').getBoundingClientRect();
          return {top: t.top, bottom: t.bottom, pageBottom: p.bottom, viewport: innerHeight,
                  scale: getComputedStyle(document.querySelector('.listen-scale') || document.body).display};
        }''')
        assert geometry['top'] >= geometry['pageBottom'] - 1, (n, geometry)
        assert geometry['bottom'] >= geometry['viewport'] - 2, (n, geometry)
        if n == 0:
            assert not page.locator('.listen-map').is_visible(), 'the waveform is removed on phones'
            assert page.locator('.listen-slot').is_visible(), 'a clean slot is kept for future content'
            header = page.evaluate('''() => ['.room-return > a', '.room-return > [data-action="focus"]', '.room-heading h1', '.room-progression > button']
              .map(s => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left, r.right, r.top, r.height]; })''')
            back, focus, title, nxt = header
            assert back[3] >= 44 and focus[3] >= 44, header
            assert back[1] <= title[0] and title[1] <= focus[0] and focus[1] <= nxt[0], header
            assert title[3] < 32, 'the title keeps a single line'
            page.locator('#mark-current').click()
            page.wait_for_function('document.querySelectorAll("#seek-marks b").length === 1')
            assert page.locator('#seek-marks b').is_visible(), 'marks are drawn on the progress bar'
            page.locator('[data-action="remove-mark"]').first.click()
            page.wait_for_function('document.querySelectorAll("#seek-marks b").length === 0')
        no_overflow(page, f'room-{n}')
        page.screenshot(path=str(R / f'qa/screenshots/mobile-room-stage-{n}.png'))
    before = len(state(page).get('wordContexts', []))
    stage(page, 2)
    tap_word_and_save(page, '.transcript', 'sun')
    stage(page, 3)
    page.locator('[data-action="reveal"]').click()
    tap_word_and_save(page, '.memorization-original', 'midnight')
    records = state(page)['wordContexts']
    assert len(records) == before + 2, records
    assert {r['word'] for r in records[-2:]} == {'sun', 'midnight'}
    events = state(page)['sessions'][MAIN]['events']
    assert {e['stage'] for e in events if e['type'] == 'word-add'} >= {2, 3}
    REPORT['wordsAddedFromStages'] = [2, 3]


def check_shelves(page):
    route(page, 'library')
    shelves = page.locator('.bookcase .shelf').evaluate_all(
        'els => els.map(e => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top)]; })')
    assert len(shelves) == len(COLLECTIONS)
    assert len({x for x, _ in shelves}) == 3 and len({y for _, y in shelves}) == 3, shelves
    assert page.locator('.bookcase .shelf-cards').evaluate_all('''shelves => shelves.every(shelf => {
      const books = shelf.querySelectorAll('.shelf-card');
      const bounds = shelf.getBoundingClientRect();
      shelf.scrollLeft = 0;
      const firstReachable = books[0].getBoundingClientRect().left >= bounds.left - 1;
      shelf.scrollLeft = shelf.scrollWidth;
      const lastReachable = books[books.length - 1].getBoundingClientRect().right <= bounds.right + 1;
      shelf.scrollLeft = 0;
      return firstReachable && lastReachable;
    })''')
    height = page.locator('.bookcase').evaluate('e => e.getBoundingClientRect().height')
    assert height < 900, height
    REPORT['bookcaseHeight390'] = height
    page.locator('.shelves').screenshot(path=str(R / 'qa/screenshots/mobile-bookcase.png'))


def check_ferries(page):
    route(page, 'commute')
    for board in [c['id'] for c in COLLECTIONS]:
        page.locator(f'.ferry-tabs [data-board="{board}"]').click()
        visible = page.locator('.landing').evaluate_all(
            'els => els.filter(e => e.getClientRects().length).map(e => e.dataset.board)')
        assert visible == [board], (board, visible)
        assert page.locator('.ferry-river').evaluate('e => e.scrollWidth <= e.clientWidth + 1')
    no_overflow(page, 'commute')
    page.locator('.ferry-board').screenshot(path=str(R / 'qa/screenshots/mobile-ferries.png'))


def check_lyrics(page):
    route(page, f'commute/{MAIN}')
    # Disc (cover) view first; the 原文 key and the disc both switch to the lyric view.
    assert page.locator('#cp-disc').is_visible() and not page.locator('#cp-lyrics').is_visible()
    page.locator('#cp-disc').click()
    assert page.locator('#cp-lyrics').is_visible() and not page.locator('#cp-disc').is_visible()
    assert page.locator('#cp-view').get_attribute('aria-pressed') == 'true'
    page.locator('#cp-view').click()
    assert page.locator('#cp-disc').is_visible() and not page.locator('#cp-lyrics').is_visible()
    page.screenshot(path=str(R / 'qa/screenshots/mobile-commute-disc.png'))
    page.locator('#cp-view').click()
    route(page, 'commute')
    route(page, f'commute/{MAIN}')
    assert page.locator('#cp-lyrics').is_visible(), 'the chosen view is remembered while the app stays open'
    sentences = TIMINGS[MAIN]['sentences']
    lines = page.locator('#cp-lyrics li')
    assert lines.count() == len(sentences)
    target = 6
    lines.nth(target).click()
    page.wait_for_function('t => Math.abs(Number(document.querySelector("#cp-seek").value) - t) < 0.6',
                           arg=sentences[target]['start'])
    page.wait_for_function('i => document.querySelector("#cp-lyrics li.is-current")?.dataset.line === String(i)',
                           arg=target)
    no_overflow(page, 'commute-player')
    page.screenshot(path=str(R / 'qa/screenshots/mobile-commute-lyrics.png'))
    word = sentences[target]['text'].split()[0].strip(',.').lower()
    before = len(state(page).get('wordContexts', []))
    tap_word_and_save(page, '#cp-lyrics li.is-current', word)
    assert len(state(page)['wordContexts']) == before + 1
    REPORT['lyricLines'] = len(sentences)


def check_footer_gap(page):
    route(page, f'room/{MAIN}')
    page.locator('#play').click()
    route(page, 'about')
    page.locator('#dock-collapse').click()
    page.evaluate('window.scrollTo(0, document.documentElement.scrollHeight)')
    gap = page.evaluate('innerHeight - document.querySelector(".footer-fine").getBoundingClientRect().bottom')
    assert gap < 40, gap
    REPORT['collapsedPlayerFooterGap'] = round(gap)
    page.locator('#dock-token').click()
    page.locator('#play').click()


def check_desktop(page):
    """1440 keeps the desktop arrangement: rail player, full river, wide shelves, disc player."""
    route(page, f'room/{MAIN}')
    assert page.locator('.room-rail .room-transport').evaluate('e => getComputedStyle(e.parentElement).display') != 'contents'
    route(page, 'library')
    widths = page.locator('.bookcase .shelf').evaluate_all('els => new Set(els.map(e => Math.round(e.getBoundingClientRect().width))).size')
    assert widths > 1, 'desktop niches keep their uneven widths'
    tops = page.locator('.bookcase .shelf-orn').evaluate_all('els => els.filter(e => e.getClientRects().length).length')
    assert tops == len(COLLECTIONS), 'desktop shelves keep their ornaments'
    route(page, 'commute')
    assert page.locator('.landing').evaluate_all('els => els.filter(e => e.getClientRects().length).length') == len(COLLECTIONS)
    route(page, f'commute/{MAIN}')
    assert not page.locator('#cp-lyrics').is_visible() and page.locator('#cp-disc').is_visible()
    assert not page.locator('#cp-view').is_visible()
    route(page, f'room/{MAIN}')
    stage(page, 0)
    assert page.locator('.listen-map').is_visible() and not page.locator('.listen-slot').is_visible()
    assert not page.locator('#seek-marks').is_visible()


REPORT_PATH = R / 'qa/reports/mobile-report.json'
server = None
try:
    server = subprocess.Popen([sys.executable, 'tools/serve.py', str(DIST), '--port', '0'], cwd=R,
                              stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True)
    port = int(server.stdout.readline())
    base = f'http://127.0.0.1:{port}/index.html'
    with sync_playwright() as playwright:
        candidates = [os.environ.get('BETWEEN_BROWSER'), shutil.which('chromium'), '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome']
        executable = next((p for p in candidates if p and Path(p).exists()), None)
        browser = playwright.chromium.launch(**({'executable_path': executable} if executable else {}),
                                             args=['--no-sandbox', '--autoplay-policy=no-user-gesture-required'])
        for viewport in [{'width': 390, 'height': 844}, {'width': 375, 'height': 667}]:
            context, page, errors = open_page(browser, base, viewport)
            check_room(page, viewport)
            if viewport['width'] == 390:
                check_shelves(page)
            check_ferries(page)
            check_lyrics(page)
            check_footer_gap(page)
            REPORT['viewports'].append(viewport)
            finish(context, errors)
        context, page, errors = open_page(browser, base, {'width': 1440, 'height': 1000})
        check_desktop(page)
        REPORT['desktopUnchanged'] = True
        finish(context, errors)
        browser.close()
    REPORT['status'] = 'passed'
    REPORT_PATH.write_text(json.dumps(REPORT, ensure_ascii=False, indent=2) + '\n')
    print('PASS: phone room with icon header, no waveform, marks on the progress bar, bottom player and default loop, disc/lyric switch, words from listen-again and recall, 3×3 bookcase, one ferry at a time, lyric player, collapsed-player footer, desktop arrangement kept.')
except Exception as error:
    REPORT.update(status='failed', error=f'{type(error).__name__}: {error}')
    REPORT_PATH.write_text(json.dumps(REPORT, ensure_ascii=False, indent=2) + '\n')
    raise
finally:
    if server:
        server.terminate(); server.wait(timeout=10)
