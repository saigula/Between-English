from playwright.sync_api import sync_playwright
from browser_fixture import start,launch,load,R,store
import json
C=json.loads((R/'data/content.json').read_text());report=[]
with sync_playwright() as p:
 b=launch(p);pg=b.new_page(viewport={'width':1440,'height':960});errors=[];pg.on('pageerror',lambda e:errors.append(str(e)));pg.on('console',lambda m:errors.append(m.text) if m.type=='error' else None);load(pg)
 for u in C['units']:
  pg.locator('[data-action="nav"][data-page="library"]').first.click();pg.locator('[data-input="search"]').fill(u['title']);start(pg,f'[data-action="start"][data-id="{u["id"]}"]')
  for i,st in enumerate(u['steps']):
   assert pg.locator('h1').inner_text()==st['title'],(u['id'],i,pg.locator('h1').inner_text())
   t=st['type']
   if t in ['choice','dialogue','evidence']:
    pg.locator(f'[data-action="choose"][data-value="{st["answers"][0]}"]').click();pg.locator('[data-action="submit"]').click()
   elif t=='recall':
    pg.locator('[data-input="answer"]').fill(st['targets'][0]);pg.locator('[data-action="submit"]').click()
   elif t=='order':
    for ix in st['order']:pg.locator(f'[data-action="order-add"][data-value="{ix}"]').click()
    pg.locator('[data-action="submit"]').click()
   elif t=='output':
    pg.locator('[data-input="answer"]').fill('This is my own test response. I will check the details before I continue.')
    if st.get('checklist'):pg.locator('[data-check="0"]').check()
   elif t=='analysis':
    if len(st['segments'])>1:pg.locator('[data-action="segment-next"]').click()
   elif t=='shadow':pg.locator('[data-action="practiced"]').click()
   if u['id'] in ['writing-1','reading-1','intensive-1','sound-1','grammar-1'] and i==len(u['steps'])-2:pg.screenshot(path=str(R/f'qa/screenshots/{u["id"]}-desktop.png'))
   pg.locator('[data-action="step-next"]').click()
  assert pg.locator('h1').inner_text()=='这一小步，已经留下。'
  if u['id']=='travel-writing-1':pg.screenshot(path=str(R/'qa/screenshots/result-actions-desktop.png'),full_page=True)
  state=pg.evaluate('window.BETWEEN_APP.getState()');assert state['sessions'][-1]['unitId']==u['id'];assert state['sessions'][-1]['status']=='completed'
  report.append({'unit':u['id'],'method':u['method'],'steps':len(u['steps']),'passed':True});print(u['id'],'OK',flush=True)
 assert not errors,errors
 data=store(pg);(R/'qa/tmp/test-state.json').write_text(json.dumps(data,ensure_ascii=False));pg.close();pg=b.new_page();load(pg,data);assert len(pg.evaluate('window.BETWEEN_APP.getState().sessions'))==len(C['units'])
 b.close()
(R/'qa/reports/all-units-report.json').write_text(json.dumps({'units':len(report),'steps':sum(x['steps'] for x in report),'errors':errors,'results':report,'note':'Flow tests, not learning-efficacy evidence.'},ensure_ascii=False,indent=2));print('ALL UNITS PASS')
