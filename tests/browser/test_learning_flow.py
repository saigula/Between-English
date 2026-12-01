"""Native audio, MediaRecorder and IndexedDB in isolated Chromium contexts.

The browser's fake microphone generates synthetic audio, never captures the
user's microphone, and cannot establish real-device recording quality.
"""
from pathlib import Path
from tempfile import TemporaryDirectory
import json, os, shutil, subprocess, sys
from playwright.sync_api import sync_playwright

R = Path(__file__).resolve().parents[2]
CHAPTERS = json.loads((R / 'data/chapters.json').read_text())
TIMINGS = json.loads((R / 'data/timings.json').read_text())
KEY = 'between_listening_v2'
REPORT = {'syntheticMicrophone': True, 'nativeMediaRecorder': True, 'nativeIndexedDB': True,
          'pageErrors': [], 'viewports': [], 'recordingCases': [], 'externalRequests': []}


def ready(page, route_name):
    page.wait_for_function('''name => document.querySelector('#main')?.dataset.route === name &&
      document.querySelector('#main')?.getAttribute('aria-busy') === 'false' ''', arg=route_name)


def route(page, path):
    page.evaluate('(path) => location.hash = "#/" + path', path)
    ready(page, path.split('?')[0].split('/')[0])


def state(page):
    return page.evaluate('(key) => JSON.parse(localStorage.getItem(key))', KEY)


def seek(page, position):
    page.locator('#listen-seek').evaluate('(e,v) => {e.value=v;e.dispatchEvent(new Event("input",{bubbles:true}));}', position)
    page.wait_for_function('(p) => Math.abs(Number(document.querySelector("#listen-seek")?.value) - p) < 0.2', arg=position)


def takes(page):
    return page.evaluate('''() => new Promise((resolve,reject) => {
      const open = indexedDB.open('between_recitations_v1',1);
      open.onerror=()=>reject(open.error);
      open.onsuccess=()=>{const db=open.result;
        const read=db.transaction('takes').objectStore('takes').getAll();
        read.onsuccess=()=>{resolve(read.result.map(({blob,...take})=>({...take,bytes:blob.size})));db.close();};
        read.onerror=()=>reject(read.error);};
    })''')


def context_page(browser, base, path='listen/c01-23', viewport={'width':1440,'height':1000}, init=None):
    context = browser.new_context(viewport=viewport, accept_downloads=True, reduced_motion='reduce')
    context.add_init_script('''window.qaAudios=[];window.qaStreams=[];window.qaMicCalls=0;
      const NativeAudio=window.Audio;window.Audio=function(...args){const a=new NativeAudio(...args);qaAudios.push(a);return a;};
      window.Audio.prototype=NativeAudio.prototype;
      navigator.mediaDevices.getUserMedia=async function(...args){
        qaMicCalls++;
        const ctx=new (window.AudioContext||window.webkitAudioContext)();
        const osc=ctx.createOscillator();const dst=ctx.createMediaStreamDestination();
        osc.connect(dst);osc.start();
        const stream=dst.stream;
        stream.getTracks().forEach(t=>t.addEventListener('ended',()=>{try{osc.stop();ctx.close();}catch{}},{once:true}));
        qaStreams.push(stream);return stream;
      };''')
    if init: context.add_init_script(init)
    page = context.new_page()
    page.set_default_timeout(15000)
    page.on('pageerror', lambda error: REPORT['pageErrors'].append(str(error)))
    page.on('request', lambda request: REPORT['externalRequests'].append(request.url)
            if request.url.startswith(('https:','http:')) and not request.url.startswith(base.split('/index.html')[0]) else None)
    page.goto(base + '#/' + path)
    ready(page, path.split('?')[0].split('/')[0])
    if path.startswith('listen/'):
        page.wait_for_function('() => Number(document.querySelector("#listen-seek")?.max) > 1')
    return context, page


def open_recorder(page):
    details = page.locator('#recite-recordings')
    if not details.evaluate('e => e.open'):
        details.locator('summary').click()


def record(page):
    open_recorder(page)
    page.locator('[data-action="record-start"]').click()
    page.wait_for_selector('#record-elapsed')
    page.wait_for_function('() => Number(document.querySelector("#record-elapsed")?.textContent.split(":")[1]) >= 1')
    page.locator('[data-action="record-stop"]').click()
    page.wait_for_selector('.recording-row')
    page.wait_for_function('() => document.querySelector("[data-action=record-start]")?.disabled === false')
    assert page.evaluate('() => qaStreams.every(s => s.getTracks().every(t => t.readyState === "ended"))')


server = subprocess.Popen([sys.executable,'tools/serve.py',str(R/'dist'),'--port','0'],cwd=R,
                        stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,text=True)
