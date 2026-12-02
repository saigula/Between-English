"""Review remediation checks; browser emulation is not human/device acceptance."""
from pathlib import Path
from urllib.parse import urljoin
from urllib.request import Request, urlopen
from urllib.error import HTTPError
import json, os, shutil, subprocess, sys
from playwright.sync_api import expect, sync_playwright

R = Path(__file__).resolve().parents[2]
DIST = R / 'dist'
CHAPTERS = json.loads((R / 'data/chapters.json').read_text())
TIMINGS = json.loads((R / 'data/timings.json').read_text())
DICTIONARY = json.loads((R / 'data/dictionary.json').read_text())
REPORT = {'status': 'running', 'resources': [], 'layouts': [], 'contrast': [], 'contrastFailures': [], 'interaction': {},
          'limits': ['Viewport contraction is not an OS soft keyboard test.',
                     'CSS zoom is a browser layout check, not a device or screen reader test.',
                     'Local HTTP loading does not predict production network performance.',
                     'Audio time advances do not prove human reviewed alignment or learning gains.']}


def wait_route(page, name):
    page.wait_for_function('''name => {
      const main = document.querySelector('#main');
      return main?.dataset.route === name && main.dataset.location === location.hash &&
        main.getAttribute('aria-busy') !== 'true';
    }''', arg=name)


def range_server_check(base):
    audio = CHAPTERS[0]['audio']
    payload = (DIST / audio).read_bytes()
    for header, start, end in [('bytes=0-15', 0, 15), ('bytes=32-47', 32, 47),
                               (f'bytes={len(payload)-16}-', len(payload)-16, len(payload)-1)]:
        with urlopen(Request(urljoin(base, audio), headers={'Range': header})) as response:
            assert response.status == 206
            assert response.headers['Accept-Ranges'] == 'bytes'
            assert response.headers['Content-Range'] == f'bytes {start}-{end}/{len(payload)}'
            assert response.read() == payload[start:end+1]
    with urlopen(Request(urljoin(base, audio), headers={'Range': 'bytes=0-'})) as response:
        assert response.status == 206 and response.headers['Accept-Ranges'] == 'bytes'
        assert response.headers['Content-Range'] == f'bytes 0-{len(payload)-1}/{len(payload)}'
        assert response.read(16) == payload[:16]
    for header in [f'bytes={len(payload)}-', 'bytes=10-3', 'bytes=0-1,3-4']:
        try:
            urlopen(Request(urljoin(base, audio), headers={'Range': header}))
            raise AssertionError(header)
        except HTTPError as error:
            assert error.code == 416
    REPORT['rangeServerCheck'] = {'server': 'shared tools/serve.py local single Range server',
      'realClosedAndOpenEndRanges': True, 'invalidRangesReturn416': True}


def route(page, path):
    page.evaluate('path => location.hash = "#/" + path', path)
    wait_route(page, path.split('?')[0].split('/')[0])


def state(page):
    return page.evaluate('() => JSON.parse(localStorage.getItem("between_listening_v2"))')


def immediate_text_check(browser, base):
    context = browser.new_context(viewport={'width': 390, 'height': 844})
    page = context.new_page()
    page.set_default_timeout(15000)
    page.goto(base, wait_until='domcontentloaded')
    page.wait_for_selector('.library-header h1')
    assert page.locator('.library-header h1').evaluate('el => getComputedStyle(el).opacity') == '1'
    assert page.locator('.board-choice').count() == 9
    REPORT['interaction']['coreTextVisibleImmediate'] = True
    context.close()


def no_overflow(page, label):
    dimensions = page.evaluate('''() => ({
      viewport: document.documentElement.clientWidth,
      page: document.documentElement.scrollWidth,
      stream: document.querySelector('#listen-stream')?.clientWidth,
      streamScroll: document.querySelector('#listen-stream')?.scrollWidth
    })''')
    assert dimensions['page'] <= dimensions['viewport'] + 2, (label, dimensions)
    if dimensions['stream']:
        assert dimensions['streamScroll'] <= dimensions['stream'] + 2, (label, dimensions)
    REPORT['layouts'].append({'case': label, **dimensions})


