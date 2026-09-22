"""Managed Chromium blocks file/localhost. Test exact bundled bytes on about:blank.
Only localStorage is substituted. See docs/TESTING.md for limits.
"""
from pathlib import Path
R=Path(__file__).resolve().parents[2]
def load(page,store=None):
 page.evaluate('window.__BETWEEN_TEST__=true')
 page.evaluate('''(initial)=>{const map=new Map(Object.entries(initial));window.__TEST_STORAGE=map;Object.defineProperty(window,'localStorage',{configurable:true,value:{getItem:k=>map.get(k)||null,setItem:(k,v)=>map.set(k,String(v)),removeItem:k=>map.delete(k),clear:()=>map.clear(),key:i=>[...map.keys()][i]||null,get length(){return map.size}}});}''',store or {})
 page.set_content((R/'index.html').read_text(),wait_until='domcontentloaded')
 page.wait_for_selector('#app h1',timeout=15000)
 return page

def store(page):return page.evaluate('Object.fromEntries(window.__TEST_STORAGE)')

# Portable browser executable; set BETWEEN_BROWSER to override.
import os,shutil
def launch(p):
 candidates=[os.environ.get('BETWEEN_BROWSER'),shutil.which('chromium'),'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome']
 executable=next((x for x in candidates if x and Path(x).exists()),None)
 return p.chromium.launch(**({'executable_path':executable} if executable else {}),args=['--no-sandbox'])

def start(page,selector):
 page.locator(selector).click()
 if page.locator('[data-action="start-preview"]').is_visible():page.locator('[data-action="start-preview"]').click()
