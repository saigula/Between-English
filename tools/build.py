"""Validate curated content, compile static assets and publish a portable offline release."""
from pathlib import Path
import subprocess,json,hashlib,re,math,shutil,tempfile,sys
from align_content import self_check
R=Path(__file__).resolve().parents[1]
def write_changed(path,content):
 path.parent.mkdir(parents=True,exist_ok=True)
 if not path.exists() or path.read_bytes()!=content:
  path.write_bytes(content)

def encoded(value):
 return json.dumps(value,ensure_ascii=False,separators=(',',':')).replace('<','\\u003c').replace('\u2028','\\u2028').replace('\u2029','\\u2029')

def content_chunk(name,key,payload):
 # Resolve the version from this script's URL so its bytes do not depend on their own hash.
 code=('globalThis.__betweenContent??=Object.create(null);'
       'globalThis.__betweenContent['+encoded(key)+
       '+document.currentScript.src.match(/\\.([a-f0-9]{16})\\.js(?:[?#]|$)/)[1]]='+encoded(payload)+';\n').encode()
 digest=hashlib.sha256(code).hexdigest()[:16]
 path=f'build/content/{name}.{digest}.js'
 write_changed(R/path,code)
 return {'path':path,'key':key+digest}

def optimize_art():
 import imageio_ffmpeg
 ffmpeg=imageio_ffmpeg.get_ffmpeg_exe()
 source=R/'assets/art/listening-portal.png'
 source_hash=hashlib.sha256(source.read_bytes()).hexdigest()
 cache_path=R/'build/art-manifest.json'
 try:cache=json.loads(cache_path.read_text())
 except (OSError,ValueError):cache={}
 if not isinstance(cache,dict):cache={}
 path=cache.get('publishedPath','')
 reusable=(isinstance(path,str) and cache.get('sourceSha256')==source_hash and
           re.fullmatch(r'build/art/listening-portal\.[a-f0-9]{16}\.webp',path) and
           (R/path).is_file() and hashlib.sha256((R/path).read_bytes()).hexdigest()==cache.get('publishedSha256') and
           path.endswith('.'+cache['publishedSha256'][:16]+'.webp'))
 def decoded(path):
  result=subprocess.run([ffmpeg,'-v','info','-i',str(path),'-frames:v','1',
   '-vf','format=rgba,showinfo','-f','rawvideo','-pix_fmt','rgba','pipe:1'],capture_output=True,check=True)
  dimensions=[int(v) for v in re.search(rb'\bs:(\d+)x(\d+)',result.stderr).groups()]
  assert len(result.stdout)==dimensions[0]*dimensions[1]*4, 'Incomplete artwork decode'
  return dimensions,hashlib.sha256(result.stdout).hexdigest()
 if not reusable:
  with tempfile.TemporaryDirectory(prefix='between-art-') as temporary:
   output=Path(temporary)/'portal.webp'
   subprocess.run([ffmpeg,'-v','error','-i',str(source),'-frames:v','1','-c:v','libwebp',
    '-lossless','1','-compression_level','6',str(output)],check=True)
   assert decoded(source)==decoded(output), 'Artwork conversion changed source pixels'
   payload=output.read_bytes()
   path=f'build/art/listening-portal.{hashlib.sha256(payload).hexdigest()[:16]}.webp'
   write_changed(R/path,payload)
 original=decoded(source)
 assert original==decoded(R/path), 'Published artwork changed source dimensions or RGBA pixels'
 report={'version':1,'sourcePath':'assets/art/listening-portal.png','sourceSha256':source_hash,
         'publishedPath':path,'publishedSha256':hashlib.sha256((R/path).read_bytes()).hexdigest(),
         'dimensions':original[0],'rgbaSha256':original[1],'pixelEquality':True,
         'sourceBytes':source.stat().st_size,'publishedBytes':(R/path).stat().st_size}
 write_changed(cache_path,(json.dumps(report,indent=2)+'\n').encode())
 return path

