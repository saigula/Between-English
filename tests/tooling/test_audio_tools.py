"""Invalid replacement must not damage any existing audio or manifest."""
from pathlib import Path
import hashlib,json,subprocess,sys,tempfile
R=Path(__file__).resolve().parents[2]
paths=[R/'assets/audio/sound-1.mp3',R/'data/audio-extra-manifest.json']
before=[hashlib.sha256(p.read_bytes()).hexdigest() for p in paths]
with tempfile.TemporaryDirectory() as d:
 bounds=Path(d)/'bad.json';bounds.write_text(json.dumps([{'start':-1,'end':99999}]))
 result=subprocess.run([sys.executable,str(R/'tools/replace_audio.py'),'sound-1',str(paths[0]),str(bounds)],capture_output=True,text=True)
 assert result.returncode!=0
 assert 'Segment count' in result.stderr or 'Invalid or overlapping' in result.stderr
assert before==[hashlib.sha256(p.read_bytes()).hexdigest() for p in paths]
print('AUDIO TOOL PASS: invalid replacement preserved original artifacts')
