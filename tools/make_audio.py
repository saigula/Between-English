"""Build-time offline speech samples. No speech synthesis or API requests at runtime."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import json,hashlib,subprocess,base64,re
ROOT=Path(__file__).resolve().parents[1]
content=json.loads((ROOT/'data/content.json').read_text())
texts=list(dict.fromkeys(step['npc'] for m in content['missions'] for step in m['steps']))
cache=ROOT/'tools/audio-cache';cache.mkdir(exist_ok=True)
override_file=ROOT/'data/audio-overrides.json'
overrides=json.loads(override_file.read_text()) if override_file.exists() else {}
def render(text):
    if text in overrides:
        recorded=(ROOT/overrides[text]).resolve()
        if ROOT not in recorded.parents or not recorded.is_file():
            raise ValueError('Invalid audio override path: '+str(recorded))
        mime={'.mp3':'audio/mpeg','.wav':'audio/wav','.ogg':'audio/ogg'}.get(recorded.suffix.lower())
        if not mime: raise ValueError('Audio override must be MP3, WAV, or OGG')
        return text,'data:'+mime+';base64,'+base64.b64encode(recorded.read_bytes()).decode()
    name=hashlib.sha256(text.encode()).hexdigest()[:18]
    mp3=cache/(name+'.mp3')
    if not mp3.exists():
        wav=cache/(name+'.wav')
        # eSpeak is used solely for prototype audio. Replace with reviewed recordings for release.
        clean=text.replace('’',"'")
        subprocess.run(['espeak','-v','en-us','-s','148','-p','44','-a','120','-w',str(wav),clean],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        subprocess.run(['ffmpeg','-v','error','-y','-i',str(wav),'-af','afade=t=in:d=0.035,afade=t=out:st=30:d=0.1','-ar','22050','-ac','1','-codec:a','libmp3lame','-b:a','48k',str(mp3)],check=True)
        wav.unlink(missing_ok=True)
    return text,'data:audio/mpeg;base64,'+base64.b64encode(mp3.read_bytes()).decode()
with ThreadPoolExecutor(max_workers=6) as pool:
    audio=dict(pool.map(render,texts))
(ROOT/'src/audio.js').write_text('window.BETWEEN_AUDIO = '+json.dumps(audio,ensure_ascii=False,separators=(',',':'))+';\n')
print('Embedded audio clips:',len(audio),'JS bytes:',(ROOT/'src/audio.js').stat().st_size)
