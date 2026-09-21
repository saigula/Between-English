"""The managed Chromium blocks navigation to local files/localhost.
We render the exact bundled HTML with set_content. Only browser storage is
substituted by a test double on about:blank; no app source is changed.
Native file:// persistence and actual mobile WebViews still require device QA.
"""
import json
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
URL=ROOT/'index.html'
def load(page,store=None):
    initial=store or {}
    page.evaluate('''(initial) => {
      const map = new Map(Object.entries(initial));
      window.__TEST_STORAGE = map;
      Object.defineProperty(window, 'localStorage', { configurable: true, value: {
        getItem(k) { return map.has(String(k)) ? map.get(String(k)) : null; },
        setItem(k,v) { map.set(String(k),String(v)); },
        removeItem(k) { map.delete(String(k)); },
        clear() { map.clear(); },
        key(n) { return [...map.keys()][n] || null; },
        get length() { return map.size; }
      }});
    }''',initial)
    page.set_content(URL.read_text(),wait_until='domcontentloaded')
    page.wait_for_selector('.shell')
    page.wait_for_timeout(100)
def storage(page):
    return page.evaluate('Object.fromEntries(window.__TEST_STORAGE)')
