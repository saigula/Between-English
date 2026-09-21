from playwright.sync_api import sync_playwright,expect
from browser_fixture import ROOT,load,storage
from pathlib import Path
import json,time
C=json.loads((ROOT/'data/content.json').read_text())
reports=[]
def ok(name,condition=True):
 assert condition,name
 reports.append(name)
def snap(page): return page.evaluate('BETWEEN_DEBUG.snapshot()')
def navigate(page,route):
 page.evaluate('(h)=>{location.hash=h}',route)
 page.wait_for_timeout(25)
def start(page,mid,mode='learn'):
 navigate(page,f'#brief/{mid}/{mode}')
 page.locator(f'[data-start="{mid}"]').click()
 page.wait_for_selector('.task-panel, .modal')
def solve_step(page,step,alternate=False):
 if step.get('listen'):
  page.locator('[data-transcript]').click()
 if step['type']=='choice':
  choices=[o['id'] for o in step['options'] if o['ok']]
  page.locator(f'[data-answer="{choices[-1] if alternate else choices[0]}"]').click()
 elif step['type']=='pick': page.locator(f'[data-answer="{step["target"]}"]').click()
 elif step['type']=='order':
  for id in step['correct']:
   index=next(i for i,x in enumerate(step['items']) if x['id']==id)
   page.locator(f'[data-token-index="{index}"]').click()
  page.locator('[data-submit]').click()
 else:
  for token in step['answers'][-1 if alternate else 0]:
   page.locator(f'[data-token-index="{step["tokens"].index(token)}"]').click()
  page.locator('[data-submit]').click()
 expect(page.locator('[data-next]')).to_be_visible()
 page.locator('[data-next]').click()

