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


def ready(page, path):
    page.wait_for_function('''path => document.querySelector('main')?.dataset.route === path &&
      document.querySelector('main')?.getAttribute('aria-busy') === 'false' ''', arg=path)


def route(page, path):
    page.evaluate('(path) => location.hash = "#/" + path', path)
    ready(page, path.split('?')[0])


def stage(page, number, confirm=True):
    page.locator(f'button[data-stage="{number}"]').click()
    if page.locator('#confirm-read').evaluate('e => e.open'):
        if not confirm: return
        page.locator('[data-action="confirm-read"]').click()
    assert page.locator(f'button[data-stage="{number}"]').get_attribute('aria-current') == 'step'


def state(page):
    return page.evaluate('(key) => JSON.parse(localStorage.getItem(key))', KEY)


def seek(page, position):
    page.locator('#seek').evaluate('(e,v) => {e.value=v;e.dispatchEvent(new Event("input",{bubbles:true}));}', position)
    page.wait_for_function('(p) => Math.abs(Number(document.querySelector("#seek").value)-p)<.2', arg=position)


def takes(page):
    return page.evaluate('''() => new Promise((resolve,reject) => {
      const open = indexedDB.open('between_recitations_v1',1);
      open.onerror=()=>reject(open.error);
      open.onsuccess=()=>{const db=open.result;
        const read=db.transaction('takes').objectStore('takes').getAll();
        read.onsuccess=()=>{resolve(read.result.map(({blob,...take})=>({...take,bytes:blob.size})));db.close();};
        read.onerror=()=>reject(read.error);};
    })''')


def context_page(browser, base, viewport={'width':1440,'height':1000}, init=None):
    context = browser.new_context(viewport=viewport, accept_downloads=True, reduced_motion='reduce')
    context.add_init_script('''window.qaAudios=[];window.qaStreams=[];window.qaMicCalls=0;
      const NativeAudio=window.Audio;window.Audio=function(...args){const a=new NativeAudio(...args);qaAudios.push(a);return a;};
      window.Audio.prototype=NativeAudio.prototype;
      const get=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
      navigator.mediaDevices.getUserMedia=async function(...args){qaMicCalls++;const stream=await get(...args);qaStreams.push(stream);return stream;};''')
    if init: context.add_init_script(init)
    page=context.new_page()
    page.on('pageerror', lambda error: REPORT['pageErrors'].append(str(error)))
    page.on('request', lambda request: REPORT['externalRequests'].append(request.url)
            if request.url.startswith(('https:','http:')) and not request.url.startswith(base.split('/index.html')[0]) else None)
    page.goto(base+'#/room/alice-1');ready(page,'room/alice-1')
    page.wait_for_function('Number(document.querySelector("#seek").max)>1')
    return context,page


def record(page):
    page.locator('[data-action="record-start"]').click()
    page.wait_for_selector('#record-elapsed')
    page.wait_for_function('Number(document.querySelector("#record-elapsed").textContent.split(":")[1])>=1')
    page.locator('[data-action="record-stop"]').click()
    page.wait_for_selector('.recording-item')
    page.wait_for_function('document.querySelector("[data-action=record-start]")?.disabled === false')
    assert page.evaluate('qaStreams.every(s=>s.getTracks().every(t=>t.readyState==="ended"))')


server=subprocess.Popen([sys.executable,'tools/serve.py',str(R/'dist'),'--port','0'],cwd=R,
                        stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,text=True)
