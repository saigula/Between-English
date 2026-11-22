"""Real recommendation controls and local audio; isolated contexts contain no seed progress."""
from pathlib import Path
from urllib.parse import urlparse, parse_qs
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
    wait_route(page, path.split('?')[0])


def open_page(browser, base, viewport, reduced=True):
    context = browser.new_context(viewport=viewport, reduced_motion='reduce' if reduced else 'no-preference')
    page = context.new_page()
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
      const observer = new MutationObserver(() => {
        const title = document.querySelector('[data-carousel-slide="0"] .pick-copy h2');
        if (!title) return;
        let opacity = 1;
        for (let node = title; node; node = node.parentElement) opacity *= Number(getComputedStyle(node).opacity);
        window.__qaFirstRecommendation = {opacity, text: title.textContent}; observer.disconnect();
      });
      observer.observe(document, {childList: true, subtree: true});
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
    assert page.evaluate('window.__qaAudioPlays === 0 && window.__qaAudios.every(a => a.paused && !a.currentSrc)')


def index(page, value):
    page.wait_for_function('''value => {
      const slide = document.querySelector(`[data-carousel-slide="${value}"]`);
      const track = document.querySelector('[data-carousel-track]');
      return slide?.dataset.active === 'true' && !slide.inert && slide.getAttribute('aria-hidden') === 'false' &&
        getComputedStyle(slide).visibility === 'visible' &&
        document.querySelector(`[data-carousel-go="${value}"]`)?.getAttribute('aria-current') === 'true';
    }''', arg=value)
    assert page.locator('[data-carousel-slide][data-active="true"]').count() == 1
    assert page.locator('[data-carousel-go][aria-current="true"]').count() == 1
    count = page.locator('[data-carousel-slide]').count()
    assert page.locator('[data-carousel-status]').inner_text() == f'{value + 1} / {count}'
    assert page.locator('[data-carousel-step="-1"]').is_disabled() == (value == 0)
    assert page.locator('[data-carousel-step="1"]').is_disabled() == (value == count - 1)
    assert page.locator('[data-carousel-slide][data-active="false"]').evaluate_all(
        '(els) => els.every(e => e.inert && e.getAttribute("aria-hidden") === "true")')


def no_overflow(page, name):
    box = page.evaluate('''() => ({width: innerWidth,
      scrollWidth: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth)})''')
    assert box['scrollWidth'] <= box['width'] + 1, (name, box)
    REPORT['layouts'].append({'name': name, **box})


def check_controls(page):
    count = page.locator('[data-carousel-slide]').count()
    assert count == 5
    assert page.locator('[data-recommendation-listen].primary').count() == 1
    index(page, 0)
    page.locator('[data-carousel-step="1"]').click(); index(page, 1)
    page.locator('[data-carousel-step="1"]').click(); index(page, 2)
    page.locator('[data-carousel-step="-1"]').click(); index(page, 1)
    for n in range(count):
        page.locator(f'[data-carousel-go="{n}"]').press('Enter'); index(page, n)
        slide = page.locator(f'[data-carousel-slide="{n}"]')
        assert slide.locator('[data-recommendation-listen]').is_visible()
        assert slide.locator('[data-recommendation-listen]').get_attribute('href') == '#/room/' + slide.get_attribute('data-chapter')
        assert slide.locator('.pick-copy h2').evaluate('''e => {
          let opacity = 1; for (let node = e; node; node = node.parentElement) opacity *= Number(getComputedStyle(node).opacity);
          return opacity === 1 && e.getBoundingClientRect().height > 0;
        }''')
    track = page.locator('[data-carousel-track]')
    track.focus(); page.keyboard.press('Home'); index(page, 0)
    page.keyboard.press('ArrowRight'); index(page, 1)
    page.keyboard.press('ArrowLeft'); index(page, 0)
    page.keyboard.press('End'); index(page, count - 1)
    page.keyboard.press('ArrowRight'); index(page, count - 1)
    page.keyboard.press('Home'); index(page, 0)
    page.keyboard.press('ArrowLeft'); index(page, 0)
    # The fan's ribs are the navigation; autoplay stays off under reduced motion.
    page.locator('[data-carousel-go="3"]').press('Enter'); index(page, 3)
    assert page.locator('[data-carousel-pause]').get_attribute('aria-pressed') == 'true'
    page.wait_for_timeout(5600); index(page, 3)
    track.focus(); page.keyboard.press('Home'); index(page, 0)
    no_progress(page)


