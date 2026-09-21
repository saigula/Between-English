"""A scheduled date alone must not manufacture delayed-learning evidence."""
from playwright.sync_api import sync_playwright,expect
from browser_fixture import ROOT,load
from test_browser import C,start,solve_step,snap
import json,time
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox'])
 ctx=b.new_context(viewport={'width':1440,'height':1000},reduced_motion='reduce')
 page=ctx.new_page();load(page);start(page,'c01')
 for st in next(m for m in C['missions'] if m['id']=='c01')['steps']:solve_step(page,st)
 state=snap(page);now=int(time.time()*1000)
 # Old review schedule, but the just-finished related practice remains recent.
 q=state['reviews']['clarify'];q['baselineAt']=now-5*86400000;q['lastAt']=now-5*86400000;q['dueAt']=now-2*86400000
 check=ctx.new_page();load(check,{'between.v01.progress':json.dumps(state)})
 start(check,'ct1','review')
 for st in next(m for m in C['missions'] if m['id']=='ct1')['steps']:solve_step(check,st)
 state=snap(check);assert state['sessions'][-1]['delayMs']<72*3600000
 expect(check.locator('.result-explain')).to_contain_text('还不能算延迟样本')
 summary=check.evaluate('BetweenEngine.summarize(BETWEEN_DEBUG.snapshot().sessions.at(-1),BETWEEN_CONTENT.missions.find(m=>m.id==="ct1"))')
 assert not summary['delayed'] and not summary['transfer']
 b.close()
(ROOT/'qa/recent-contact-report.json').write_text(json.dumps({'status':'pass','checks':['Recent related practice overrides old scheduled baseline when computing delay','A due calendar entry without a true 72-hour interval is not labeled delayed transfer']},indent=2))
print('Recent contact safeguards passed')
