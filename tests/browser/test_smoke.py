from playwright.sync_api import sync_playwright
from browser_fixture import start,launch,load,R
import json
with sync_playwright() as p:
 b=launch(p)
 pg=b.new_page(viewport={'width':1440,'height':960});errors=[];pg.on('pageerror',lambda e:errors.append(str(e)));pg.on('console',lambda m:errors.append(m.text) if m.type=='error' else None)
 load(pg);print('home',pg.locator('h1').inner_text());pg.screenshot(path=str(R/'qa/screenshots/home-desktop.png'))
 pg.locator('[data-action="setup"]').first.click();pg.locator('[data-action="profile-level"][data-value="1"]').click();pg.locator('[data-action="profile-next"]').click();pg.locator('[data-action="profile-goal"][data-value="travel"]').click();pg.screenshot(path=str(R/'qa/screenshots/onboarding-desktop.png'));pg.locator('[data-action="profile-next"]').click();pg.locator('[data-action="profile-next"]').click();pg.screenshot(path=str(R/'qa/screenshots/plan-desktop.png'));pg.locator('[data-action="apply-plan"]').click();pg.screenshot(path=str(R/'qa/screenshots/today-desktop.png'));pg.locator('[data-action="nav"][data-page="methods"]').first.click();pg.screenshot(path=str(R/'qa/screenshots/methods-desktop.png'))
 pg.locator('[data-action="method"][data-id="dialogue"]').click();start(pg,'[data-action="start"][data-id="dialogue-1"]');print('practice',pg.locator('h1').inner_text());pg.screenshot(path=str(R/'qa/screenshots/dialogue-desktop.png'));pg.locator('[data-action="choose"][data-value="1"]').click();pg.locator('[data-action="submit"]').click();assert pg.locator('[data-action="submit"]').is_disabled();pg.locator('[data-action="choose"][data-value="0"]').click();pg.locator('[data-action="submit"]').click();assert pg.locator('[data-action="step-next"]').is_enabled();pg.screenshot(path=str(R/'qa/screenshots/dialogue-feedback-desktop.png'))
 pg.set_viewport_size({'width':390,'height':844});pg.screenshot(path=str(R/'qa/screenshots/dialogue-mobile.png'),full_page=True)
 pg.locator('[data-action="pause-session"]').click();pg.locator('[data-action="nav"][data-page="methods"]').last.click();pg.screenshot(path=str(R/'qa/screenshots/methods-mobile.png'),full_page=True)
 print('errors',errors);assert not errors
 b.close()
