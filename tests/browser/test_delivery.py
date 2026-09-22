"""Check the shipped file without test exports and the module development server."""
from browser_fixture import launch,R
from playwright.sync_api import sync_playwright
import json,os,subprocess,socket,time,urllib.request
checks=[];errors=[];requests=[]
with sync_playwright() as p:
 b=launch(p);ctx=b.new_context(offline=True);pg=ctx.new_page();pg.on('pageerror',lambda e:errors.append(str(e)));pg.on('console',lambda m:errors.append(m.text) if m.type=='error' else None);pg.on('request',lambda r:requests.append(r.url) if r.url.startswith(('http:','https:')) else None)
 pg.goto((R/'index.html').as_uri());pg.wait_for_selector('h1');assert not pg.evaluate('!!window.BETWEEN_APP || !!window.BETWEEN_ENGINE || !!window.BETWEEN_CONTENT');pg.locator('[data-action="setup"]').first.click();pg.locator('[data-action="profile-level"][data-value="1"]').click();pg.locator('[data-action="profile-next"]').click();pg.locator('[data-action="profile-goal"][data-value="travel"]').click();pg.locator('[data-action="profile-next"]').click();pg.locator('[data-action="profile-next"]').click();pg.locator('[data-action="apply-plan"]').click();pg.reload();assert pg.evaluate("JSON.parse(localStorage.getItem('between_multipath_v03')).profile.goal")=='travel';assert not requests;checks.append('Production file works offline, preserves schema-3 native save and exposes no testing globals');ctx.close()
 # Bind a free local port; esbuild serves only the development workspace.
 sock=socket.socket();sock.bind(('127.0.0.1',0));port=sock.getsockname()[1];sock.close()
 log=open(R/'qa/tmp/dev-server.log','w');server=subprocess.Popen(['node','tools/dev.mjs'],cwd=R,env={**os.environ,'PORT':str(port)},stdout=log,stderr=log)
 try:
  url=f'http://127.0.0.1:{port}/index.dev.html'
  for _ in range(100):
   if server.poll() is not None:raise AssertionError('Development server exited; see qa/tmp/dev-server.log')
   try:
    urllib.request.urlopen(url,timeout=.5);break
   except Exception:time.sleep(.1)
  else:raise AssertionError('Development server startup timed out')
  pg=b.new_page();pg.on('pageerror',lambda e:errors.append(str(e)));pg.on('console',lambda m:errors.append(m.text) if m.type=='error' else None);pg.goto(url);pg.wait_for_selector('h1');pg.locator('[data-action="methods"]').first.click();assert pg.locator('[data-action="method"]').count()>0;checks.append('npm dev build/watch/server serves the module application with usable navigation')
 finally:
  server.terminate();server.wait(timeout=10);log.close();b.close()
assert not errors,errors
(R/'qa/reports/delivery-report.json').write_text(json.dumps({'checks':checks,'errors':errors,'externalRequests':requests,'environment':'Desktop Chrome; offline file:// and localhost development server'},ensure_ascii=False,indent=2))
print('DELIVERY PASS',len(checks))
