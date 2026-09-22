"""Record exact build/source hashes after successful QA. Does not assert human approval."""
from pathlib import Path
import hashlib,json
R=Path(__file__).resolve().parents[1]
def write():
 files=[R/'index.html',R/'index.dev.html',R/'data/content.json',R/'package.json',R/'package-lock.json',R/'src/app/document.html',*sorted((R/'tools').glob('*.mjs')),*sorted((R/'tools').glob('*.py')),*sorted((R/'data').glob('audio-*.json')),*sorted((R/'assets/audio').glob('*.mp3')),*sorted((R/'src').rglob('*.js')),*sorted((R/'src').rglob('*.css'))]
 report={'contentRevision':json.loads((R/'data/content.json').read_text())['revision'],'files':{str(p.relative_to(R)):hashlib.sha256(p.read_bytes()).hexdigest() for p in files},'humanTeacherApproved':False,'humanListeningApproved':False,'realDeviceApproved':False,'realMultiDayStudyCompleted':False,'testing':'docs/TESTING.md'}
 (R/'qa/reports/release-manifest.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
if __name__=='__main__':write()
