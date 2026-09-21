from playwright.sync_api import sync_playwright,expect
from browser_fixture import ROOT,load,storage
from test_browser import start,solve_step,navigate,snap,C
import json,time
passed=[]
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox'])
 ctx=b.new_context(viewport={'width':1440,'height':1050},reduced_motion='reduce')
 page=ctx.new_page();errors=[]
 page.on('pageerror',lambda e:errors.append(str(e)));load(page)
 for m in C['missions']:
  mode='learn' if m['tier']=='main' else 'preview'
  start(page,m['id'],mode)
  for st in m['steps']: solve_step(page,st,alternate=True)
  expect(page.locator('.result-card')).to_be_visible()
  assert snap(page)['sessions'][-1]['missionId']==m['id']
  passed.append(m['id'])
  print('passed',m['id'],flush=True)
 assert len(snap(page)['sessions'])==36
 assert len([x for x in snap(page)['sessions'] if x['mode']!='preview'])==24
 navigate(page,'#records');page.screenshot(path=str(ROOT/'qa/desktop-records.png'),full_page=True)
 # Due-date tests use fabricated dates in a Storage fixture, never in the shipped UI.
 qpage=ctx.new_page();load(qpage)
 m=next(m for m in C['missions'] if m['id']=='c01');start(qpage,'c01')
 for st in m['steps']:solve_step(qpage,st)
 navigate(qpage,'#brief/ct1/review');qpage.locator('[data-start="ct1"]').click()
 expect(qpage.locator('#toast-root')).to_contain_text('尚未到复测时间')
 assert snap(qpage)['active'] is None
 state=snap(qpage);now=int(time.time()*1000)
 for row in state['sessions']:
  if row['skill']=='clarify':row['startedAt']=now-4*86400000-10000;row['endedAt']=now-4*86400000
 for mid,ex in state['exposure'].items():
  if next(m for m in C['missions'] if m['id']==mid)['skill']=='clarify':ex['lastAt']=now-4*86400000
 q=state['reviews']['clarify'];q['baselineAt']=now-4*86400000;q['lastAt']=now-4*86400000;q['dueAt']=now-86400000
 datepage=ctx.new_page();load(datepage,{'between.v01.progress':json.dumps(state)})
 start(datepage,'ct1','review')
 for st in next(m for m in C['missions'] if m['id']=='ct1')['steps']:solve_step(datepage,st)
 state=snap(datepage);last=state['sessions'][-1]
 summary=datepage.evaluate('BetweenEngine.summarize(BETWEEN_DEBUG.snapshot().sessions.at(-1),BETWEEN_CONTENT.missions.find(m=>m.id==="ct1"))')
 assert summary['transfer'] is True
 assert state['reviews']['clarify']['dueAt']-last['endedAt']==7*86400000
 # Second fresh scenario with help is not independent; next interval becomes 3 days.
 for row in state['sessions']:
  if row['skill']=='clarify':row['startedAt']=now-8*86400000-10000;row['endedAt']=now-8*86400000
 for mid,ex in state['exposure'].items():
  if next(m for m in C['missions'] if m['id']==mid)['skill']=='clarify':ex['lastAt']=now-8*86400000
 q=state['reviews']['clarify'];q['baselineAt']=now-14*86400000;q['lastAt']=now-8*86400000;q['dueAt']=now-86400000
 help_page=ctx.new_page();load(help_page,{'between.v01.progress':json.dumps(state)})
 start(help_page,'ct2','review');help_page.locator('[data-hint]').click()
 for st in next(m for m in C['missions'] if m['id']=='ct2')['steps']:solve_step(help_page,st)
 state=snap(help_page)
 summary=help_page.evaluate('BetweenEngine.summarize(BETWEEN_DEBUG.snapshot().sessions.at(-1),BETWEEN_CONTENT.missions.find(m=>m.id==="ct2"))')
 assert summary['transfer'] is False and summary['supported']==1
 assert state['reviews']['clarify']['dueAt']-state['sessions'][-1]['endedAt']==3*86400000
 # Demo hint for choice and construction never passes automatically, but can be followed.
 hintpage=ctx.new_page();load(hintpage);start(hintpage,'u01')
 for i in range(3):hintpage.locator('[data-hint]').click()
 assert snap(hintpage)['active']['steps'][0]['demonstrated']
 assert not snap(hintpage)['active']['steps'][0]['completed']
 for st in next(m for m in C['missions'] if m['id']=='u01')['steps']:solve_step(hintpage,st)
 assert snap(hintpage)['sessions'][-1]['steps'][0]['demonstrated']
 # Storage blocked fallback runs instead of white-screening.
 fallback=ctx.new_page();fallback.set_content((ROOT/'index.html').read_text(),wait_until='domcontentloaded')
 expect(fallback.locator('.storage-banner')).to_be_visible()
 assert fallback.locator('h1').inner_text().startswith('不是选出答案')
 assert not errors
 b.close()
report={'status':'pass','completed_ui_paths':passed,'path_count':len(passed),'additional_checks':['Early review blocked','Fresh due review counted under exact conditions','Unaided review schedules 7 days','Assisted review schedules 3 days and is not independent','Demo hints do not auto-complete','Blocked storage degrades gracefully'],'errors':errors,'caveat':'Artificial dates and Storage fixture used only in tests; this is not a longitudinal learning study.'}
(ROOT/'qa/all-paths-report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2))
print('ALL PATHS + REVIEW GATES PASSED')
