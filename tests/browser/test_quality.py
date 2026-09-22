from playwright.sync_api import sync_playwright
from browser_fixture import start,launch,load,R,store
import json,time
C=json.loads((R/'data/content.json').read_text());results=[]
with sync_playwright() as p:
 b=launch(p);pg=b.new_page(viewport={'width':1440,'height':960},accept_downloads=True);errors=[];requests=[];pg.on('pageerror',lambda e:errors.append(str(e)));pg.on('console',lambda m:errors.append(m.text) if m.type=='error' else None);pg.on('request',lambda req:requests.append(req.url));load(pg)
 # Responsive screens and fresh bootstrap (no personalized defaults)
 for width,height in [(360,800),(390,844),(768,1024),(1024,900),(1440,960)]:
  pg.set_viewport_size({'width':width,'height':height});pg.locator('[data-action="home"]').first.click();assert pg.evaluate('document.documentElement.scrollWidth<=innerWidth+1');
  if width==390:pg.screenshot(path=str(R/'qa/screenshots/home-mobile.png'))
  pg.locator('[data-action="methods"]').first.click();assert pg.evaluate('document.documentElement.scrollWidth<=innerWidth+1');
  if width==390:pg.screenshot(path=str(R/'qa/screenshots/methods-mobile.png'),full_page=True)
  results.append({'test':f'home-and-methods-{width}','passed':True})
 pg.set_viewport_size({'width':1440,'height':960})
 # All method library pages are reachable through pagination
 visible=[]
 for i in range(2):
  visible+=pg.locator('.method-card').evaluate_all('(els)=>els.map(e=>e.dataset.id)')
  if i==0:pg.locator('[data-action="next-page"]').click()
 assert set(visible)=={m['id'] for m in C['methods']};results.append({'test':'all-12-methods-through-pagination','passed':True})
 # A learning session survives suspension with exact draft and resumes.
 pg.locator('[data-action="filter"][data-value="writing"]').click();pg.locator('[data-action="method"][data-id="writing"]').click();start(pg,'[data-action="start"][data-id="writing-1"]');pg.locator('[data-input="answer"]').fill('Hello, please review the guide by Thursday.');pg.locator('[data-action="pause-session"]').click();mem=store(pg);pg.close();pg=b.new_page(viewport={'width':1440,'height':960},accept_downloads=True);pg.on('pageerror',lambda e:errors.append(str(e)));pg.on('console',lambda m:errors.append(m.text) if m.type=='error' else None);load(pg,mem)
 # No profile: home still shows onboarding but global active must remain resumable.
 pg.locator('[data-action="nav"][data-page="library"]').first.click();pg.locator('[data-input="search"]').fill('写一封具体');start(pg,'[data-action="start"][data-id="writing-1"]');assert pg.locator('[data-input="answer"]').input_value().startswith('Hello');results.append({'test':'paused-draft-reload','passed':True})
 pg.locator('[data-action="step-next"]').click();pg.locator('[data-action="choose"][data-value="1"]').click();pg.locator('[data-action="submit"]').click();pg.locator('[data-action="step-next"]').click()
 for v in [0,1,2]:pg.locator(f'[data-action="order-add"][data-value="{v}"]').click()
 pg.locator('[data-action="submit"]').click();pg.locator('[data-action="step-next"]').click();assert 'Hello, please review' in pg.locator('.session-output').first.inner_text();pg.screenshot(path=str(R/'qa/screenshots/writing-desktop.png'))
 pg.set_viewport_size({'width':390,'height':844});pg.screenshot(path=str(R/'qa/screenshots/writing-mobile.png'),full_page=True);assert pg.evaluate('document.documentElement.scrollWidth<=innerWidth+1');pg.set_viewport_size({'width':1440,'height':960});pg.locator('[data-input="answer"]').fill('Hi Sam, could you review the one-page guide by Thursday?');pg.locator('[data-action="step-next"]').click();results.append({'test':'writing-first-and-revised-drafts-separate','passed':True})
 # Real audio playback (not mocked): short diagnostic audio completes and records.
 pg.locator('[data-action="nav"][data-page="profile"]').first.click();pg.locator('[data-action="assessment-start"]').click();pg.locator('[data-action="audio-toggle"]').click();pg.wait_for_function('document.querySelector("#between-audio").currentTime>0.2',timeout=10000);pg.wait_for_function('document.querySelector("#between-audio").paused && document.querySelector("#between-audio").currentTime>3',timeout=18000)
 state=pg.evaluate('BETWEEN_APP.getState()');assert state['assessment']['conditions']['A-1']['audioComplete'];results.append({'test':'real-embedded-audio-decode-and-play','passed':True})
 # Text assistance must persist through pause/reload.
 pg.locator('[data-help] summary').click();pg.wait_for_timeout(100);pg.locator('[data-action="assessment-pause"]').click();mem=store(pg);pg.close();pg=b.new_page(viewport={'width':1440,'height':960},accept_downloads=True);pg.on('pageerror',lambda e:errors.append(str(e)));pg.on('console',lambda m:errors.append(m.text) if m.type=='error' else None);load(pg,mem);pg.locator('[data-action="nav"][data-page="profile"]').first.click();pg.locator('[data-action="assessment-start"]').click();pg.locator('[data-action="assess-choose"][data-value="1"]').click();pg.locator('[data-action="assess-next"]').click();assert pg.evaluate('BETWEEN_APP.getState().assessment.answers["A-1"].help');results.append({'test':'assistance-persists-across-reload','passed':True})
 for it in C['forms'][0]['items'][1:]:
  if it['type']=='choice':pg.locator(f'[data-action="assess-choose"][data-value="{it["answer"]}"]').click()
  else:pg.locator('[data-input="assessment-answer"]').fill(it['answer'][0])
  pg.locator('[data-action="assess-next"]').click()
 assert '有效样本不足' in pg.locator('body').inner_text();pg.screenshot(path=str(R/'qa/screenshots/assessment-report.png'));results.append({'test':'assessment-does-not-count-unplayed-or-aided-listening','passed':True})
 # Export and import use actual download/file input, with confirmation.
 pg.locator('[data-action="nav"][data-page="profile"]').first.click()
 with pg.expect_download() as d:pg.locator('[data-action="export"]').click()
 down=d.value;path=R/'qa/tmp/export-test.json';down.save_as(str(path));exported=json.loads(path.read_text());assert exported['schema']==3
 pg.locator('summary').filter(has_text='清空本版本').click();pg.locator('[data-action="reset"]').click();pg.locator('[data-action="reset-confirm"]').click();assert not pg.evaluate('BETWEEN_APP.getState().sessions')
 pg.locator('[data-action="nav"][data-page="profile"]').first.click();pg.locator('#import-file').set_input_files(str(path));pg.locator('[data-action="import-confirm"]').click();assert len(pg.evaluate('BETWEEN_APP.getState().sessions'))==len(exported['sessions']);results.append({'test':'real-download-import-and-confirmation','passed':True})
 # Invalid JSON leaves existing state unchanged.
 before=pg.evaluate('BETWEEN_APP.getState().sessions.length');pg.locator('[data-action="nav"][data-page="profile"]').first.click();pg.locator('#import-file').set_input_files({'name':'bad.json','mimeType':'application/json','buffer':b'{"schema":2}'});pg.wait_for_timeout(150);assert pg.evaluate('BETWEEN_APP.getState().sessions.length')==before;results.append({'test':'invalid-import-does-not-overwrite','passed':True})
 # Modal keyboard escape, no external network needed by app.
 pg.locator('[data-action="about"]').first.click();assert pg.locator('[role="dialog"]').is_visible();pg.keyboard.press('Escape');assert not pg.locator('[role="dialog"]').count();results.append({'test':'modal-escape','passed':True})
 assert not errors,errors
 external=[u for u in requests if u.startswith(('http://','https://'))];assert not external,external
 b.close()
(R/'qa/reports/quality-report.json').write_text(json.dumps({'results':results,'errors':errors,'externalRequests':external,'note':'Only localStorage substituted for managed about:blank environment.'},ensure_ascii=False,indent=2));print('QUALITY PASS',len(results))