def contrast(page, label):
    # Read the rendered palette after Chromium has repainted the new route and theme.
    page.evaluate("() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))")
    values = page.locator('''main h1, main h2, main h3, main .pill-btn, main .fine, main .muted,
      main .lesson-prose, main .lesson-translation, main .article-title,
      .site-header nav a, #word-content h2, #word-content p''').evaluate_all('''elements => {
      const context = document.createElement('canvas').getContext('2d', {willReadFrequently: true});
      const colors = new Map();
      const rgb = value => {
        if (!colors.has(value)) {
          context.clearRect(0, 0, 1, 1);
          context.fillStyle = value;
          context.fillRect(0, 0, 1, 1);
          const [r, g, b, a] = context.getImageData(0, 0, 1, 1).data;
          colors.set(value, [r, g, b, a / 255]);
        }
        return colors.get(value);
      };
      const over = (a,b) => a.slice(0,3).map((v,i) => v*(a[3]??1)+b[i]*(1-(a[3]??1)));
      const lum = color => color.map(v => {
        v /= 255; return v <= .04045 ? v/12.92 : ((v+.055)/1.055)**2.4;
      }).reduce((sum,v,i) => sum + v*[.2126,.7152,.0722][i],0);
      return elements.filter(el => {
        const rect = el.getBoundingClientRect(); return rect.width > 1 && rect.height > 1 && !el.disabled;
      }).map(el => {
        const chain = []; let node = el, opacity = 1;
        while (node) { chain.unshift(getComputedStyle(node)); node = node.parentElement; }
        const isDark = document.documentElement.dataset.theme === 'dark' || document.body.dataset.theme === 'dark';
        let background = isDark ? [16, 20, 26] : [255, 255, 255];
        for (const style of chain) { background = over(rgb(style.backgroundColor),background); opacity *= +style.opacity; }
        const style = getComputedStyle(el);
        const foreground = over(rgb(style.color),background);
        const a = lum(foreground), b = lum(background), size = parseFloat(style.fontSize);
        return {text: el.textContent.trim().slice(0,40), size, opacity,
          ratio: (Math.max(a,b)+.05)/(Math.min(a,b)+.05),
          required: size >= 24 || (size >= 18.66 && parseInt(style.fontWeight) >= 700) ? 3 : 4.5};
      });
    }''')
    failures = [v for v in values if v['opacity'] > 0.5 and v['ratio'] < v['required']]
    if failures:
        REPORT['contrastFailures'].append({'label': label, 'failures': failures[:5]})
    REPORT['contrast'].append({'label': label, 'checked': len(values), 'failures': len(failures)})


def resource_check(browser, base, width, dpr):
    context = browser.new_context(viewport={'width': width, 'height': 844}, device_scale_factor=dpr)
    page = context.new_page()
    page.set_default_timeout(15000)
    errors, external = [], []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('request', lambda r: external.append(r.url) if r.url.startswith(('http:', 'https:')) and not r.url.startswith(base.split('/index.html')[0]) else None)
    page.goto(base + '#/library')
    wait_route(page, 'library')
    assert page.evaluate('() => localStorage.getItem("between_listening_v2")') is None
    route(page, 'listen/c04-19')
    page.wait_for_function('() => Number(document.querySelector("#listen-seek")?.max) > 1')
    assert not errors and not external, (width, dpr, errors, external)
    REPORT['resources'].append({'width': width, 'dpr': dpr, 'errors': 0, 'external': 0})
    context.close()


def layout_check(browser, base):
    for width, height in [(1440, 1000), (390, 844), (320, 568)]:
        for theme in ('light', 'dark'):
            context = browser.new_context(
                viewport={'width': width, 'height': height},
                color_scheme=theme, reduced_motion='reduce',
            )
            page = context.new_page()
            page.set_default_timeout(15000)
            page.goto(base + '#/library')
            wait_route(page, 'library')
            assert page.locator('html').get_attribute('data-theme') == theme
            for path in ['library', 'listen/c04-19', 'study/c04-19', 'notebook', 'about']:
                route(page, path)
                no_overflow(page, f'{width}/{theme}/{path}')
                contrast(page, f'{width}/{theme}/{path}')
            context.close()


