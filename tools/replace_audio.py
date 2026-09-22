"""Replace a prebuilt clip after validating conversion and segment bounds.
Usage: python tools/replace_audio.py ID recording.wav bounds.json
Never implies teacher/listening approval. The generator preserves supplied recordings.
"""
from pathlib import Path
import sys,json,subprocess,base64,hashlib,tempfile,wave,math
from build_audio import ffmpeg
R=Path(__file__).resolve().parents[1]
def main():
 if len(sys.argv)!=4:raise SystemExit(__doc__)
 id,source,bounds_path=sys.argv[1:];bounds=json.loads(Path(bounds_path).read_text());which=None
 for part in ['base','extra']:
  p=R/f'data/audio-{part}-manifest.json';manifest=json.loads(p.read_text())
  if id in manifest:which=part;break
 if which is None:raise SystemExit('Unknown audio ID')
 expected=len(manifest[id]['segments'])
 with tempfile.TemporaryDirectory(prefix='between-replace-') as tmp:
  tmp=Path(tmp);converted=tmp/'clip.mp3';pcm=tmp/'clip.wav';ff=ffmpeg()
  subprocess.run([ff,'-v','error','-y','-i',str(Path(source).resolve()),'-ar','22050','-ac','1','-b:a','64k',str(converted)],check=True)
  subprocess.run([ff,'-v','error','-y','-i',str(converted),str(pcm)],check=True)
  with wave.open(str(pcm)) as w:duration=w.getnframes()/w.getframerate()
  if not isinstance(bounds,list) or len(bounds)!=expected:raise ValueError('Segment count must match the authored script')
  last=0
  for b in bounds:
   start,end=b['start'],b['end']
   if not all(isinstance(x,(float,int)) and not isinstance(x,bool) and math.isfinite(x) for x in [start,end]) or not 0<=last<=start<end<=duration+.1:raise ValueError('Invalid or overlapping segment bounds; original audio untouched')
   last=end
  blob=converted.read_bytes()
  meta={**manifest[id],'duration':duration,'segments':bounds,'kind':'supplied-recording','voice':'supplied','audioSha256':hashlib.sha256(blob).hexdigest(),'reviewStatus':'technical-checked; human-listening-pending'}
  manifest[id]=meta
  # All conversion/validation completes before any project artifact is replaced.
  (R/'assets/audio'/f'{id}.mp3').write_bytes(blob)
  (R/f'data/audio-{which}-manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n')
 print('Replaced',id,'— run tools/build.py; human review remains required.')
if __name__=='__main__':main()
