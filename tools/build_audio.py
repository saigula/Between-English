"""Regenerate prebuilt speech, never synthesize at runtime.
macOS: python tools/build_audio.py --voice Samantha
Uses ffmpeg on PATH or imageio-ffmpeg. Keeps IDs stable; records text+audio hashes.
"""
from pathlib import Path
import argparse,base64,hashlib,json,os,shutil,subprocess,tempfile,wave
R=Path(__file__).resolve().parents[1]
def ffmpeg():
 path=os.environ.get('FFMPEG') or shutil.which('ffmpeg')
 if not path:
  import imageio_ffmpeg
  path=imageio_ffmpeg.get_ffmpeg_exe()
 return path

def main():
 ap=argparse.ArgumentParser();ap.add_argument('--voice',default='Samantha');ap.add_argument('--only',nargs='*');args=ap.parse_args();ff=ffmpeg()
 C=json.loads((R/'data/content.json').read_text());jobs=json.loads((R/'data/audio-texts.json').read_text());base={}
 for u in C['units']:
  if u['origin']=='retained-v02':
   st=next(st for st in u['steps'] if st['type']=='analysis');base[st['audio']]={'texts':[s['en'] for s in st['segments']],'speed':150+u['level']*8}
 for form in C['forms']:
  for it in form['items']:
   if it['dimension']=='listening':base[it['id']]={'texts':[it['stimulus']],'speed':160}
 for part,rows in [('base',base),('extra',jobs)]:
  manifestPath=R/f'data/audio-{part}-manifest.json'
  manifest=json.loads(manifestPath.read_text())
  for id,job in rows.items():
   if args.only and id not in args.only:continue
   if manifest.get(id,{}).get('kind')=='supplied-recording':
    print('Preserved supplied recording',id,flush=True);continue
   digest=hashlib.sha256('\n'.join(job['texts']).encode()).hexdigest()
   with tempfile.TemporaryDirectory(prefix='between-audio-') as tmp:
    tmp=Path(tmp);frames=b'';bounds=[];rate=22050
    for i,text in enumerate(job['texts']):
     src=tmp/f'{i}.aiff';wav=tmp/f'{i}.wav'
     subprocess.run(['say','-v',args.voice,'-r',str(job['speed']),'-o',str(src),text],check=True)
     subprocess.run([ff,'-v','error','-y','-i',str(src),'-ar',str(rate),'-ac','1','-af','silenceremove=start_periods=1:start_threshold=-48dB:start_silence=0.04',str(wav)],check=True)
     with wave.open(str(wav)) as f:clip=f.readframes(f.getnframes())
     if len(clip)<rate*.1*2:raise ValueError(f'{id}: speech too short')
     start=len(frames)/2/rate;frames+=clip;bounds.append({'start':round(start,4),'end':round(len(frames)/2/rate,4)});frames+=b'\0\0'*int(rate*.24)
    combined=tmp/'combined.wav'
    with wave.open(str(combined),'wb') as f:f.setnchannels(1);f.setsampwidth(2);f.setframerate(rate);f.writeframes(frames)
    dest=R/'assets/audio'/f'{id}.mp3'
    subprocess.run([ff,'-v','error','-y','-i',str(combined),'-af','loudnorm=I=-18:TP=-2:LRA=7','-ar',str(rate),'-ac','1','-b:a','64k',str(dest)],check=True)
    # Encode delay is handled by MP3 gapless metadata; source PCM determines segment timing.
    metadata={'duration':len(frames)/2/rate,'segments':bounds,'kind':'prebuilt-system-speech','voice':args.voice,'sourceTextHash':digest,'audioSha256':hashlib.sha256(dest.read_bytes()).hexdigest(),'reviewStatus':'technical-checked; human-listening-pending'}
    manifest[id]=metadata
    print('Built',id,flush=True)
  manifestPath.write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n')
if __name__=='__main__':main()