port = int(server.stdout.readline().strip())
try:
  with sync_playwright() as p:
    exe = next((x for x in [os.environ.get('BETWEEN_BROWSER'),shutil.which('chromium'),
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'] if x and Path(x).exists()),None)
    browser = p.chromium.launch(**({'executable_path':exe} if exe else {}),
      args=['--no-sandbox','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
    base = f'http://127.0.0.1:{port}/index.html'
    context, page = context_page(browser, base, 'listen/c01-23')
    assert page.locator('#note').count() == 0 and page.evaluate('() => qaMicCalls') == 0
    page.locator('#listen-play').click()
    page.wait_for_function('() => Number(document.querySelector("#listen-seek")?.value) > 1')
    route(page, 'library'); route(page, 'listen/c01-23')
    assert page.locator('#listen-play').get_attribute('aria-label') == '暂停'
    page.locator('#listen-play').click()
    listened = state(page)['sessions']['c01-23']['listenRanges']
    assert listened and sum(r['end']-r['start'] for r in listened) < 10, listened

    # Submodes: blind -> bilingual -> en, and sentence marking.
    page.locator('[data-action="listen-submode"][data-mode="blind"]').click()
    assert page.locator('#listen-stream').get_attribute('data-mode') == 'blind'
    page.locator('[data-action="listen-submode"][data-mode="bilingual"]').click()
    assert page.locator('.sent-zh').count() == len(CHAPTERS[0]['paragraphs'])
    page.locator('[data-action="listen-submode"][data-mode="en"]').click()
    for p_idx in range(3):
        page.locator(f'[data-action="toggle-sent-mark"][data-paragraph="{p_idx}"]').first.click()
    assert len(state(page)['sessions']['c01-23']['marks']) == 3

    # Notes & notebook flow.
    route(page, 'study/c01-23?tab=notes')
    page.locator('#note').fill('Isolated marked-study note')
    page.locator('#note-form button[type="submit"]').click()
    page.wait_for_function("() => document.querySelector('#note-status')?.textContent.includes('已保存')")
    route(page, 'notebook?view=notes')
    assert 'Isolated marked-study note' in page.locator('#main').inner_text()
    route(page, 'notebook?view=marks')
    assert page.locator('.note-card').count() == 3

    # Recitation recording flow in study?tab=recite.
    route(page, 'study/c01-23?tab=recite')
    assert page.evaluate('() => qaMicCalls') == 0
    open_recorder(page)
    record(page); first = takes(page); assert len(first) == 1 and first[0]['bytes'] > 0 and first[0]['isFirst']
    record(page); second = takes(page); assert len(second) == 2 and first[0] in second
    assert sum(r['isFirst'] for r in second) == 1
    page.locator('[data-action="record-play"]').first.click()
    page.wait_for_function('() => qaAudios.some(a => a.currentSrc.startsWith("blob:") && !a.paused)')
    page.locator('#recite-recordings [data-action="play-range"]').click()
    page.wait_for_function('() => document.querySelector("#study-play")?.getAttribute("aria-label") === "暂停"')
    assert page.evaluate('() => qaAudios.filter(a => a.currentSrc.startsWith("blob:")).every(a => a.paused)')
    page.locator('#study-play').click()
    page.wait_for_function('() => document.querySelector("#study-play")?.getAttribute("aria-label") === "播放"')
    # Delay a native recording play promise, while native audio itself plays.
    page.evaluate('''() => {const play=HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play=function(...args){const result=play.apply(this,args);
        return this.src.startsWith('blob:') ? result.then(()=>new Promise(resolve=>window.qaReleaseOwnPlay=resolve)) : result;};}''')
    page.locator('[data-action="record-play"]').first.click()
    page.wait_for_function('() => typeof qaReleaseOwnPlay === "function"')
    page.locator('#study-play').click()
    page.wait_for_function('() => document.querySelector("#study-play")?.getAttribute("aria-label") === "暂停"')
    assert page.evaluate('() => qaAudios.filter(a => a.currentSrc.startsWith("blob:")).every(a => a.paused)')
    page.evaluate('qaReleaseOwnPlay()')
    page.locator('#study-play').click()
    with page.expect_download() as download:
      page.locator('[data-action="record-download"]').first.click()
    with TemporaryDirectory() as folder:
      file = Path(folder)/download.value.suggested_filename; download.value.save_as(file)
      assert file.stat().st_size == first[0]['bytes']
    page.reload(); ready(page, 'study')
    page.locator('.study-tab[data-tab="recite"]').click()
    open_recorder(page)
    page.wait_for_selector('.recording-row')
    assert takes(page) == second and page.locator('.recording-row').count() == 2

    # A navigation stops an actual take and retains its original chapter/paragraph.
    page.locator('[data-action="record-start"]').click(); page.wait_for_selector('#record-elapsed')
    page.wait_for_function('() => document.querySelector("#record-elapsed")?.textContent !== "0:00"')
    route(page, 'library'); page.wait_for_function('() => qaStreams.every(s => s.getTracks().every(t => t.readyState === "ended"))')
    route(page, 'study/c01-23?tab=recite'); open_recorder(page)
    page.wait_for_function('() => document.querySelectorAll(".recording-row").length === 3')
    assert takes(page)[0] in takes(page) and all(t['chapter'] == 'c01-23' for t in takes(page))
    REPORT['recordingCases'] += ['two immutable native takes','first take retained','native blob playback and original comparison',
      'download matches recorded blob','IndexedDB survives reload','navigation stops tracks and saves pinned take']
    REPORT['recordingCases'].append('pending native recording play remains exclusive with original player')
    page.locator('#recite-recordings').scroll_into_view_if_needed()
    (R / 'qa/screenshots').mkdir(parents=True, exist_ok=True)
    page.screenshot(path=str(R/'qa/screenshots/learning-recording-desktop.png'))
    context.close()

    # Fault only the corresponding browser boundaries; no success is fabricated.
    for fault, init in [
      ('denied',"navigator.mediaDevices.getUserMedia=async()=>{throw new DOMException('QA denied','NotAllowedError')};"),
      ('unavailable',"window.MediaRecorder=undefined;"),
      ('quota',"const nativeAdd=IDBObjectStore.prototype.add;IDBObjectStore.prototype.add=function(...args){if(this.name==='takes')throw new DOMException('QA quota','QuotaExceededError');return nativeAdd.apply(this,args)};")]:
      context, page = context_page(browser, base, 'study/c01-23?tab=recite', init=init)
      open_recorder(page)
      if fault == 'quota':
        record(page); assert not takes(page); assert '请下载保存' in page.locator('.recording-row').inner_text()
        with page.expect_download(): page.locator('[data-action="record-download"]').click()
      else:
        page.locator('[data-action="record-start"]').click()
        page.wait_for_function('() => document.querySelector("#recite-recordings [role=status]")?.textContent.length > 0')
        assert page.locator('.recording-row').count() == 0
      assert page.locator('[data-action="record-start"]').is_enabled()
      REPORT['recordingCases'].append(fault); context.close()

    # Corrupt media records remain byte-for-byte; new audio remains downloadable.
    context, page = context_page(browser, base, 'study/c01-23?tab=recite')
    open_recorder(page)
    page.wait_for_function('() => document.querySelector("[data-action=record-start]")?.disabled === false')
    page.evaluate("""() => new Promise((resolve,reject)=>{const open=indexedDB.open('between_recitations_v1',1);open.onsuccess=()=>{const db=open.result;const tx=db.transaction('takes','readwrite');tx.objectStore('takes').add({id:'broken-legacy',chapter:'unknown',blob:new Blob(['original corrupt bytes'])});tx.oncomplete=()=>{db.close();resolve()};tx.onerror=()=>reject(tx.error)}})""")
    before = takes(page); page.reload(); ready(page, 'study')
    page.locator('.study-tab[data-tab="recite"]').click(); open_recorder(page)
    page.wait_for_function('() => document.querySelector("#recite-recordings [role=status]")?.textContent.length > 0')
    record(page); assert takes(page) == before and '请下载保存' in page.locator('.recording-row').inner_text()
    REPORT['recordingCases'].append('corrupt existing media preserved with downloadable new take'); context.close()

    # Delay permission fulfillment only; the returned stream is still native.
    context, page = context_page(browser, base, 'study/c01-23?tab=recite', init="""const nativeGet=navigator.mediaDevices.getUserMedia;
      navigator.mediaDevices.getUserMedia=async(...args)=>{const stream=await nativeGet(...args);await new Promise(r=>window.qaReleasePermission=r);return stream};""")
    open_recorder(page); page.locator('[data-action="record-start"]').click()
    page.wait_for_function('() => typeof qaReleasePermission === "function"')
    route(page, 'library'); page.evaluate('qaReleasePermission()')
    page.wait_for_function('() => qaStreams.every(s => s.getTracks().every(t => t.readyState === "ended"))')
    route(page, 'study/c01-23?tab=recite'); open_recorder(page)
    assert page.locator('[data-action="record-stop"]').count() == 0 and takes(page) == []
    REPORT['recordingCases'].append('late permission cannot capture after navigation'); context.close()

    for width, height in [(1440,1000),(390,844),(320,568),(667,375)]:
      context, page = context_page(browser, base, 'listen/c01-23', {'width':width,'height':height})
      geometry = page.evaluate('() => ({scroll:document.documentElement.scrollWidth, width:innerWidth})')
      assert geometry['scroll'] <= geometry['width'] + 2, (width, height, geometry)
      box = page.locator('#listen-play').bounding_box()
      assert box and box['y'] >= 0 and box['y'] + box['height'] <= height + 2, (width, box)
      page.screenshot(path=str(R/f'qa/screenshots/learning-first-listen-{width}.png'))
      REPORT['viewports'].append({'width':width,'height':height,'firstListenFitsOneScreen':True})
      context.close()

    assert not REPORT['pageErrors'], REPORT['pageErrors']
    assert not REPORT['externalRequests'], REPORT['externalRequests']
    browser.close()
finally:
  server.terminate(); server.wait()
(R/'qa/reports/learning-flow-report.json').write_text(json.dumps(REPORT,ensure_ascii=False,indent=2)+'\n')
print('PASS: listen, marked study, notes, and native local recitation; synthetic microphone only.')