port=int(server.stdout.readline().strip())
try:
  with sync_playwright() as p:
    exe=next((x for x in [os.environ.get('BETWEEN_BROWSER'),shutil.which('chromium'),
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'] if x and Path(x).exists()),None)
    browser=p.chromium.launch(**({'executable_path':exe} if exe else {}),
      args=['--no-sandbox','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
    base=f'http://127.0.0.1:{port}/index.html'
    context,page=context_page(browser,base)
    assert page.locator('#note').count()==0 and page.evaluate('qaMicCalls')==0
    page.locator('#play').click()
    page.wait_for_function('Number(document.querySelector("#seek").value)>1')
    route(page,'library');route(page,'room/alice-1')
    assert page.locator('#play').get_attribute('aria-label')=='暂停'
    page.locator('#play').click()
    listened=state(page)['sessions']['alice-1']['listenRanges']
    assert listened and sum(r['end']-r['start'] for r in listened)<10,listened
    seek(page,CHAPTERS[0]['duration']-.5)
    stage(page,1,confirm=False)
    assert page.locator('#confirm-read').evaluate('e=>e.open')
    assert state(page)['sessions']['alice-1']['stage']==0
    page.locator('[data-action="cancel-read"]').click()
    assert page.locator('button[data-stage="0"]').get_attribute('aria-current')=='step'
    page.locator('[data-action="next"]').click()
    assert page.locator('#confirm-read').evaluate('e=>e.open')
    page.keyboard.press('Escape')
    # Create marks only through native seeking and the actual mark action.
    anchors=[(i,r) for i,r in enumerate(TIMINGS['alice-1']['paragraphs']) if r]
    for i,r in anchors[:7]:
        seek(page,r['start']+.3);page.locator('#mark-current').click()
    assert len(state(page)['sessions']['alice-1']['marks'])==7
    page.locator('#companion').check()
    assert page.locator('.mark-row').count()==3
    page.locator('[data-action="mark-page"][data-page="1"]').click()
    assert page.locator('.mark-pager [role="status"]').inner_text()=='2 / 3'
    page.locator('[data-action="mark-page"][data-page="2"]').click()
    assert page.locator('.mark-row').count()==1
    stage(page,1)
    assert page.locator('.study-group').count()==0 and page.locator('.selected-mark').count()==0
    assert not page.locator('.full-transcript').evaluate('e=>e.open')
    page.locator('[data-action="select-mark"]').first.click()
    page.wait_for_function('document.querySelector("#play").getAttribute("aria-label")==="暂停"')
    assert page.locator('.selected-mark .paragraph-meaning[data-meaning-status="provided"]').count()>=1, (page.locator('.selected-mark').inner_text(),state(page)['sessions']['alice-1']['marks'])
    first_index=int(page.locator('.selected-mark .paragraph').first.get_attribute('data-paragraph'))
    meaning=json.loads((R/f'data/meanings/alice-1.json').read_text())['paragraphs'][first_index]
    assert page.locator('.selected-mark .paragraph-meaning p').first.inner_text()==meaning
    page.locator('#play').click()
    page.locator('.full-transcript > summary').click()
    assert page.locator('.full-transcript .paragraph').count()==len(CHAPTERS[0]['paragraphs'])
    assert page.locator('.full-transcript .paragraph-meaning[data-meaning-status="provided"]').count()==len(CHAPTERS[0]['paragraphs'])
    page.locator('.room-tools > summary').click();page.locator('#note').fill('Isolated marked-study note')
    stage(page,2)
    assert page.locator('.transcript .paragraph').count()==len(CHAPTERS[0]['paragraphs'])
    assert page.locator('#show-transcript').count()==0
    route(page,'notebook?view=notes')
    page.get_by_role('link',name='回到篇目继续编辑 ↗').click();ready(page,'room/alice-1')
    assert page.locator('button[data-stage="1"]').get_attribute('aria-current')=='step'
    page.locator('.room-tools > summary').click()
    assert page.locator('#note').input_value()=='Isolated marked-study note'
    route(page,'room/alice-1')
    stage(page,2)
    target=anchors[0][1];seek(page,target['start']+.3)
    page.wait_for_selector('.paragraph[data-paragraph="0"].is-current')
    assert page.locator('#resolve-current').is_visible()
    before=len(state(page)['sessions']['alice-1']['marks'])
    page.locator('#play').click();page.wait_for_function('Number(document.querySelector("#seek").value)>'+str(target['start']+1))
    assert len(state(page)['sessions']['alice-1']['marks'])==before
    page.locator('[data-action="resolve-current"]').click()
    assert len(state(page)['sessions']['alice-1']['marks'])==before-1
    assert page.locator('#resolve-current').is_hidden()
    page.locator('#play').click()
    stage(page,3)
    assert page.locator('#draft').count()==0 and page.locator('.recall-knowledge').count()==1
    assert page.locator('#memorization-original').is_hidden() and page.evaluate('qaMicCalls')==0
    page.locator('[data-action="reveal"]').click();assert page.locator('#memorization-original').is_visible()
    assert state(page)['sessions']['alice-1']['events'][-1]['type']=='reveal'
    page.locator('[data-action="reveal"]').click();assert page.locator('#memorization-original').is_hidden()
    record(page);first=takes(page);assert len(first)==1 and first[0]['bytes']>0 and first[0]['isFirst']
    record(page);second=takes(page);assert len(second)==2 and first[0] in second
    assert sum(r['isFirst'] for r in second)==1
    page.locator('[data-action="record-play"]').first.click()
    page.wait_for_function('qaAudios.some(a=>a.currentSrc.startsWith("blob:")&&!a.paused)')
    page.locator('.recorder-panel [data-action="play-range"]').click()
    assert page.evaluate('qaAudios.filter(a=>a.currentSrc.startsWith("blob:")).every(a=>a.paused)')
    page.locator('[data-action="record-play"]').first.click()
    page.wait_for_function('document.querySelector("#play").getAttribute("aria-label")==="播放"')
    page.locator('[data-action="record-play"]').first.click()
    # Delay a native recording play promise, while native audio itself plays.
    page.evaluate('''() => {const play=HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play=function(...args){const result=play.apply(this,args);
        return this.src.startsWith('blob:') ? result.then(()=>new Promise(resolve=>window.qaReleaseOwnPlay=resolve)) : result;};}''')
    page.locator('[data-action="record-play"]').first.click()
    page.wait_for_function('typeof qaReleaseOwnPlay === "function"')
    page.locator('#play').click()
    page.wait_for_function('document.querySelector("#play").getAttribute("aria-label")==="暂停"')
    assert page.evaluate('qaAudios.filter(a=>a.currentSrc.startsWith("blob:")).every(a=>a.paused)')
    page.evaluate('qaReleaseOwnPlay()')
    page.wait_for_function('document.querySelector("[data-action=record-play]").getAttribute("aria-pressed")==="false"')
    page.locator('#play').click()
    with page.expect_download() as download:
      page.locator('[data-action="record-download"]').first.click()
    with TemporaryDirectory() as folder:
      file=Path(folder)/download.value.suggested_filename;download.value.save_as(file)
      assert file.stat().st_size==first[0]['bytes']
    page.reload();ready(page,'room/alice-1');page.wait_for_selector('.recording-item')
    assert takes(page)==second and page.locator('.recording-item').count()==2
    # A navigation stops an actual take and retains its original chapter/paragraph.
    page.locator('[data-action="record-start"]').click();page.wait_for_selector('#record-elapsed')
    page.wait_for_function('document.querySelector("#record-elapsed").textContent!=="0:00"')
    route(page,'library');page.wait_for_function('qaStreams.every(s=>s.getTracks().every(t=>t.readyState==="ended"))')
    route(page,'room/alice-1');page.wait_for_function('document.querySelectorAll(".recording-item").length===3')
    assert takes(page)[0] in takes(page) and all(t['chapter']=='alice-1' for t in takes(page))
    REPORT['recordingCases']+=['two immutable native takes','first take retained','native blob playback and original comparison',
      'download matches recorded blob','IndexedDB survives reload','navigation stops tracks and saves pinned take']
    REPORT['recordingCases'].append('pending native recording play remains exclusive with bottom original player')
    page.locator('.recorder-panel').scroll_into_view_if_needed()
    page.screenshot(path=str(R/'qa/screenshots/learning-recording-desktop.png'))
    context.close()
    # Fault only the corresponding browser boundaries; no success is fabricated.
    for fault,init in [
      ('denied',"navigator.mediaDevices.getUserMedia=async()=>{throw new DOMException('QA denied','NotAllowedError')};"),
      ('unavailable',"window.MediaRecorder=undefined;"),
      ('quota',"const nativeAdd=IDBObjectStore.prototype.add;IDBObjectStore.prototype.add=function(...args){if(this.name==='takes')throw new DOMException('QA quota','QuotaExceededError');return nativeAdd.apply(this,args)};")]:
      context,page=context_page(browser,base,init=init);stage(page,3)
      if fault=='quota':
        record(page);assert not takes(page);assert '仅暂存本页' in page.locator('.recording-item').inner_text()
        with page.expect_download():page.locator('[data-action="record-download"]').click()
      else:
        page.locator('[data-action="record-start"]').click();page.wait_for_selector('.record-error')
        assert page.locator('.recording-item').count()==0
      assert page.locator('[data-action="record-start"]').is_enabled()
      REPORT['recordingCases'].append(fault);context.close()
    # Corrupt media records remain byte-for-byte; new audio remains downloadable.
    context,page=context_page(browser,base);stage(page,3)
    page.wait_for_function('document.querySelector("[data-action=record-start]")?.disabled===false')
    page.evaluate("""() => new Promise((resolve,reject)=>{const open=indexedDB.open('between_recitations_v1',1);open.onsuccess=()=>{const db=open.result;const tx=db.transaction('takes','readwrite');tx.objectStore('takes').add({id:'broken-legacy',chapter:'unknown',blob:new Blob(['original corrupt bytes'])});tx.oncomplete=()=>{db.close();resolve()};tx.onerror=()=>reject(tx.error)}})""")
    before=takes(page);page.reload();ready(page,'room/alice-1');page.wait_for_selector('.record-error')
    record(page);assert takes(page)==before and '仅暂存本页' in page.locator('.recording-item').inner_text()
    REPORT['recordingCases'].append('corrupt existing media preserved with downloadable new take');context.close()
    # Delay permission fulfillment only; the returned stream is still native.
    context,page=context_page(browser,base,init="""const nativeGet=navigator.mediaDevices.getUserMedia;
      navigator.mediaDevices.getUserMedia=async(...args)=>{const stream=await nativeGet(...args);await new Promise(r=>window.qaReleasePermission=r);return stream};""")
    stage(page,3);page.locator('[data-action="record-start"]').click()
    page.wait_for_function('typeof qaReleasePermission === "function"')
    route(page,'library');page.evaluate('qaReleasePermission()')
    page.wait_for_function('qaStreams.every(s=>s.getTracks().every(t=>t.readyState==="ended"))')
    route(page,'room/alice-1');assert page.locator('[data-action="record-stop"]').count()==0 and takes(page)==[]
    REPORT['recordingCases'].append('late permission cannot capture after navigation');context.close()
    # Positive completion uses a clearly seeded fixture, not a seek-generated claim.
    context,page=context_page(browser,base)
    fixture=state(page);fixture['sessions']['alice-1']['listenRanges']=[{'start':0,'end':CHAPTERS[0]['duration']}]
    page.evaluate('(value)=>localStorage.setItem("between_listening_v2",JSON.stringify(value))',fixture)
    page.reload();ready(page,'room/alice-1');stage(page,1,confirm=False)
    assert not page.locator('#confirm-read').evaluate('e=>e.open') and state(page)['sessions']['alice-1']['stage']==1
    context.close()
    for width,height in [(1440,1000),(390,844),(320,568),(667,375)]:
      context,page=context_page(browser,base,{'width':width,'height':height})
      for i,r in anchors[:7]:seek(page,r['start']+.3);page.locator('#mark-current').click()
      page.locator('#companion').check()
      geometry=page.locator('#room-content').evaluate('e=>({height:e.clientHeight,scroll:e.scrollHeight,body:document.documentElement.scrollHeight,viewport:innerHeight,width:document.documentElement.scrollWidth,viewportWidth:innerWidth})')
      assert geometry['scroll']<=geometry['height']+2,(width,height,geometry)
      assert geometry['body']<=geometry['viewport']+2 and geometry['width']<=geometry['viewportWidth']+2,geometry
      for selector in ['.story-summary','#companion','#companion-panel','#mark-current','.marks-list','.mark-pager','[data-action="next"]','#play']:
        box=page.locator(selector).bounding_box();assert box and box['y']>=0 and box['y']+box['height']<=height+2,(width,selector,box)
      page.screenshot(path=str(R/f'qa/screenshots/learning-first-listen-{width}.png'))
      REPORT['viewports'].append({'width':width,'height':height,'firstListenFitsOneScreen':True})
      context.close()
    assert not REPORT['pageErrors'],REPORT['pageErrors']
    assert not REPORT['externalRequests'],REPORT['externalRequests']
    browser.close()
finally:
  server.terminate();server.wait()
(R/'qa/reports/learning-flow-report.json').write_text(json.dumps(REPORT,ensure_ascii=False,indent=2)+'\n')
print('PASS: marked study, complete-listen warning, manual resolution and native local recitation; synthetic microphone only.')