def check_metadata(page):
    borders = {}
    for slide in page.locator('[data-carousel-slide]').all():
        chapter = BY_ID[slide.get_attribute('data-chapter')]
        duration = slide.locator('.duration-value')
        assert float(duration.get_attribute('data-duration')) == chapter['duration']
        text = re.search(r'(\d+)\s*分\s*(\d+)\s*秒', duration.text_content())
        assert text and int(text[1]) * 60 + int(text[2]) == math.floor(chapter['duration'])
        badge = slide.locator('.difficulty-badge')
        label = {'lighter': '简单', 'layered': '较难', 'challenging': '困难'}[chapter['difficulty']]
        assert badge.text_content() == '素材难度 · ' + label
        styles = badge.evaluate('e => {const s = getComputedStyle(e); return {color:s.borderTopColor, width:s.borderTopWidth, style:s.borderTopStyle, size:parseFloat(s.fontSize)}}')
        prominent = duration.evaluate('e => {const s = getComputedStyle(e); return {size:parseFloat(s.fontSize), weight:Number(s.fontWeight)}}')
        assert prominent['size'] > styles['size'] and prominent['weight'] >= 600
        assert float(styles['width'].removesuffix('px')) > 0 and styles['style'] != 'none'
        borders[chapter['difficulty']] = styles
    assert len(borders) >= 2 and len({s['color'] for s in borders.values()}) == len(borders), borders
    REPORT['difficultyComputedBorders'] = borders


def matching(filters):
    result = []
    for c in CHAPTERS:
        if any(filters.get(k, 'all') not in ('all', c[k]) for k in ('topic', 'collection', 'difficulty')): continue
        length = filters.get('length', 'all')
        if length == 'short' and c['duration'] > 300: continue
        if length == 'medium' and not 300 < c['duration'] <= 450: continue
        if length == 'long' and c['duration'] <= 450: continue
        result.append(c['id'])
    return result


def check_categories(page):
    shelves = page.locator('[data-shelf]').evaluate_all('''els => els.map(e => ({id:e.dataset.shelf,
      href:e.querySelector("[data-shelf-all]").getAttribute("href"),
      count:Number(e.querySelector("[data-category-count]").textContent),
      picks:[...e.querySelectorAll(".shelf-card")].map(a => a.getAttribute("href").split("/").pop())}))''')
    assert [x['id'] for x in shelves] == [f'c0{i}' for i in range(1, 10)]
    for shelf in shelves:
        filters = {k: v[0] for k, v in parse_qs(shelf['href'].partition('?')[2]).items()}
        expected = matching(filters)
        assert len(expected) == shelf['count'] and expected
        assert sorted(shelf['picks']) == sorted(expected), shelf
        page.locator(f'[data-shelf="{shelf["id"]}"] [data-shelf-all]').click()
        wait_route(page, 'catalog')
        actual = page.locator('.chapter-card').evaluate_all('els => els.map(e => e.getAttribute("href").split("/").pop())')
        assert sorted(actual) == sorted(expected), shelf
        REPORT['categories'].append({**shelf, 'actualChapters': actual})
        no_overflow(page, 'shelf/' + shelf['id'])
        route(page, 'library'); no_progress(page)
    route(page, 'catalog')
    categories = page.locator('.trail-card[data-category]').evaluate_all('els => els.map(e => ({id:e.dataset.category, href:e.getAttribute("href"), count:Number(e.querySelector("[data-category-count]").textContent)}))')
    assert [x['id'] for x in categories] == ['all'] + [f'c0{i}' for i in range(1, 10)]
    for category in categories:
        filters = {k: v[0] for k, v in parse_qs(category['href'].partition('?')[2]).items()}
        expected = matching(filters)
        assert len(expected) == category['count'] and expected
        page.locator(f'[data-category="{category["id"]}"]').click()
        page.wait_for_function('id => document.querySelector(`[data-category="${id}"]`)?.getAttribute("aria-current") === "page"', arg=category['id'])
        actual = page.locator('.chapter-card').evaluate_all('els => els.map(e => e.getAttribute("href").split("/").pop())')
        assert sorted(actual) == sorted(expected), category
        REPORT['categories'].append({**category, 'actualChapters': actual})
        no_overflow(page, 'category/' + category['id'])
    # 行舟: every board is a landing on the river whose fleet holds exactly that board's audio.
    route(page, 'commute')
    tabs = page.locator('[data-action="ferry-board"]').evaluate_all('els => els.map(e => e.dataset.board)')
    assert tabs == [f'c0{i}' for i in range(1, 10)]
    for board in tabs:
        page.locator(f'[data-action="ferry-board"][data-board="{board}"]').click()
        assert page.locator(f'[data-action="ferry-board"][data-board="{board}"]').get_attribute('aria-pressed') == 'true'
        expected = matching({'collection': board})
        panel = page.locator(f'#ferry-{board}')
        boats = panel.locator('.fleet a')
        read_ids = 'els => els.map(e => e.getAttribute("href").split("/").pop())'
        actual = boats.evaluate_all(read_ids)
        assert actual, board
        for _ in range(1, math.ceil(len(expected) / len(actual))):
            panel.locator('.ferry-pages button').last.click()
            actual.extend(boats.evaluate_all(read_ids))
        assert sorted(actual) == sorted(expected), board
        no_overflow(page, 'ferry/' + board)
    page.locator('[data-action="draw-lot"]').click()
    drawn = page.locator('#lot-slip').get_attribute('data-drawn')
    assert drawn in {c['id'] for c in CHAPTERS}
    assert page.locator('#lot-slip a').get_attribute('href') == f'#/commute/{drawn}'
    route(page, 'library'); no_progress(page)