def run():
 with sync_playwright() as p:
  b=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox'])
  ctx=b.new_context(viewport={'width':1440,'height':1050},reduced_motion='reduce')
  page=ctx.new_page();errors=[];requests=[]
  page.on('pageerror',lambda e:errors.append(str(e)))
  page.on('request',lambda r:requests.append(r.url))
  load(page)
  ok('Content validator reports no errors',not page.evaluate('BETWEEN_DEBUG.validate()'))
  # Wrong attempt -> specific consequence -> alternative repair -> physical target -> bounded expression.
  start(page,'c01')
  page.locator('[data-answer="guess"]').click()
  ok('Wrong response does not advance stage',snap(page)['active']['stage']==0 and not snap(page)['active']['steps'][0]['completed'])
  expect(page.locator('.diagnosis')).to_contain_text('信息尚未补齐')
  page.locator('[data-answer="ask2"]').click();page.locator('[data-next]').click()
  page.locator('[data-answer="b"]').click();page.locator('[data-hint]').click()
  page.screenshot(path=str(ROOT/'qa/desktop-repair.png'),full_page=True)
  page.locator('[data-answer="a"]').click();page.locator('[data-next]').click()
  # Save partial sentence and restore from serialization in a fresh browser document.
  m=next(m for m in C['missions'] if m['id']=='c01');tokens=m['steps'][2]['tokens'];ans=m['steps'][2]['answers'][1]
  page.locator(f'[data-token-index="{tokens.index(ans[0])}"]').click()
  page.locator('[data-pause]').click()
  saved=storage(page);old=page
  page=ctx.new_page();page.on('pageerror',lambda e:errors.append(str(e)));page.on('request',lambda r:requests.append(r.url));load(page,saved)
  expect(page.locator('.resume-banner')).to_be_visible()
  page.locator('.resume-banner [data-nav="play"]').click()
  ok('Serialized paused task restores stage and selected token',snap(page)['active']['stage']==2 and snap(page)['active']['selected']==[ans[0]])
  page.locator(f'[data-token-index="{tokens.index(ans[1])}"]').click();page.locator('[data-submit]').click();page.locator('[data-next]').click()
  rec=snap(page)['sessions'][-1]
  ok('Original wrong attempt retained after success',len(rec['steps'][0]['attempts'])==2 and rec['steps'][0]['attempts'][0]['correct']==False)
  ok('Hint usage remains in completion record',rec['steps'][1]['hintLevel']==1)
  ok('Initial review scheduled at least 72 hours later',snap(page)['reviews']['clarify']['dueAt']-rec['endedAt']==3*86400000)
  page.screenshot(path=str(ROOT/'qa/desktop-result.png'),full_page=True)
  # Preview excludes formal evidence but marks exposure.
  start(page,'ct1','preview')
  for st in next(m for m in C['missions'] if m['id']=='ct1')['steps']: solve_step(page,st,True)
  state=snap(page)
  ok('Preview explicitly tagged and not a formal session',state['sessions'][-1]['mode']=='preview')
  ok('Preview exposure is retained',state['exposure']['ct1']['count']==1)
  navigate(page,'#records')
  expect(page.locator('.record-stats')).to_contain_text('1 / 24')
  # Repeated main question is never mislabeled as new.
  start(page,'c01')
  ok('Repeated main question marked seen',snap(page)['active']['seenBefore'])
  page.locator('[data-pause]').click()
  # Safely discard only active task with a confirm gate.
  start(page,'s01')
  expect(page.locator('.modal')).to_be_visible()
  page.locator('[data-modal-confirm]').click()
  for st in next(m for m in C['missions'] if m['id']=='s01')['steps']:solve_step(page,st)
  ok('Ordered workflow completes without modifying gameplay state unexpectedly',snap(page)['sessions'][-1]['missionId']=='s01')
  # Download progress, write feedback, then reset just the app namespace.
  navigate(page,'#settings')
  page.locator('[data-rating="4"]').click();page.locator('#feedback-note').fill('测试：需要更多实际操作，样音以后替换。')
  page.locator('[data-save-feedback]').click()
  ok('Feedback saved only locally',snap(page)['feedback'][-1]['rating']==4)
  with page.expect_download() as dl:
   page.locator('[data-export]').click()
  download=dl.value;download.save_as(str(ROOT/'qa/sample-test-export.json'))
  ok('Export JSON contains full attempt evidence',len(json.loads((ROOT/'qa/sample-test-export.json').read_text())['sessions'])==3)
  # Imported records are validated before a destructive confirmation.
  exported=(ROOT/'qa/sample-test-export.json').read_bytes()
  page.locator('#import-file').set_input_files({'name':'progress.json','mimeType':'application/json','buffer':exported})
  expect(page.locator('.modal')).to_be_visible();page.locator('[data-modal-confirm]').click()
  ok('Validated import restores records',len(snap(page)['sessions'])==3)
  navigate(page,'#settings')
  page.locator('#import-file').set_input_files({'name':'bad.json','mimeType':'application/json','buffer':b'{"schema":9}'})
  expect(page.locator('#toast-root')).to_contain_text('导入失败')
  ok('Invalid import leaves data unchanged',len(snap(page)['sessions'])==3)
  page.evaluate("localStorage.setItem('other-app','keep')")
  page.locator('[data-reset]').click();page.locator('[data-modal-cancel]').click()
  ok('Canceled reset retains data',len(snap(page)['sessions'])==3)
  page.locator('[data-reset]').click();page.locator('[data-modal-confirm]').click()
  ok('Confirmed reset clears only app state',len(snap(page)['sessions'])==0 and page.evaluate("localStorage.getItem('other-app')")=='keep')
  # Real pre-rendered audio decode/playback and completion gate.
  start(page,'d01')
  ok('Listening answers disabled before audio or transcript',page.locator('[data-answer]:disabled').count()==4)
  page.locator('[data-audio=""]').click()
  page.wait_for_function('BETWEEN_DEBUG.snapshot().active.steps[0].audioCount === 1',timeout=8000)
  ok('Audio started but answers still wait for completion',page.locator('[data-answer]:disabled').count()==4)
  page.wait_for_function('BETWEEN_DEBUG.snapshot().active.steps[0].audioFinishedCount === 1',timeout=20000)
  ok('Offline audio plays to completion',page.locator('[data-answer]:not([disabled])').count()==4)
  page.screenshot(path=str(ROOT/'qa/desktop-listen.png'),full_page=True)
  page.locator('[data-answer="correct"]').click();page.locator('[data-next]').click()
  for st in next(m for m in C['missions'] if m['id']=='d01')['steps'][1:]:solve_step(page,st)
  ok('Pure listening sample records one completed playback, no transcript',snap(page)['sessions'][-1]['steps'][0]['audioFinishedCount']==1 and not snap(page)['sessions'][-1]['steps'][0]['transcript'])
  ok('No external network requests',all(u.startswith(('data:','blob:','about:')) for u in requests))
  ok('No uncaught JavaScript errors',not errors)
  # All six nav destinations and viewport overflow checks with no mobile device claim.
  for width,height in [(1440,1050),(768,1024),(390,844),(320,740)]:
   mp=ctx.new_page();mp.set_viewport_size({'width':width,'height':height});load(mp)
   for route in ['#home','#map','#review','#records','#settings']:
    navigate(mp,route)
    ok(f'No horizontal overflow {width}px {route}',not mp.evaluate('document.documentElement.scrollWidth > innerWidth'))
   start(mp,'c01')
   ok(f'Task fits horizontal viewport {width}px',not mp.evaluate('document.documentElement.scrollWidth > innerWidth'))
   if width==390:
    mp.screenshot(path=str(ROOT/'qa/mobile-task.png'),full_page=True)
    mp.locator('[data-answer="ask"]').click();mp.locator('[data-next]').click()
    mp.screenshot(path=str(ROOT/'qa/mobile-pick.png'),full_page=True)
    mp.locator('[data-answer="a"]').click();mp.locator('[data-next]').click()
    solve_step(mp,m['steps'][2],True)
    mp.screenshot(path=str(ROOT/'qa/mobile-result.png'),full_page=True)
   mp.close()
  b.close()
if __name__ == '__main__':
 run()
 output={'status':'pass','checks':len(reports),'passed':reports,'browser':'Chromium via Playwright; local HTML injected on about:blank','storage_note':'Persistence serialization tested using a Storage test double. Native file:// and mobile WebView persistence remain untested.'}
 (ROOT/'qa/browser-report.json').write_text(json.dumps(output,ensure_ascii=False,indent=2))
 print(json.dumps(output,ensure_ascii=False,indent=2))
