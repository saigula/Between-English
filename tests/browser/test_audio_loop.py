from playwright.sync_api import sync_playwright
from browser_fixture import start,launch,load,R
import json
with sync_playwright() as p:
 b=launch(p);pg=b.new_page(viewport={'width':1200,'height':900});load(pg)
 pg.locator('[data-action="methods"]').first.click();pg.locator('[data-action="method"][data-id="intensive"]').click();start(pg,'[data-action="start"][data-id="intensive-1"]')
 pg.locator('.audio-player summary').click();pg.locator('[data-change="audio-loop"]').select_option('3');pg.locator('#audio-a').fill('0.2');pg.locator('#audio-b').fill('1.2');pg.locator('[data-action="audio-ab"]').click();pg.locator('[data-action="audio-toggle"]').click()
 pg.wait_for_function('document.querySelector("[data-audio-cycles]").textContent.includes("3 次")',timeout=15000);assert pg.locator('#between-audio').evaluate('(el)=>el.paused')
 state=pg.evaluate('BETWEEN_APP.getState()');r=next(iter(state['active']['records'].values()));assert r['audioComplete']==0
 pg.locator('[data-action="audio-full"]').click();assert float(pg.locator('#audio-a').input_value())==0
 b.close()
(R/'qa/reports/audio-loop-report.json').write_text(json.dumps({'passed':True,'checks':['3 real A/B loops stop at limit','Partial loops do not count as complete listening','Full-range reset works']}));print('A/B LOOP PASS')
