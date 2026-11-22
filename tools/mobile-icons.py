"""Render the existing Between seal as native launcher icons; no downloaded art."""
from pathlib import Path
import subprocess
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'mobile/artifacts/app-icon.png'
OUT.parent.mkdir(parents=True, exist_ok=True)
with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args=['--no-sandbox'])
    page = browser.new_page(viewport={'width': 1024, 'height': 1024}, device_scale_factor=1, color_scheme='light')
    page.set_content('<html><body><span class="seal" style="--s:680px">句</span></body></html>')
    page.add_style_tag(path=str(ROOT / 'src/styles/tokens.css'))
    page.add_style_tag(path=str(ROOT / 'src/styles/base.css'))
    page.add_style_tag(content='html,body{margin:0;width:1024px;height:1024px}body{display:grid;place-items:center;background:var(--xiangya)}')
    page.screenshot(path=str(OUT))
    browser.close()

def resized(destination, size):
    subprocess.run(['sips', '-z', str(size), str(size), str(OUT), '--out', str(destination)], check=True, stdout=subprocess.DEVNULL)

res = ROOT / 'mobile/android/app/src/main/res'
for density, size, foreground in [('mdpi', 48, 108), ('hdpi', 72, 162), ('xhdpi', 96, 216), ('xxhdpi', 144, 324), ('xxxhdpi', 192, 432)]:
    folder = res / f'mipmap-{density}'
    for name in ['ic_launcher', 'ic_launcher_round']:
        resized(folder / f'{name}.png', size)
    resized(folder / 'ic_launcher_foreground.png', foreground)
resized(ROOT / 'mobile/ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png', 1024)
for p in (ROOT / 'mobile/ios/App/App/Assets.xcassets/Splash.imageset').glob('*.png'):
    resized(p, 2732)
print('Native icons rendered from src/styles/base.css .seal and the existing 句 wordmark.')