def content():
 self_check()
 catalog=json.loads((R/'data/chapters.json').read_text())
 books=json.loads((R/'data/collections.json').read_text())
 assert all(c.get('collection') in {b['id'] for b in books} for c in catalog), 'Unknown collection'
 assert len({c['id'] for c in catalog})==len(catalog), 'Duplicate chapter IDs'
 assert all(re.fullmatch(r'[a-z0-9]+(?:-[a-z0-9]+)*',c['id']) for c in catalog), 'Unsafe chapter ID'
 for c in catalog:
  assert c['paragraphs'] and all(isinstance(p,str) and p.strip() for p in c['paragraphs']), 'Empty transcript'
 assert all(c.get('duration',0)>0 and c.get('audio','').startswith('assets/audio/listening/') for c in catalog), 'Invalid audio metadata'
 assert all((R/c['audio']).resolve().is_relative_to((R/'assets/audio/listening').resolve()) for c in catalog), 'Unsafe audio path'
 editorial=json.loads((R/'data/learning-editorial.json').read_text())
 timings=json.loads((R/'data/timings.json').read_text())
 assert set(editorial)=={c['id'] for c in catalog}, 'Editorial coverage mismatch'
 assert set(timings)==set(editorial), 'Alignment coverage mismatch'
 for c in catalog:
  entry=editorial[c['id']]
  assert 0<len(entry['summary'])<=100, 'Summary must be within 100 characters'
  cursor=0
  for g in entry['groups']:
   assert g['from']==cursor and g['from']<g['to']<=len(c['paragraphs']) and 0<len(g['gist'])<=30, 'Invalid semantic section'
   cursor=g['to']
  assert cursor==len(c['paragraphs']), 'Sections must cover source text'
  if c['id'] in timings:
   ts=timings[c['id']]
   assert ts['audioSha256']==hashlib.sha256((R/c['audio']).read_bytes()).hexdigest(), 'Stale alignment'
   assert ts['textSha256']==hashlib.sha256(json.dumps(c['paragraphs'],ensure_ascii=False).encode()).hexdigest(), 'Aligned source text changed'
   assert len(ts['paragraphs'])==len(c['paragraphs']), 'Paragraph timing mismatch'
   assert len(ts['groups'])==len(entry['groups']), 'Section timing mismatch'
   end=0
   for p in ts['paragraphs']:
    if p is not None:
     assert all(isinstance(p[k],(int,float)) and math.isfinite(p[k]) for k in ('start','end')), 'Non-numeric paragraph timing'
     assert 0<=p['start']<p['end']<=c['duration'] and p['start']>=end, f'Invalid paragraph timing: {c["id"]}'
     end=p['end']
   end=0
   for g,p in zip(entry['groups'],ts['groups']):
    assert p is not None and (p['from'],p['to'])==(g['from'],g['to']), 'Missing or stale section boundaries'
    assert all(isinstance(p[k],(int,float)) and math.isfinite(p[k]) for k in ('start','end')), 'Non-numeric section timing'
    assert 0<=p['start']<p['end']<=c['duration'] and p['start']>=end and p['end']-p['start']>=.3, f'Invalid section timing: {c["id"]}'
    end=p['end']
   assert any(p and 30<=len(c['paragraphs'][i].split())<=80 for i,p in enumerate(ts['paragraphs'])), 'No playable recall passage'
 dictionary=json.loads((R/'data/dictionary.json').read_text())
 for word,entry in dictionary.items():
  assert re.fullmatch(r"[a-z]+(?:'[a-z]+)?",word), 'Invalid dictionary key'
  assert isinstance(entry['short'],str) and entry['short'].strip(), 'Missing inline meaning'
  assert isinstance(entry['senses'],list) and entry['senses'] and all(isinstance(s,str) and s.strip() for s in entry['senses']), 'Missing dictionary senses'
  assert isinstance(entry['definition'],str) and isinstance(entry['phonetic'],str), 'Invalid dictionary entry'
  assert not any(r'\n' in s or r'\r' in s for s in entry['senses']+[entry['definition']]), 'Unparsed dictionary escape'
 for c in catalog:
  for paragraph in c['paragraphs']:
   for word in re.findall(r"[A-Za-z]+(?:[’'][A-Za-z]+)?",paragraph):
    key=word.lower().replace('’',"'")
    assert key in dictionary or (key.endswith("'s") and key[:-2] in dictionary), f'Missing literary word: {key}'
 source_data=json.loads((R/'data/sources.json').read_text())
 assert all(source_data['dictionary'].get(k) for k in ('source','licenseStatement','licenseSource','attribution','regionCaveat')), 'Missing dictionary attribution'
 assert (R/'docs/licenses/ECDICT.txt').is_file(), 'Missing dictionary license notice'
 sources=source_data['recordings']
 assert {c['id'] for c in catalog}=={s['id'] for s in sources}, 'Missing audio attribution'
 for source in sources:
  assert next(c['audio'] for c in catalog if c['id']==source['id'])==source['path'], 'Catalog/source mismatch'
  assert hashlib.sha256((R/source['path']).read_bytes()).hexdigest()==source['sha256'], 'Audio source hash changed'

 manifest={'version':1,'catalog':[],'collections':books,'art':optimize_art(),'chapters':{}}
 for c in catalog:
  metadata={k:v for k,v in c.items() if k!='paragraphs'}
  metadata['paragraphCount']=len(c['paragraphs'])
  if c['id']=='alice-1':metadata['preview']=c['paragraphs'][0]
  manifest['catalog'].append(metadata)
  learning={**editorial[c['id']], 'groups':[
   {**g,'start':t['start'],'end':t['end']}
   for g,t in zip(editorial[c['id']]['groups'],timings[c['id']]['groups'])]}
  manifest['chapters'][c['id']]=content_chunk(c['id'],f'chapter:{c["id"]}:',
   {'id':c['id'],'paragraphs':c['paragraphs'],'timing':timings[c['id']],'learning':learning})
 manifest['dictionary']=content_chunk('dictionary','dictionary:',dictionary)
 write_changed(R/'build/content-manifest.json',(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n').encode())
 return manifest

def build():
 manifest=content()

 subprocess.run(['node','tools/bundle.mjs'],cwd=R,check=True)
 assets=json.loads((R/'build/asset-manifest.json').read_text())
 shell=(R/'src/app/document.html').read_text()
 def entry(script,style):
  return shell.replace('<!-- STYLES -->',f'<link rel="stylesheet" href="{style}">').replace('<!-- SCRIPTS -->',f'<script defer src="{script}"></script>')
 write_changed(R/'index.html',entry(assets['script'],assets['style']).encode())
 write_changed(R/'index.dev.html',entry('build/app.js','build/app.css').encode())
 files=['index.html',assets['script'],assets['style'],'build/content-manifest.json',
        'build/asset-manifest.json','build/art-manifest.json','build/release-files.json',manifest['art'],
        'data/sources.json','docs/CONTENT.md',manifest['dictionary']['path']]
 files += [item['path'] for item in manifest['chapters'].values()]
 files += [c['audio'] for c in manifest['catalog']]
 files += [str(p.relative_to(R)) for p in (R/'docs/licenses').rglob('*') if p.is_file() and p.name!='.DS_Store']
 files=sorted(set(files))
 write_changed(R/'build/release-files.json',(json.dumps(files,indent=2)+'\n').encode())
 # Assemble completely before swapping the generated release; source assets are never removed.
 with tempfile.TemporaryDirectory(prefix='between-release-',dir=R) as temporary:
  staged=Path(temporary)/'next'
  for name in files:
   destination=staged/name
   destination.parent.mkdir(parents=True,exist_ok=True)
   shutil.copy2(R/name,destination)
  subprocess.run(['node','tools/check-build.mjs',str(staged)],cwd=R,check=True)
  previous=Path(temporary)/'previous'
  if (R/'dist').exists():(R/'dist').rename(previous)
  try:staged.rename(R/'dist')
  except BaseException:
   if previous.exists():previous.rename(R/'dist')
   raise
 print('Built portable offline dist/index.html:',(R/'index.html').stat().st_size,'bytes; release files:',len(files))
if __name__=='__main__':
 content() if '--content-only' in sys.argv else build()
