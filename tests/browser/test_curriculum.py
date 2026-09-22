"""Native file browser regressions for curriculum, evidence, drafts and accessibility."""
from playwright.sync_api import sync_playwright
from browser_fixture import launch,R,start
import json
checks=[];errors=[]
with sync_playwright() as p:
 b=launch(p)
 def fresh(seed=None):
  ctx=b.new_context(viewport={'width':1280,'height':900})
  if seed:ctx.add_init_script("if(!sessionStorage.getItem('qa-seeded')){localStorage.setItem('between_multipath_v03',"+json.dumps(json.dumps(seed))+");sessionStorage.setItem('qa-seeded','1');}")
  ctx.add_init_script('window.__BETWEEN_TEST__=true');pg=ctx.new_page();pg.on('pageerror',lambda e:errors.append(str(e)));pg.on('console',lambda m:errors.append(m.text) if m.type=='error' else None);pg.goto((R/'index.html').as_uri());return ctx,pg
 def library(pg,id):
  title=pg.evaluate('(id)=>BETWEEN_CONTENT.units.find(u=>u.id===id).title',id)
  pg.locator('[data-action="nav"][data-page="library"]').first.click();pg.locator('[data-input="search"]').fill(title)
 ctx,pg=fresh();pg.locator('[data-action="routes"]').click();assert pg.locator('.route-number').count()==20
 library(pg,'travel-transfer-1');pg.locator('[data-action="start"]').click();assert pg.locator('[role="dialog"]').is_visible();assert pg.evaluate('!!document.querySelector("[inert]")')
 pg.keyboard.press('Escape');assert pg.evaluate('document.activeElement.dataset.action')=='start'
 pg.locator('[data-action="start"]').click();pg.locator('[data-action="start-preview"]').click();s=pg.evaluate('BETWEEN_APP.getState()');assert not s['active']['transfer']['eligible'];assert s['exposures']['travel-transfer-1']['opens']==1
 pg.reload();assert not pg.evaluate('BETWEEN_ENGINE.readiness(BETWEEN_CONTENT.units.find(u=>u.id==="travel-transfer-1"),BETWEEN_APP.getState(),BETWEEN_CONTENT,Date.now()+10*86400000).eligible')
 checks.append('Early transfer remains exposed after reload; modal is inert and Escape restores focus')
 seed=pg.evaluate('''()=>{const E=BETWEEN_ENGINE,C=BETWEEN_CONTENT,s=E.fresh(),u=C.units.find(u=>u.id==='travel-transfer-1');for(const id of u.transfer.requires){const r=E.newSession(C.units.find(u=>u.id===id),Date.now()-4*86400000);r.status='completed';r.completedAt=r.updatedAt;s.sessions.push(r);}return s;}''');ctx.close()
 ctx,pg=fresh(seed);library(pg,'travel-transfer-1');pg.locator('[data-action="start"]').click();assert pg.evaluate('BETWEEN_APP.getState().active.transfer.eligible');assert pg.locator('[role="dialog"]').count()==0;checks.append('Completed prerequisites plus elapsed time admit a genuinely unexposed transfer');ctx.close()
 ctx,pg=fresh();pg.locator('[data-action="nav"][data-page="profile"]').first.click();pg.locator('[data-action="assessment-start"]').click();pg.locator('[data-action="assess-choose"][data-value="1"]').click();pg.reload();pg.locator('[data-action="nav"][data-page="profile"]').first.click();pg.locator('[data-action="assessment-start"]').click();assert pg.evaluate('BETWEEN_APP.getState().assessment.draft.value')==1;assert pg.locator('[data-action="assess-choose"][data-value="1"]').get_attribute('aria-pressed')=='true';checks.append('Unsubmitted assessment choice restores after native reload')
 pg.locator('[data-action="audio-toggle"]').click();pg.wait_for_function('!document.querySelector("audio").paused');pg.evaluate('window.dispatchEvent(new Event("pagehide"))');assert pg.evaluate('document.querySelector("audio").paused');pg.reload();assert pg.evaluate('document.querySelector("audio").paused');checks.append('Pagehide pauses real audio; reload never autoplays');ctx.close()
 ctx,pg=fresh();library(pg,'writing-1');start(pg,'[data-action="start"]');pg.locator('[data-input="answer"]').fill('My immutable first draft.');pg.locator('[data-action="step-next"]').click();pg.locator('[data-action="step-back"]').click();pg.locator('[data-input="answer"]').fill('My revised text.');pg.locator('[data-action="step-next"]').click();s=pg.evaluate('BETWEEN_APP.getState()');r=next(v for v in s['active']['records'].values() if v['firstText']);assert r['firstText']=='My immutable first draft.';assert len(r['textHistory'])==2
 pg.locator('[data-action="pause-session"]').click();library(pg,'grammar-1');pg.locator('[data-action="start"]').click();pg.locator('[data-action="switch-confirm"]').click();old=pg.evaluate('BETWEEN_APP.getState().sessions[0].id');pg.locator('[data-action="pause-session"]').click();pg.locator('[data-action="nav"][data-page="review"]').first.click();pg.locator('[data-action="review-tab"][data-value="history"]').click();pg.locator(f'[data-action="session-report"][data-id="{old}"]').click();pg.locator('[data-action="resume-saved"]').click();pg.locator('[data-action="resume-saved-confirm"]').click();s=pg.evaluate('BETWEEN_APP.getState()');assert s['active']['unitId']=='writing-1' and s['active']['sourceSessionId']==old;assert s['sessions'][0]['status']=='paused';checks.append('First draft stays immutable; archived paused practice resumes without erasing the source')
 for width,height in [(320,568),(360,640),(667,375),(844,390)]:
  pg.set_viewport_size({'width':width,'height':height});assert pg.evaluate('document.documentElement.scrollWidth<=innerWidth+1');pg.locator('.practice-footer .primary').scroll_into_view_if_needed();box=pg.locator('.practice-footer .primary').bounding_box();assert box['y']>=0 and box['y']+box['height']<=height+1
 pg.set_viewport_size({'width':390,'height':844});pg.emulate_media(reduced_motion='reduce');before=pg.locator('.prompt').evaluate('(el)=>parseFloat(getComputedStyle(el).fontSize)');pg.add_style_tag(content='html{font-size:200% !important}');assert pg.locator('.prompt').evaluate('(el)=>parseFloat(getComputedStyle(el).fontSize)')>=before*1.9;assert pg.evaluate('document.documentElement.scrollWidth<=innerWidth+1');pg.locator('.practice-footer .primary').scroll_into_view_if_needed();pg.screenshot(path=str(R/'qa/screenshots/practice-large-text.png'),full_page=True);checks.append('Practice action reachable at 320px and landscape; 200% root font and reduced motion cause no horizontal overflow')
 ctx.close();b.close()
assert not errors,errors
(R/'qa/reports/curriculum-report.json').write_text(json.dumps({'checks':checks,'errors':errors,'environment':'Native file:// desktop Chrome; simulated elapsed timestamps and viewport sizes, not real multi-day learners or phone hardware'},ensure_ascii=False,indent=2))
print('CURRICULUM PASS',len(checks))
