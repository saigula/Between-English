"""Native file:// QA on an isolated browser profile; no storage substitution."""
from playwright.sync_api import sync_playwright
from browser_fixture import launch,R
import json
results=[];errors=[]
KEY='between_multipath_v03'
def reopen(pg,ctx):
 # Seed via a script-free page after the old app has closed and saved.
 raw=pg.evaluate("localStorage.getItem('between_multipath_v03')")
 pg.close();ctx.add_init_script('window.__BETWEEN_TEST__=true');pg=ctx.new_page();pg.route('**/index.html',lambda route:route.fulfill(body='<html></html>',content_type='text/html'),times=1);pg.goto((R/'index.html').as_uri())
 pg.evaluate("raw=>raw===null?localStorage.removeItem('between_multipath_v03'):localStorage.setItem('between_multipath_v03',raw)",raw)
 return pg
with sync_playwright() as p:
 b=launch(p);ctx=b.new_context(viewport={'width':1440,'height':1000},accept_downloads=True);ctx.add_init_script('window.__BETWEEN_TEST__=true');pg=ctx.new_page()
 pg.on('pageerror',lambda e:errors.append(str(e)));pg.on('console',lambda m:errors.append(m.text) if m.type=='error' else None)
 pg.goto((R/'index.html').as_uri());pg.wait_for_selector('h1')
 assert pg.evaluate('BETWEEN_APP.getState().sessions.length')==0
 pg.locator('[data-action="routes"]').click()
 pg.locator('[data-action="select-route"][data-id="travel-start"]').click();pg.reload();assert pg.evaluate('BETWEEN_APP.getState().routeId')=='travel-start'
 pg.locator('[data-action="routes"]').click();pg.screenshot(path=str(R/'qa/screenshots/routes-desktop.png'),full_page=True)
 results.append('Native file storage preserves selected route across reload')
 for width in [360,390,768,1024,1440]:
  pg.set_viewport_size({'width':width,'height':900});assert pg.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
  if width==390:pg.screenshot(path=str(R/'qa/screenshots/routes-mobile.png'),full_page=True)
 results.append('Routes fit 360, 390, 768, 1024, 1440 widths')
 pg.set_viewport_size({'width':1440,'height':1000})
 pg.evaluate('''()=>{const E=BETWEEN_ENGINE,C=BETWEEN_CONTENT,s=E.fresh();s.profile={level:1,goal:'travel',focus:'balanced',minutes:15};s.plan=E.recommend(s.profile,C);s.routeId='travel-start';const u=C.units.find(u=>u.id==='grammar-1'),run=E.newSession(u,100);run.status='completed';run.records[u.steps[0].id]={...E.newRecord(),skipped:true,done:true};s.sessions=[run];localStorage.setItem('between_multipath_v03',JSON.stringify(s));}''')
 # Close avoids beforeunload overwriting externally seeded test state.
 pg=reopen(pg,ctx);pg.set_viewport_size({'width':1440,'height':1000});pg.on('pageerror',lambda e:errors.append(str(e)));pg.on('console',lambda m:errors.append(m.text) if m.type=='error' else None);pg.goto((R/'index.html').as_uri())
 pg.screenshot(path=str(R/'qa/screenshots/today-route-desktop.png'),full_page=True)
 pg.locator('[data-action="nav"][data-page="review"]').first.click();pg.locator('[data-action="review-tab"][data-value="pending"]').click();pg.screenshot(path=str(R/'qa/screenshots/pending-desktop.png'))
 pg.locator('[data-action="repair-step"]').click();assert pg.locator('[data-action="step-back"]').is_disabled()
 correct=pg.evaluate('BETWEEN_CONTENT.units.find(u=>u.id==="grammar-1").steps[0].answers[0]');pg.locator(f'[data-action="choose"][data-value="{correct}"]').click();pg.locator('[data-action="submit"]').click();pg.locator('[data-action="step-next"]').click()
 s=pg.evaluate('BETWEEN_APP.getState()');assert len(s['sessions'])==2;assert s['sessions'][1]['status']=='revisited';assert next(iter(s['sessions'][0]['records'].values()))['skipped'];assert pg.evaluate('BETWEEN_ENGINE.pendingSteps(BETWEEN_APP.getState(),BETWEEN_CONTENT).length')==0
 pg.reload();assert pg.evaluate('BETWEEN_APP.getState().sessions[1].status')=='revisited';results.append('Single-step repair persists separately and retains the original skip')
 # Revision revisit carries the user's original draft, never an example.
 pg.evaluate("""()=>{const E=BETWEEN_ENGINE,C=BETWEEN_CONTENT,s=E.fresh(),u=C.units.find(u=>u.id==='writing-1'),run=E.newSession(u,200);run.status='completed';const draft=u.steps.find(st=>st.draft),revision=u.steps.find(st=>st.revision);run.records[draft.id]={...E.newRecord(),text:'My original request to Sam.',done:true};run.records[revision.id]={...E.newRecord(),skipped:true,done:true};s.sessions=[run];localStorage.setItem('between_multipath_v03',JSON.stringify(s));}""")
 pg=reopen(pg,ctx);pg.on('pageerror',lambda e:errors.append(str(e)));pg.on('console',lambda m:errors.append(m.text) if m.type=='error' else None);pg.goto((R/'index.html').as_uri());pg.locator('[data-action="nav"][data-page="review"]').first.click();pg.locator('[data-action="review-tab"][data-value="pending"]').click();pg.locator('[data-action="repair-step"]').click();assert 'My original request to Sam.' in pg.locator('.session-output').first.inner_text();pg.locator('[data-input="answer"]').fill('Hi Sam, could you send the report by Friday?');pg.locator('[data-action="step-next"]').click();assert pg.evaluate('BETWEEN_ENGINE.pendingSteps(BETWEEN_APP.getState(),BETWEEN_CONTENT).length')==0;results.append('Writing revision revisit retains the actual original draft')
 # Long histories, real native read and UI pagination.
 pg.evaluate('''()=>{const E=BETWEEN_ENGINE,C=BETWEEN_CONTENT,s=E.fresh();s.sessions=Array.from({length:520},(_,i)=>({...E.newSession(C.units[0],i),id:'history-'+i,status:'completed'}));localStorage.setItem('between_multipath_v03',JSON.stringify(s));}''')
 pg=reopen(pg,ctx);pg.set_viewport_size({'width':390,'height':844});pg.on('pageerror',lambda e:errors.append(str(e)));pg.on('console',lambda m:errors.append(m.text) if m.type=='error' else None);pg.goto((R/'index.html').as_uri());assert pg.evaluate('BETWEEN_APP.getState().sessions.length')==520
 pg.locator('[data-action="nav"][data-page="review"]').last.click();pg.locator('[data-action="review-tab"][data-value="history"]').click();assert pg.locator('[data-action="session-report"]').count()==8;first=pg.locator('[data-action="session-report"]').first.get_attribute('data-id');pg.locator('[data-action="next-page"]').click();assert pg.locator('[data-action="session-report"]').first.get_attribute('data-id')!=first;assert pg.evaluate('document.documentElement.scrollWidth<=innerWidth+1');pg.screenshot(path=str(R/'qa/screenshots/history-mobile.png'),full_page=True)
 results.append('520 native records preserved and older history reachable with pagination')
 pg.locator('[data-action="nav"][data-page="profile"]').last.click()
 with pg.expect_download() as d:pg.locator('[data-action="export"]').click()
 exported=R/'qa/tmp/upgrade-export.json';d.value.save_as(str(exported));assert len(json.loads(exported.read_text())['sessions'])==520
 pg.locator('#import-file').set_input_files(str(exported));assert pg.locator('[data-action="import-confirm"]').is_visible();pg.locator('[data-action="import-confirm"]').click();assert pg.evaluate('BETWEEN_APP.getState().sessions.length')==520;results.append('Native JSON download and confirmed import retain 520 records')
 # Corrupt storage must survive re-render and beforeunload.
 pg.evaluate("localStorage.setItem('between_multipath_v03','{broken')");pg=reopen(pg,ctx);pg.set_viewport_size({'width':390,'height':844});pg.on('pageerror',lambda e:errors.append(str(e)));pg.on('console',lambda m:errors.append(m.text) if m.type=='error' else None);pg.goto((R/'index.html').as_uri());assert pg.locator('[data-action="export-original"]').is_visible();pg.locator('[data-action="methods"]').first.click();pg.reload();assert pg.evaluate("localStorage.getItem('between_multipath_v03')")=='{broken';results.append('Malformed native save is protected through navigation and reload')
 # Clear only this isolated test profile's data; check an actual audio without mocks.
 pg.evaluate("localStorage.removeItem('between_multipath_v03')");pg=reopen(pg,ctx);pg.set_viewport_size({'width':390,'height':844});pg.on('pageerror',lambda e:errors.append(str(e)));pg.on('console',lambda m:errors.append(m.text) if m.type=='error' else None);pg.goto((R/'index.html').as_uri());pg.locator('[data-action="nav"][data-page="profile"]').last.click();pg.locator('[data-action="assessment-start"]').click();pg.locator('[data-action="audio-toggle"]').click();pg.wait_for_function('BETWEEN_APP.getState().assessment.conditions?.["A-1"]?.audioComplete',timeout=20000);results.append('Native file embedded audio completes and records evidence')
 assert not errors,errors
 b.close()
(R/'qa/reports/upgrade-report.json').write_text(json.dumps({'checks':results,'errors':errors,'environment':'macOS desktop Chrome headless, native file:// and native localStorage; isolated temporary profile; not phone hardware'},ensure_ascii=False,indent=2))
print('UPGRADE PASS',len(results))
