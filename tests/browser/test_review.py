"""Review remediation checks; browser emulation is not human/device acceptance."""
from pathlib import Path
from urllib.parse import urlparse, urljoin
from urllib.request import Request, urlopen
from urllib.error import HTTPError
import json, os, shutil, subprocess, sys, time
from playwright.sync_api import sync_playwright

R = Path(__file__).resolve().parents[2]
DIST = R / 'dist'
CHAPTERS = json.loads((R / 'data/chapters.json').read_text())
TIMINGS = json.loads((R / 'data/timings.json').read_text())
EDITORIAL = json.loads((R / 'data/learning-editorial.json').read_text())
DICTIONARY = json.loads((R / 'data/dictionary.json').read_text())
ART = json.loads((R / 'build/art-manifest.json').read_text())
REPORT = {'status': 'running', 'resources': [], 'layouts': [], 'contrast': [], 'contrastFailures': [], 'interaction': {},
          'limits': ['Viewport contraction is not an OS soft keyboard test.',
                     'CSS zoom is a browser layout check, not a device or screen reader test.',
                     'Local HTTP loading does not predict production network performance.',
                     'Incomplete media encodedBodyBytes=0 is missing encoded-byte evidence, not zero audio traffic.',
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
    wait_route(page, path.split('?')[0])


def seek(page, value):
    page.locator('#seek').evaluate('''(el, value) => {
      el.value = value; el.dispatchEvent(new Event('input', {bubbles: true}));
    }''', value)
    page.wait_for_function('value => Math.abs(Number(document.querySelector("#seek").value) - value) < .1', arg=value)


def state(page):
    return page.evaluate('JSON.parse(localStorage.getItem("between_listening_v2"))')


def start_ready_audio(page):
    page.locator('#play').click()
    page.wait_for_function('Number(document.querySelector("#seek").value) > .3')
    page.locator('#play').click()


def context_page(browser, base, viewport, **options):
    context = browser.new_context(viewport=viewport, **options)
    page = context.new_page()
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(base, wait_until='domcontentloaded')
    page.wait_for_selector('.home-title')
    return context, page, errors


def immediate_text_check(browser, base):
    context = browser.new_context(viewport={'width': 390, 'height': 844})
    page = context.new_page()
    art = []
    page.on('request', lambda request: art.append(request.url) if '/build/art/' in request.url else None)
    page.goto(base, wait_until='domcontentloaded')
    page.wait_for_selector('.home-title')
    assert page.locator('.home-title').evaluate('el => getComputedStyle(el).opacity') == '1'
    assert page.locator('main .primary').is_visible()
    assert page.locator('.seal-scene .seal').is_visible()
    page.wait_for_load_state('load')
    assert not art, art
    REPORT['interaction']['coreTextVisibleWithoutImage'] = True
    context.close()


def no_overflow(page, label):
    dimensions = page.evaluate('''() => ({
      viewport: document.documentElement.clientWidth,
      page: document.documentElement.scrollWidth,
      content: document.querySelector('#room-content')?.clientWidth,
      contentScroll: document.querySelector('#room-content')?.scrollWidth
    })''')
    assert dimensions['page'] <= dimensions['viewport'] + 2, (label, dimensions)
    if dimensions['content']:
        assert dimensions['contentScroll'] <= dimensions['content'] + 2, (label, dimensions)
    REPORT['layouts'].append({'case': label, **dimensions})


def contrast(page, label):
    # Test actual computed solid text/background pairs; decorative imagery is excluded.
    values = page.locator('''main h1, main h2, main .button, main .text-button,
      main .fine-print, main .story-summary, main .reading-intro > p,
      main .paragraph > p, main .review-status, main .disclosure > summary,
      main .library-filters label, main .chapter-card h3, #playback-range,
      .site-header nav a, #track-title, .player-dock button, .player-dock label,
      .player-dock select, .player-dock summary, #word-content .context-meaning,
      #word-content .fine-print, #word-content .word-source, .word-token rt,
      main .chip, main .cp-play, main .cp-mark, main .cp-seg, main .cp-state,
      main .ticket strong, main .stations strong, main .shelf-card strong''').evaluate_all('''elements => {
      const rgb = value => {
        const v = value.match(/[\\d.]+/g).map(Number);
        return value.startsWith('color(srgb') ? v.map((x,i) => i < 3 ? x*255 : x) : v;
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
        let background = [255,255,255];
        for (const style of chain) { background = over(rgb(style.backgroundColor),background); opacity *= +style.opacity; }
        let style = getComputedStyle(el);
        // Mobile icon controls replace their label with a visible pseudo-element.
        // Measure that rendered glyph; missing or unreadable replacements still fail.
        if (parseFloat(style.fontSize) === 0 && el.textContent.trim()) {
          const glyph = getComputedStyle(el, '::before');
          if (glyph.content && !['none', 'normal', '""'].includes(glyph.content)) {
            style = glyph;
            background = over(rgb(glyph.backgroundColor), background);
            opacity *= +glyph.opacity;
          }
        }
        const foreground = over(rgb(style.color),background);
        const a = lum(foreground), b = lum(background), size = parseFloat(style.fontSize);
        return {text: el.textContent.trim().slice(0,60), size, opacity,
          color: style.color, background, ratio: (Math.max(a,b)+.05)/(Math.min(a,b)+.05),
          required: size >= 24 || (size >= 18.66 && parseInt(style.fontWeight) >= 700) ? 3 : 4.5};
      });
    }''')
    assert values, label
    failures = [value for value in values if value['opacity'] != 1 or value['size'] < 12 or
                value['ratio'] + .01 < value['required']]
    if failures:
        REPORT['contrastFailures'].append({'case': label, 'values': failures})
    REPORT['contrast'].append({'case': label, 'textPairs': len(values),
                              'minimumRatio': round(min(v['ratio'] for v in values), 2)})


def resource_check(browser, base, width, dpr):
    context = browser.new_context(viewport={'width': width, 'height': 800}, device_scale_factor=dpr)
    page = context.new_page()
    requested, finished, errors = [], {}, []
    transfer = {}
    cdp = context.new_cdp_session(page)
    cdp.send('Network.enable')
    cdp.send('Network.setCacheDisabled', {'cacheDisabled': True})
    def received(event):
        item = transfer.get(event['requestId'])
        if item is not None:
            item['decodedBodyBytes'] += event['dataLength']
            item['encodedBodyBytes'] += event['encodedDataLength']
    def complete(event):
        item = transfer.get(event['requestId'])
        if item is not None:
            item['complete'] = True
            item['encodedResponseBytes'] = event['encodedDataLength']
    cdp.on('Network.requestWillBeSent', lambda event: transfer.update({event['requestId']:
      {'url': event['request']['url'], 'decodedBodyBytes': 0, 'encodedBodyBytes': 0, 'complete': False}}))
    cdp.on('Network.dataReceived', received)
    cdp.on('Network.loadingFinished', complete)
    page.on('request', lambda request: requested.append(request.url))
    page.on('requestfinished', lambda request: finished.setdefault(request.url, []).append(request.sizes()))
    page.on('pageerror', lambda error: errors.append(str(error)))
    started = time.monotonic()
    page.goto(base, wait_until='domcontentloaded')
    page.wait_for_selector('.home-title')
    text_ms = round((time.monotonic() - started) * 1000)
    assert page.locator('.home-title').evaluate('el => getComputedStyle(el).opacity') == '1'
    assert page.locator('.seal-scene .seal').is_visible()
    page.wait_for_load_state('load')
    assert not any('/build/art/' in url for url in requested), requested
    assert not any('/assets/audio/' in url for url in requested), requested
    landing = [{'path': urlparse(url).path, **sizes} for url, responses in finished.items() for sizes in responses]
    assert all(url in finished for url in requested), requested
    total = sum(item['responseBodySize'] for item in landing)
    landing_urls = set(requested)
    budget = (400 if width < 600 and dpr == 1 else 800 if dpr <= 2 else 1500) * 1024
    assert total <= budget, (width, dpr, total, budget)
    snapshot = {'viewportWidth': width, 'deviceScaleFactor': dpr, 'landingRequests': landing,
                'serverSupportsByteRanges': True,
                'landingResponseBodyBytes': total, 'landingBudgetBytes': budget,
                'landingResponseBytesWithHeaders': sum(item['responseBodySize'] + item['responseHeadersSize'] for item in landing),
                'textVisibleMs': text_ms}
    route(page, 'room/c04-19')
    page.wait_for_function('Number(document.querySelector("#seek").max) > 1')
    page.locator('#play').click()
    page.wait_for_function('Number(document.querySelector("#seek").value) > .3')
    page.locator('#play').click()
    audio = [url for url in requested if '/assets/audio/' in url]
    assert audio, requested
    snapshot['roomRequests'] = [{'path': urlparse(url).path,
      'completedResponseSizes': finished.get(url),
      'observedTransfers': [{key:value for key,value in item.items() if key != 'url'}
                            for item in transfer.values() if item['url'] == url],
      'assetBytes': (DIST / urlparse(url).path.lstrip('/')).stat().st_size}
      for url in dict.fromkeys(requested) if url not in landing_urls]
    assert all(any(item['decodedBodyBytes'] > 0 for item in transfer.values() if item['url'] == url)
               for url in audio), audio
    snapshot['audioActuallyPlayed'] = True
    snapshot['externalRequests'] = [url for url in requested if urlparse(url).netloc != urlparse(base).netloc]
    assert not snapshot['externalRequests'], snapshot
    REPORT['resources'].append(snapshot)
    assert not errors, errors
    context.close()


def layout_check(browser, base):
    for width, height in [(320, 568), (390, 844), (667, 375)]:
        context, page, errors = context_page(browser, base, {'width': width, 'height': height}, reduced_motion='reduce')
        for path in ['', 'library', 'catalog', 'story/c04-19', 'notebook',
                     'notebook?view=words', 'notebook?view=notes', 'notebook?view=attempts', 'about',
                     'commute', 'commute/c05-18', 'colors']:
            if path: route(page, path)
            no_overflow(page, f'{width}x{height}/{path or "welcome"}')
            contrast(page, f'{width}x{height}/{path or "welcome"}')
            if path == 'library':
                assert page.locator('[data-library-carousel]').count() == 1
                assert page.locator('[data-carousel-slide]').count() == 5
                assert page.locator('[data-carousel-slide][data-active="true"]').count() == 1
                assert page.locator('.chapter-card, #library-filter').count() == 0
            if path == 'catalog' and width == 390:
                assert page.locator('[data-catalog-view="list"] .chapter-card.chapter-row').count() == len(CHAPTERS)
                visible = page.locator('.chapter-row').evaluate_all('''els => els.filter(el => {
                  const r = el.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight;
                }).length''')
                assert visible >= 2, visible
        route(page, 'room/c04-19')
        for stage in range(4):
            select_stage(page, stage)
            no_overflow(page, f'{width}x{height}/stage-{stage}')
            contrast(page, f'{width}x{height}/stage-{stage}')
            assert page.locator('#play').is_visible()
        select_stage(page, 1)
        page.locator('.room-tools > summary').click()
        page.locator('#note').fill('Isolated viewport contraction record')
        page.set_viewport_size({'width': width, 'height': max(280, height // 2)})
        page.locator('#note').focus()
        page.locator('#note').fill('Input remains usable after viewport contraction')
        no_overflow(page, f'{width}/editing-contracted-viewport')
        page.set_viewport_size({'width': width, 'height': height})
        page.reload()
        wait_route(page, 'room/c04-19')
        assert page.locator('#note').input_value() == 'Input remains usable after viewport contraction'
        page.locator('.room-tools > summary').click()
        page.screenshot(path=str(R / f'qa/screenshots/review-room-{width}.png'), animations='disabled')
        assert not errors, errors
        context.close()
    context, page, errors = context_page(browser, base, {'width': 1280, 'height': 900}, reduced_motion='reduce')
    page.evaluate('document.documentElement.style.zoom = "2"')
    for path in ['', 'library', 'catalog', 'room/c04-19']:
        if path: route(page, path)
        no_overflow(page, f'200%-CSS-zoom/{path or "welcome"}')
    select_stage(page, 1)
    page.locator('#word-mode').click()
    page.locator('.word-token[tabindex="0"]').first.press('Enter')
    assert page.locator('#word-dialog').is_visible()
    no_overflow(page, '200%-CSS-zoom/word-panel')
    page.keyboard.press('Escape')
    assert not errors, errors
    context.close()



def select_stage(page, number, full=True):
    page.locator(f'button[data-stage="{number}"]').click()
    if page.locator('#confirm-read').evaluate('e => e.open'):
        page.locator('[data-action="confirm-read"]').click()
    if number == 1 and full and not page.locator('.full-transcript').evaluate('e => e.open'):
        page.locator('.full-transcript > summary').click()

def interaction_check(browser, base):
    context, page, errors = context_page(browser, base, {'width': 390, 'height': 844}, reduced_motion='reduce')
    route(page, 'room/c04-19')
    start_ready_audio(page)
    select_stage(page, 1)
    assert page.locator('.paragraph .word-token[tabindex="0"]').count() == 0
    page.locator('#word-mode').click()
    assert page.locator('.paragraph .word-token[tabindex="0"]').count() == 1
    token = page.locator('.paragraph .word-token[tabindex="0"]')
    token.focus(); page.keyboard.press('Tab')
    assert page.evaluate('document.activeElement.dataset.action') == 'next'
    token.focus(); page.keyboard.press('ArrowRight'); page.keyboard.press('Enter')
    assert page.locator('#word-dialog').is_visible()
    previous = page.locator('#room-content').evaluate('el => el.scrollTop')
    page.keyboard.press('Escape')
    assert not page.locator('#word-dialog').is_visible()
    assert page.evaluate('document.activeElement.classList.contains("word-token")')
    assert page.locator('#room-content').evaluate('el => el.scrollTop') == previous
    page.keyboard.press('Escape')
    assert page.locator('#word-mode').get_attribute('aria-pressed') == 'false'
    select_stage(page, 2)
    timed = [(index, timing) for index, timing in enumerate(TIMINGS['c04-19']['paragraphs']) if timing]
    target_index, target = timed[min(10, len(timed)-2)]
    next_index, following = next((index, timing) for index, timing in timed if index > target_index)
    seek(page, target['start'] + .5)
    page.locator('#play').click()
    page.wait_for_function('index => document.querySelector(".paragraph.is-current")?.dataset.paragraph === String(index)', arg=target_index)
    scroller = page.locator('#room-content')
    scroller.hover(); page.mouse.wheel(0, -220)
    page.wait_for_function('document.querySelector("#room-content").dataset.follow === "false"')
    manual = scroller.evaluate('el => el.scrollTop')
    window_y = page.evaluate('scrollY')
    seek(page, following['start'] - .2)
    page.wait_for_function('index => document.querySelector(".paragraph.is-current")?.dataset.paragraph === String(index)', arg=next_index)
    assert abs(scroller.evaluate('el => el.scrollTop') - manual) <= 2
    assert page.evaluate('scrollY') == window_y
    page.locator('#resume-follow').click()
    assert scroller.get_attribute('data-follow') == 'true'
    active = page.locator('.paragraph.is-current').bounding_box()
    frame = scroller.bounding_box()
    assert frame['y'] <= active['y'] <= frame['y'] + frame['height']
    assert page.evaluate('scrollY') == window_y
    page.locator('#play').click()
    select_stage(page, 1)
    index, shortest = min(timed, key=lambda item: item[1]['end'] - item[1]['start'])
    page.locator(f'.paragraph[data-paragraph="{index}"] [data-action="play-range"]').click()
    page.locator('#range-loop').click()
    assert page.locator('#range-loop').get_attribute('aria-pressed') == 'true'
    assert '选段' in page.locator('#playback-range').inner_text()
    page.wait_for_function('end => Number(document.querySelector("#seek").value) > end - .3', arg=shortest['end'], timeout=20000)
    page.wait_for_function('start => Number(document.querySelector("#seek").value) < start + 1', arg=shortest['start'], timeout=4000)
    assert page.locator('#play').get_attribute('aria-label') == '暂停'
    page.locator('#full-playback').click()
    assert '整篇' in page.locator('#playback-range').inner_text()
    route(page, 'room/c05-18')
    assert '整篇' in page.locator('#playback-range').inner_text()
    REPORT['interaction'].update({'reducedMotionJourney': True, 'wordModeSingleTabStop': True,
      'wordModeTabReachesPrimaryProgression': True,
      'escapeReturnsWordFocus': True, 'wordPanelKeepsReadingPosition': True,
      'manualReviewSurvivesActualParagraphBoundary': True, 'followResumesWithinContentOnly': True,
      'rangeLoopsAtItsOwnBoundary': True, 'fullPlaybackAndChapterSwitchClearRange': True})
    assert not errors, errors
    context.close()


def context_and_review_check(browser, base):
    context, page, errors = context_page(browser, base, {'width': 390, 'height': 844}, reduced_motion='reduce')
    route(page, 'room/c04-19')
    start_ready_audio(page)
    select_stage(page, 1)
    page.locator('#word-mode').click()
    for key in ['sets', 'unusual', 'angle', 'sliding']:
        annotation = next(item for item in EDITORIAL['c04-19']['contexts'] if item['word'] == key)
        token = page.locator(f'.paragraph[data-paragraph="{annotation["paragraph"]}"] .word-token[data-word="{key}"]').first
        token.click()
        assert annotation['meaning'] in page.locator('.context-meaning').inner_text()
        assert annotation['partOfSpeech'] in page.locator('.context-meaning').inner_text()
        page.locator('#word-content [data-action="toggle-word"]').click()
        page.keyboard.press('Escape')
        page.wait_for_function('!document.querySelector("#word-dialog").open')
        assert token.locator('rt').inner_text() == annotation['inlineMeaning']
        record = next(item for item in state(page)['wordContexts'] if item['word'] == key)
        assert record['meaning'] == annotation['meaning'] and record['sourceQuote'] == annotation['quote']
    no_overflow(page, '390/contextual-vocabulary')
    contrast(page, '390/contextual-vocabulary')
    first_paragraph = page.locator('.paragraph[data-paragraph="0"]')
    first_paragraph.evaluate('el => {const box = document.querySelector("#room-content"); box.scrollTop += el.getBoundingClientRect().top - box.getBoundingClientRect().top - 12;}')
    page.locator('#word-mode').click()
    page.screenshot(path=str(R / 'qa/screenshots/review-context-reading-mobile.png'), animations='disabled')
    page.locator('#word-mode').click()
    page.locator('.paragraph[data-paragraph="0"] .word-token[data-word="angle"]').click()
    reading_position = page.locator('#room-content').evaluate('el => el.scrollTop')
    current_hash = page.evaluate('location.hash')
    page.evaluate('history.back()')
    page.wait_for_function('!document.querySelector("#word-dialog").open')
    assert page.evaluate('location.hash') == current_hash
    assert page.locator('#room-content').evaluate('el => el.scrollTop') == reading_position
    book = page.locator('.paragraph[data-paragraph="0"] .word-token[data-word="sun"]').first
    before = len(state(page)['wordContexts'])
    book.click()
    assert page.locator('#word-content [data-action="toggle-word"]').is_disabled()
    assert len(state(page)['wordContexts']) == before
    page.locator('.dictionary-details > summary').click()
    page.locator('#word-sense').select_option('0')
    page.locator('#word-content [data-action="toggle-word"]').click()
    page.keyboard.press('Escape')
    page.wait_for_function('!document.querySelector("#word-dialog").open')
    book_record = next(item for item in state(page)['wordContexts'] if item['word'] == 'sun')
    assert book_record['senseId'] == 'dictionary:0' and book_record['meaning'] == DICTIONARY['sun']['senses'][0]
    no_overflow(page, '390/personal-dictionary-choice')
    contrast(page, '390/personal-dictionary-choice')
    rights = page.locator('.paragraph[data-paragraph="3"] .word-token[data-word="light"]')
    assert rights.count() == 2
    for index, sense in [(0, 2), (1, 1)]:
        rights.nth(index).click()
        assert page.locator('#word-content [data-action="toggle-word"]').is_disabled()
        page.locator('.dictionary-details > summary').click()
        page.locator('#word-sense').select_option(str(sense))
        page.locator('#word-content [data-action="toggle-word"]').click()
        page.keyboard.press('Escape')
        page.wait_for_function('!document.querySelector("#word-dialog").open')
        assert rights.nth(index).locator('rt').inner_text() == '已选义'
        assert rights.nth(index).locator('rt').get_attribute('title') == DICTIONARY['light']['senses'][sense]
    right_records = [item for item in state(page)['wordContexts'] if item['word'] == 'light']
    assert len(right_records) == 2
    assert {item['offset'] for item in right_records} == {199, 270}
    assert len({item['sourceQuote'] for item in right_records}) == 2
    rights.first.click()
    page.locator('#word-content [data-action="toggle-word"]').click()
    page.keyboard.press('Escape')
    page.wait_for_function('!document.querySelector("#word-dialog").open')
    assert rights.first.locator('rt').count() == 0
    assert rights.nth(1).locator('rt').get_attribute('title') == DICTIONARY['light']['senses'][1]
    assert len([item for item in state(page)['wordContexts'] if item['word'] == 'light']) == 1
    no_overflow(page, '390/same-word-independent-uses')
    select_stage(page, 3)
    first = 'An isolated historic first attempt, seeded as a legacy fixture.'
    # The former text-entry UI was removed by the current user request. Keep
    # legacy preservation coverage using explicitly isolated native storage.
    legacy = state(page)
    legacy['sessions']['c04-19']['drafts']['0'] = {'first': first, 'current': first}
    page.evaluate('(value) => localStorage.setItem("between_listening_v2", JSON.stringify(value))', legacy)
    page.reload(); wait_route(page, 'room/c04-19')
    route(page, 'library')
    assert page.locator('.review-prompts').is_visible()
    page.locator('.review-prompts [data-action="toggle-review-prompts"]').click()
    assert state(page)['reviewPrompts'] is False
    page.reload(); wait_route(page, 'library')
    assert page.locator('.review-prompts').count() == 0
    route(page, 'notebook?view=attempts')
    page.locator('.review-preferences > summary').click()
    page.locator('[data-action="toggle-review-prompts"]').click()
    route(page, 'library')
    page.locator('.review-prompts [data-action="review-passage"]').first.click()
    wait_route(page, 'room/c04-19')
    assert page.locator('#memorization-original').is_hidden()
    page.locator('[data-action="reveal"]').click()
    assert page.locator('#memorization-original').is_visible()
    assert state(page)['sessions']['c04-19']['drafts']['0']['first'] == first
    route(page, 'notebook?view=words')
    no_overflow(page, '390/contextual-word-records')
    contrast(page, '390/contextual-word-records')
    record = page.locator('.word-record').filter(has=page.get_by_role('heading', name='angle', exact=True))
    record.locator('.record-actions a').click()
    wait_route(page, 'room/c04-19')
    assert page.locator('.paragraph[data-paragraph="0"]').is_visible()
    assert page.locator('[data-stage="1"]').get_attribute('aria-current') == 'step'
    route(page, 'room/c05-18')
    route(page, 'notebook?view=words')
    record = page.locator('.word-record').filter(has=page.get_by_role('heading', name='angle', exact=True))
    record.locator('[data-action="review-range"]').click()
    page.wait_for_function('document.querySelector("#track-title").getAttribute("href") === "#/room/c04-19" && document.querySelector("#play").getAttribute("aria-label") === "暂停"')
    page.wait_for_function('start => Number(document.querySelector("#seek").value) > start + .3', arg=TIMINGS['c04-19']['paragraphs'][0]['start'])
    assert '选段' in page.locator('#playback-range').inner_text()
    assert page.locator('main').get_attribute('data-route') == 'notebook'
    assert state(page)['sessions']['c04-19']['drafts']['0']['first'] == first
    page.locator('#play').click()
    REPORT['interaction'].update({'firstChapterContextMeaningsAndSavedQuotes': ['sets', 'unusual', 'angle', 'sliding'],
      'inlineEditorialMeaningsRemainReadable': True, 'historyBackClosesWordPanelWithoutMovingText': True,
      'unselectedDictionaryWordCannotBeCollected': True, 'explicitDictionarySensePersists': True,
      'sameParagraphWordUsesSaveAndRemoveIndependently': True,
      'reviewPreferencePersistsAcrossReload': True, 'legacyFirstAttemptSurvivesCurrentRecordingView': True,
      'recordReturnsToOriginalParagraph': True, 'recordReplaysOriginalRangeAcrossChapters': True})
    assert not errors, errors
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
print('PASS: review layouts, solid text contrast, actual resource bytes, word mode, follow and repeated range playback.')
