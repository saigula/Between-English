"""Export the v6 mascot art pack (../吉祥物/新角色設計-v6, a sibling project outside this repo) to web-sized WebP under assets/art/mascot.

Source PNGs stay untouched. Every output keeps the 2:3 canvas (ground line at 1444/1536) so poses,
frames and shadows stack without offsets. Run: python3 tools/mascot_assets.py
"""
from pathlib import Path
import json, hashlib, os
from PIL import Image

R = Path(__file__).resolve().parents[1]
# 吉祥物源文件已移到与 between 同级的独立目录；可用 MASCOT_SRC 覆盖。
SRC = Path(os.environ.get('MASCOT_SRC', R.parent / '吉祥物' / '新角色設計-v6'))
POSES = SRC / '接入前美術資產-v6/PNG'
ANIM = SRC / '點擊幀動畫-v6'
OUT = R / 'assets/art/mascot'
W, H = 512, 768
QUALITY = {'art': 82, 'shadow': 60}

def save(img, path, kind):
    path.parent.mkdir(parents=True, exist_ok=True)
    img.save(path, 'WEBP', quality=QUALITY[kind], method=6, alpha_quality=90)
    return {'path': str(path.relative_to(R)), 'bytes': path.stat().st_size,
            'sha256': hashlib.sha256(path.read_bytes()).hexdigest()[:16]}

def scaled(path):
    img = Image.open(path).convert('RGBA')
    assert img.size == (1024, 1536), f'{path.name} is {img.size}, expected 1024x1536'
    return img.resize((W, H), Image.LANCZOS)

manifest = {'canvas': [W, H], 'groundY': 722, 'poses': {}, 'layers': {}, 'sequences': {}}

for png in sorted(POSES.glob('*.png')):
    kind = 'shadow' if png.stem.endswith('_shadow') else 'art'
    entry = save(scaled(png), OUT / 'poses' / f'{png.stem}.webp', kind)
    manifest['poses'][png.stem] = entry

for png in sorted((ANIM / '分層').glob('*.png')):
    manifest['layers'][png.stem] = save(scaled(png), OUT / 'layers' / f'{png.stem}.webp', 'art')

index = json.loads((ANIM / '動畫索引.json').read_text())
for seq in index['sequences']:
    frames = seq['frames']
    sheet = Image.new('RGBA', (W * len(frames), H))
    shadow = Image.new('RGBA', (W * len(frames), H))
    for i, frame in enumerate(frames):
        sheet.paste(scaled(ANIM / frame['file']), (i * W, 0))
        if frame.get('shadow') and (ANIM / frame['shadow']).exists():
            shadow.paste(scaled(ANIM / frame['shadow']), (i * W, 0))
    manifest['sequences'][seq['id']] = {
        'role': seq['role'], 'mode': seq['mode'], 'loops': seq.get('loops', 1),
        'trigger': seq.get('trigger', 'click'), 'restFrame': seq.get('rest_frame', 0),
        'durations': [f['duration_ms'] for f in frames],
        'sprite': save(sheet, OUT / 'anim' / f"{seq['id']}.webp", 'art'),
        'shadow': save(shadow, OUT / 'anim' / f"{seq['id']}_shadow.webp", 'shadow'),
    }

(OUT / 'manifest.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=1) + '\n')
total = sum(e['bytes'] for e in manifest['poses'].values()) + sum(e['bytes'] for e in manifest['layers'].values()) \
    + sum(s['sprite']['bytes'] + s['shadow']['bytes'] for s in manifest['sequences'].values())
print(len(manifest['poses']), 'poses', len(manifest['layers']), 'layers', len(manifest['sequences']), 'sequences',
      round(total / 1e6, 1), 'MB')
