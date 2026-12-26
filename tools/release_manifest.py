"""Capture current release hashes after successful automated verification."""
from pathlib import Path
import hashlib,json
R=Path(__file__).resolve().parents[1]
def write():
 files=[R/'index.html',R/'index.dev.html',R/'package.json',R/'package-lock.json']
 for folder in ['src','data','assets','tools','tests','docs']:
  files += [p for p in (R/folder).rglob('*') if p.is_file() and '__pycache__' not in p.parts and p.name!='.DS_Store']
 published=json.loads((R/'build/release-files.json').read_text())
 pwa_mapped={'manifest.webmanifest':'build/pwa/manifest.webmanifest','sw.js':'build/pwa/sw.js','_headers':'build/pwa/_headers'}
 files += [R/pwa_mapped.get(name,name) for name in published]
 files += [R/'dist'/name for name in published]
 report={'version':json.loads((R/'package.json').read_text())['version'],
         'files':{str(p.relative_to(R)):hashlib.sha256(p.read_bytes()).hexdigest() for p in sorted(set(files))},
         'publication':{'entry':'dist/index.html','files':published,
                        'summary':json.loads((R/'qa/reports/build-report.json').read_text())['summary']},
         'humanListeningApproved':False,'realDeviceApproved':False,'testing':'docs/TESTING.md'}
 (R/'qa/reports/release-manifest.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
if __name__=='__main__':write()