def interaction_check(browser, base):
    context = browser.new_context(viewport={'width': 1440, 'height': 1000})
    context.add_init_script('''const NativeAudio = window.Audio;
        window.Audio = function (...args) { return window.qaAudio = new NativeAudio(...args); };''')
    page = context.new_page()
    page.set_default_timeout(15000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(base + '#/listen/c04-19')
    wait_route(page, 'listen')
    page.wait_for_function('() => Number(document.querySelector("#listen-seek")?.max) > 1')
    page.locator('#listen-play').click()
    page.wait_for_function('() => Number(document.querySelector("#listen-seek")?.value) > 0.3')
    page.locator('#listen-play').click()
    page.locator('#listen-options summary').click()
    page.get_by_label('播放速度').select_option('1.2')
    page.wait_for_function('() => qaAudio.playbackRate === 1.2')
    repeat = page.get_by_label('播放方式')
    assert repeat.input_value() == 'chapter'
    repeat.select_option('sentence')
    assert repeat.input_value() == 'sentence' and page.evaluate('() => qaAudio.paused')
    repeat.select_option('once')
    assert repeat.input_value() == 'once' and page.evaluate('() => qaAudio.paused')
    sleep = page.get_by_label('睡眠定时')
    sleep.select_option('30')
    assert page.evaluate('() => JSON.parse(localStorage.getItem("between_practice_v1")).sleepMinutes') == 30
    sleep.select_option('0')
    assert page.evaluate('() => JSON.parse(localStorage.getItem("between_practice_v1")).sleepMinutes') == 0
    sleep.press('Escape')
    assert page.locator('#listen-options[open]').count() == 0
    assert page.locator('#listen-options summary').evaluate('(el) => el === document.activeElement')
    page.locator('[data-action="toggle-sent-mark"]').first.click()
    assert len(state(page)['sessions']['c04-19']['marks']) == 1

    route(page, 'study/c04-19?tab=transfer')
    page.locator('#study-dialogue summary').click()
    assert page.locator('#study-dialogue h3').is_visible()
    page.locator('#transfer-input').fill('I watched the sun dip below the horizon.')
    page.locator('#transfer-form button[type="submit"]').click()
    page.wait_for_selector('#study-body .recording-row')
    assert 'I watched the sun dip below the horizon.' in page.locator('#study-body').inner_text()
    page.locator('[data-action="remove-custom-sentence"]').first.click()
    assert page.locator('#study-body .recording-row').count() == 0
    assert not errors, errors
    REPORT['interaction'].update({'listenControlsAndSingleLoop': True, 'playbackSettings': True, 'studyTransferAndDialogue': True})
    context.close()


def context_and_review_check(browser, base):
    context = browser.new_context(viewport={'width': 390, 'height': 844})
    page = context.new_page()
    page.set_default_timeout(15000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(base + '#/study/c04-19?tab=read')
    wait_route(page, 'study')
    page.locator('.commentary-prose .word-token[data-word="sun"]').first.click()
    page.wait_for_selector('#word-dialog[open]')
    page.wait_for_selector('#word-content .lesson-disclosure summary')
    page.locator('#word-content .lesson-disclosure summary').click()
    page.locator('#word-content .sense-choice').first.click()
    page.wait_for_function('() => JSON.parse(localStorage.between_listening_v2).wordContexts.length === 1')
    page.get_by_role('button', name='关闭释义', exact=True).click()
    book_record = next(item for item in state(page)['wordContexts'] if item['word'] == 'sun')
    assert book_record['senseId'] == 'dict:0' and book_record['meaning'] == DICTIONARY['sun']['senses'][0]

    # Select paragraph 3 which has two occurrences of 'light'.
    route(page, 'study/c04-19?tab=read&paragraph=3')
    rights = page.locator('.commentary-prose .word-token[data-word="light"]')
    assert rights.count() == 2
    for index, sense in [(0, 2), (1, 1)]:
        rights.nth(index).click()
        page.wait_for_selector('#word-dialog[open]')
        page.wait_for_selector('#word-content .lesson-disclosure summary')
        page.locator('#word-content .lesson-disclosure summary').click()
        page.locator('#word-content .sense-choice').nth(sense).click()
        page.get_by_role('button', name='关闭释义', exact=True).click()
    right_records = [item for item in state(page)['wordContexts'] if item['word'] == 'light']
    assert len(right_records) == 2
    assert len({item['offset'] for item in right_records}) == 2
    rights.first.click()
    page.wait_for_selector('#word-dialog[open]')
    page.locator('#word-content [data-action="toggle-context-word"]').first.click()
    page.get_by_role('button', name='关闭释义', exact=True).click()
    assert len([item for item in state(page)['wordContexts'] if item['word'] == 'light']) == 1

    # Notebook words view: navigate back to source and replay original paragraph range.
    route(page, 'notebook?view=words')
    no_overflow(page, '390/contextual-word-records')
    card = page.locator('.note-card').filter(has=page.get_by_role('heading', name='sun', exact=True))
    expect(card.locator('.notebook-phonetic')).to_have_text(f"[{DICTIONARY['sun']['phonetic']}]")
    senses = card.locator(':scope > .notebook-senses')
    expect(senses.locator('li')).to_have_text(DICTIONARY['sun']['senses'][:3])
    quote = card.locator('blockquote')
    assert senses.bounding_box()['y'] < quote.bounding_box()['y']
    assert book_record['sourceQuote'] in quote.text_content().replace('已选义', '')
    details = card.locator('.vocabulary-more')
    expect(details.locator('ol')).to_be_hidden()
    details.locator('summary').click()
    expect(details.locator('ol li')).to_have_text(DICTIONARY['sun']['definition'].splitlines())
    details.locator('summary').click()
    expect(page.locator('#toast')).to_be_hidden()
    page.screenshot(path=str(R / 'qa/screenshots/vocabulary-phone.png'))
    card.locator('[data-action="review-range"]').click()
    page.wait_for_function('() => document.querySelector("#mini-title")?.getAttribute("href") === "#/listen/c04-19" && document.querySelector("#mini-play")?.getAttribute("aria-label") === "暂停"')
    page.locator('#mini-play').click()
    card.get_by_role('link', name='回到原文 ↗').click()
    wait_route(page, 'study')
    page.locator('.study-tab[data-tab="words"]').click()
    expect(page.locator('#study-body .note-card').first.locator('.notebook-phonetic')).to_be_visible()
    route(page, 'study/c04-19?tab=words')
    page.reload()
    expect(page.locator('#study-body .note-card .notebook-phonetic').first).to_be_visible()
    route(page, 'about')
    expect(page.locator('#main')).to_contain_text('词典数据使用 ECDICT（MIT 许可）')
    expect(page.get_by_role('link', name='ECDICT')).to_have_count(0)
    expect(page.get_by_role('button', name='ECDICT')).to_have_count(0)
    response = page.request.get(urljoin(base, 'docs/licenses/ECDICT.txt'))
    assert response.ok and response.text() == (R / 'docs/licenses/ECDICT.txt').read_text()
    assert not errors, errors
    REPORT['interaction'].update({'explicitDictionarySensePersists': True, 'sameParagraphWordUsesSaveAndRemoveIndependently': True, 'recordReturnsToOriginalParagraph': True, 'dictionaryAndPhoneticsPrecedeOriginalQuote': True})
    context.close()


server = subprocess.Popen([sys.executable, 'tools/serve.py', str(DIST), '--port', '0'], cwd=R, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True)
port = int(server.stdout.readline().strip())
try:
    with sync_playwright() as playwright:
        candidates = [os.environ.get('BETWEEN_BROWSER'), shutil.which('chromium'),
                      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome']
        executable = next((path for path in candidates if path and Path(path).exists()), None)
        browser = playwright.chromium.launch(**({'executable_path': executable} if executable else {}), args=['--no-sandbox'])
        base = f'http://127.0.0.1:{port}/index.html'
        range_server_check(base)
        immediate_text_check(browser, base)
        for width, dpr in [(390, 1), (1440, 1), (390, 2), (390, 3)]:
            resource_check(browser, base, width, dpr)
        layout_check(browser, base)
        assert not REPORT['contrastFailures'], REPORT['contrastFailures']
        interaction_check(browser, base)
        context_and_review_check(browser, base)
        assert not REPORT['contrastFailures'], REPORT['contrastFailures']
        browser.close()
        REPORT['status'] = 'passed'
except Exception as error:
    REPORT['status'] = 'failed'
    REPORT['failure'] = str(error)
    raise
finally:
    server.terminate(); server.wait(timeout=10)
    (R / 'qa/reports/review-report.json').write_text(json.dumps(REPORT, ensure_ascii=False, indent=2) + '\n')
print('PASS: review layouts, solid text contrast, resource bytes, word contexts and range playback.')