def check_cleanup(page):
    for _ in range(3):
        page.evaluate('''() => {
          window.__qaOldTrack = document.querySelector('[data-carousel-track]');
          window.__qaOldCarousel = document.querySelector('[data-library-carousel]');
          window.__qaOldScrollCalls = 0;
          __qaOldTrack.scrollTo = () => window.__qaOldScrollCalls++;
        }''')
        route(page, 'about')
        page.evaluate('''() => {
          __qaOldTrack.dispatchEvent(new KeyboardEvent('keydown', {key:'ArrowRight', bubbles:true}));
          __qaOldCarousel.querySelector('[data-carousel-go="1"]').click();
          dispatchEvent(new Event('resize'));
        }''')
        assert page.evaluate('window.__qaOldScrollCalls') == 0
        route(page, 'library')
        index(page, 0)
        page.locator('[data-carousel-track]').focus(); page.keyboard.press('ArrowRight'); index(page, 1)
    REPORT['routeCleanup'] = {'detachedKeyboardClickAndResizeHandlersInactive': True,
                             'threeRevisitsSingleKeyAdvancesOneSlide': True}
    no_progress(page)


def check_playback(browser, base):
    context, page, errors, requests = open_page(browser, base, {'width': 1440, 'height': 1000})
    route(page, 'room/c01-23')
    page.wait_for_function('Number(document.querySelector("#seek").max) > 1')
    assert page.evaluate('window.__qaAudioPlays') == 0
    page.locator('#play').click()
    page.wait_for_function('Number(document.querySelector("#seek").value) > .3')
    before = float(page.locator('#seek').input_value())
    route(page, 'library')
    page.wait_for_function('before => Number(document.querySelector("#seek").value) > before + .3', arg=before)
    page.locator('[data-carousel-step="1"]').click(); index(page, 1)
    assert page.locator('.discovery-resume .primary').count() == 1
    assert page.locator('[data-recommendation-listen].primary').count() == 0
    route(page, 'catalog'); route(page, 'library')
    media = page.evaluate('''() => ({instances:__qaAudios.length, plays:__qaAudioPlays,
      source:__qaAudios[0].currentSrc, paused:__qaAudios[0].paused,
      chapters:Object.keys(JSON.parse(localStorage.between_listening_v2).sessions)})''')
    assert media['instances'] == 1 and media['plays'] == 1 and not media['paused']
    assert media['source'].endswith('/' + CHAPTERS[0]['audio']) and media['chapters'] == ['c01-23']
    page.locator('#play').click()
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
            no_progress(page); check_metadata(page); check_controls(page); no_overflow(page, name)
            page.locator('[data-carousel-slide="0"] .pick-seal').wait_for(state='visible')
            page.screenshot(path=str(R / f'qa/screenshots/library-discovery-{name}.png'), full_page=True)
            assert not [p for p in requests if p.endswith('.mp3') or '/content/' in p]
            finish(context, errors)
        context, page, errors, requests = open_page(browser, base, {'width': 1440, 'height': 1000})
        check_categories(page); check_cleanup(page)
        REPORT['browsingCreatesNoProgressOrAudio'] = True
        assert not [p for p in requests if p.endswith('.mp3') or '/content/' in p]
        finish(context, errors)
        context, page, errors, requests = open_page(browser, base, {'width': 390, 'height': 844}, reduced=False)
        first = page.evaluate('window.__qaFirstRecommendation')
        assert first and first['opacity'] == 1 and first['text'] == BY_ID['c02-19']['titleZh'], first
        REPORT['ordinaryMotionFirstText'] = first
        page.screenshot(path=str(R / 'qa/screenshots/library-discovery-motion.png'), full_page=True)
        no_progress(page); finish(context, errors)
        check_playback(browser, base)
        browser.close()
    REPORT['status'] = 'passed'
    REPORT_PATH.write_text(json.dumps(REPORT, ensure_ascii=False, indent=2) + '\n')
    print('PASS: five real recommendations, nine board shelves, ten board chips, nine ferry boards and a lot draw, responsive controls, cleanup and local audio continuity.')
except Exception as error:
    REPORT.update(status='failed', error=f'{type(error).__name__}: {error}')
    REPORT_PATH.write_text(json.dumps(REPORT, ensure_ascii=False, indent=2) + '\n')
    raise
finally:
    if server:
        server.terminate(); server.wait(timeout=10)
