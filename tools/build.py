"""Validate curated content, compile static assets and publish a portable offline release."""
from pathlib import Path
import subprocess,json,hashlib,re,math,shutil,tempfile,sys
from align_content import self_check,range_hash,REVIEW_VERSION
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
 def decoded(path,width=None):
  transform=(f'scale={width}:-1:flags=lanczos,' if width else '')+'format=rgba,showinfo'
  result=subprocess.run([ffmpeg,'-v','info','-i',str(path),'-frames:v','1',
   '-vf',transform,'-f','rawvideo','-pix_fmt','rgba','pipe:1'],capture_output=True,check=True)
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
 variants=[]
 for width in (480,800,1200):
  cached=next((item for item in cache.get('variants',[]) if item.get('width')==width),{})
  variant=cached.get('path','')
  if not (cache.get('sourceSha256')==source_hash and isinstance(variant,str) and
          re.fullmatch(rf'build/art/listening-portal-{width}\.[a-f0-9]{{16}}\.webp',variant) and
          (R/variant).is_file() and hashlib.sha256((R/variant).read_bytes()).hexdigest()==cached.get('sha256')):
   with tempfile.TemporaryDirectory(prefix='between-art-') as temporary:
    output=Path(temporary)/'portal.webp'
    subprocess.run([ffmpeg,'-v','error','-i',str(source),'-frames:v','1',
     '-vf',f'scale={width}:-1:flags=lanczos,format=rgba','-c:v','libwebp',
     '-lossless','1','-compression_level','6',str(output)],check=True)
    payload=output.read_bytes()
    variant=f'build/art/listening-portal-{width}.{hashlib.sha256(payload).hexdigest()[:16]}.webp'
    write_changed(R/variant,payload)
  pixels=decoded(source,width)
  assert pixels==decoded(R/variant), 'Responsive artwork changed the reference resized RGBA pixels'
  variants.append({'width':width,'height':pixels[0][1],'path':variant,
   'sha256':hashlib.sha256((R/variant).read_bytes()).hexdigest(),
   'rgbaSha256':pixels[1],'bytes':(R/variant).stat().st_size,'resizedPixelEquality':True})
 report={'version':2,'sourcePath':'assets/art/listening-portal.png','sourceSha256':source_hash,
         'publishedPath':path,'publishedSha256':hashlib.sha256((R/path).read_bytes()).hexdigest(),
         'dimensions':original[0],'rgbaSha256':original[1],'pixelEquality':True,
         'sourceBytes':source.stat().st_size,'publishedBytes':(R/path).stat().st_size,
         'resize':'lanczos','variants':variants}
 write_changed(cache_path,(json.dumps(report,indent=2)+'\n').encode())
 return {'src':variants[1]['path'],'srcset':', '.join(f'{v["path"]} {v["width"]}w' for v in variants),
         'width':original[0][0],'height':original[0][1]}

def publish_webp(name):
 payload=(R/f'assets/art/{name}.webp').read_bytes()
 digest=hashlib.sha256(payload).hexdigest()
 path=f'build/art/{name}.{digest[:16]}.webp'
 write_changed(R/path,payload)
 return {'path':path,'sha256':digest,'bytes':len(payload)}

def validate_review(review,boundary):
 assert isinstance(review,dict) and review.get('version')==REVIEW_VERSION, 'Missing timing review version'
 assert review.get('rangeSha256')==range_hash(boundary), 'Stale timing review range'
 tolerance=review.get('boundaryToleranceSeconds')
 assert isinstance(tolerance,(int,float)) and not isinstance(tolerance,bool) and math.isfinite(tolerance) and 0<=tolerance<=.5, 'Invalid boundary tolerance'
 assert review.get('status') in (('pending','reviewed') if boundary else ('unavailable',)), 'Invalid timing review status'
 if review['status']=='reviewed':
  from datetime import datetime
  assert isinstance(review.get('reviewer'),str) and review['reviewer'].strip(), 'Missing human reviewer'
  assert isinstance(review.get('reviewedAt'),str), 'Missing human review time'
  assert datetime.fromisoformat(review['reviewedAt'].replace('Z','+00:00')).tzinfo is not None, 'Review time needs timezone'
  assert review.get('firstWordComplete') is True and review.get('lastWordComplete') is True, 'Unconfirmed spoken boundaries'
 else:
  assert all(review.get(k) is None for k in ('reviewer','reviewedAt','firstWordComplete','lastWordComplete')), 'Pending range cannot claim human review'

def validate_editorial(chapter,entry,timing):
 assert entry.get('sourceVersion')==REVIEW_VERSION, 'Missing editorial source version'
 assert all(entry.get(k)==timing[k] for k in ('audioSha256','textSha256')), 'Stale teaching source'
 assert isinstance(entry.get('passages'),list) and entry['passages'], 'Missing editor-selected teaching passage'
 seen=set()
 for passage in entry['passages']:
  assert isinstance(passage,dict) and passage.get('id') not in seen and re.fullmatch(r'[a-z0-9-]+',passage.get('id','')), 'Invalid teaching passage ID'
  seen.add(passage['id'])
  p=passage.get('paragraph')
  assert isinstance(p,int) and not isinstance(p,bool) and 0<=p<len(chapter['paragraphs']) and timing['paragraphs'][p], 'Teaching passage needs playable source'
  text=chapter['paragraphs'][p]
  assert all(isinstance(passage.get(k),str) and passage[k].strip() for k in ('title','objective','rationale','structure','listening')), 'Incomplete teaching guidance'
  assert isinstance(passage.get('phrases'),list) and passage['phrases'], 'Missing teaching expressions'
  for phrase in passage['phrases']:
   assert isinstance(phrase,dict) and isinstance(phrase.get('quote'),str) and phrase['quote'] and phrase['quote'] in text and isinstance(phrase.get('meaning'),str) and phrase['meaning'].strip(), 'Unbound teaching expression'
  question=passage.get('question')
  assert isinstance(question,dict) and all(isinstance(question.get(k),str) and question[k].strip() for k in ('prompt','answer')), 'Missing comprehension task'
  assert isinstance(question.get('evidence'),list) and question['evidence'] and all(isinstance(q,str) and q and q in text for q in question['evidence']), 'Answer evidence is not in source'
  task=passage.get('output')
  assert isinstance(task,dict) and task.get('kind') in ('retell','transfer','shadow','memorize') and all(isinstance(task.get(k),str) and task[k].strip() for k in ('purpose','prompt')), 'Invalid output task'
 contexts=entry.get('contexts')
 assert isinstance(contexts,list), 'Missing context annotations'
 seen=set()
 for context in contexts:
  assert isinstance(context,dict) and context.get('id') not in seen and re.fullmatch(r'[a-z0-9-]+',context.get('id','')), 'Invalid context ID'
  seen.add(context['id'])
  p=context.get('paragraph')
  assert isinstance(p,int) and not isinstance(p,bool) and 0<=p<len(chapter['paragraphs']), 'Invalid context paragraph'
  assert all(isinstance(context.get(k),str) and context[k].strip() for k in ('word','quote','partOfSpeech','meaning','inlineMeaning')), 'Incomplete context annotation'
  assert len(context['inlineMeaning'])<=12, 'Inline context meaning must be within 12 characters'
  assert re.fullmatch(r"[a-z]+(?:'[a-z]+)?",context['word']) and context['quote'] in chapter['paragraphs'][p], 'Unbound context annotation'
  assert context['word'] in [w.lower().replace('’',"'") for w in re.findall(r"[A-Za-z]+(?:[’'][A-Za-z]+)?",context['quote'])], 'Context word missing from quote'
 if 'dialogue' in entry and entry['dialogue'] is not None:
  dlg=entry['dialogue']
  assert isinstance(dlg,dict) and isinstance(dlg.get('title'),str) and dlg['title'].strip(), 'Invalid dialogue title'
  assert isinstance(dlg.get('turns'),list) and len(dlg['turns'])>=4, 'Dialogue needs at least 4 turns'
  for turn in dlg['turns']:
   assert isinstance(turn,dict) and all(isinstance(turn.get(k),str) and turn[k].strip() for k in ('speaker','avatar','en','zh')), 'Incomplete dialogue turn'
   if turn.get('isUser'):
    assert isinstance(turn.get('intent'),str) and turn['intent'].strip(), 'User dialogue turn missing intent'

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
   # Optional sentence clocks (from narration subtitles) must stay inside their paragraph's range.
   for s in ts.get('sentences',[]):
    p=s.get('paragraph')
    assert isinstance(p,int) and 0<=p<len(c['paragraphs']) and isinstance(s.get('text'),str) and s['text'] and s['text'] in c['paragraphs'][p], f'Unbound sentence timing: {c["id"]}'
    assert all(isinstance(s[k],(int,float)) and math.isfinite(s[k]) for k in ('start','end')), 'Non-numeric sentence timing'
    assert 0<=s['start']<s['end']<=c['duration'] and s['start']>=end, f'Invalid sentence timing: {c["id"]}'
    span=ts['paragraphs'][p]
    assert span and span['start']<=s['start'] and s['end']<=span['end'], f'Sentence outside paragraph: {c["id"]}'
    end=s['end']
   end=0
   for g,p in zip(entry['groups'],ts['groups']):
    assert p is not None and (p['from'],p['to'])==(g['from'],g['to']), 'Missing or stale section boundaries'
    assert all(isinstance(p[k],(int,float)) and math.isfinite(p[k]) for k in ('start','end')), 'Non-numeric section timing'
    assert 0<=p['start']<p['end']<=c['duration'] and p['start']>=end and p['end']-p['start']>=.3, f'Invalid section timing: {c["id"]}'
    end=p['end']
   for ranges,key in ((ts['paragraphs'],'paragraphReviews'),(ts['groups'],'groupReviews')):
    assert isinstance(ts.get(key),list) and len(ts[key])==len(ranges), 'Missing per-range review records'
    for boundary,review in zip(ranges,ts[key]):validate_review(review,boundary)
   assert ts.get('humanReviewed')==all(r['status'] in ('reviewed','unavailable') for r in ts['paragraphReviews']+ts['groupReviews']), 'Inconsistent human review claim'
   validate_editorial(c,entry,ts)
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
  subtitle=Path(source['path']).with_suffix('.srt')
  assert source['subtitles']==subtitle.as_posix() and (R/subtitle).is_file(), 'Missing source subtitles'
  subtitle_hash=timings[source['id']].get('srtSha256')
  if subtitle_hash:
   assert hashlib.sha256((R/subtitle).read_bytes()).hexdigest()==subtitle_hash, 'Subtitle source hash changed'

 previous=json.loads((R/'data/legacy-chapter-bounds.json').read_text())['chapters']
 manifest={'version':1,'catalog':[],'legacyCatalog':previous,'collections':books,'art':optimize_art(),'chapters':{}}
 manifest['libraryCover']=publish_webp('library-cover')
 manifest['desktopBackdrops']={'light':publish_webp('maple-mist'),'dark':publish_webp('rain-window')}
 for c in catalog:
  metadata={k:v for k,v in c.items() if k!='paragraphs'}
  metadata['paragraphCount']=len(c['paragraphs'])
  metadata['sentenceCount']=len(timings[c['id']]['sentences'])
  metadata['textSha256']=timings[c['id']]['textSha256']
  if c is catalog[0]:metadata['preview']=c['paragraphs'][0]
  manifest['catalog'].append(metadata)
  learning={**editorial[c['id']], 'groups':[
   {**g,'start':t['start'],'end':t['end'],'review':review}
   for g,t,review in zip(editorial[c['id']]['groups'],timings[c['id']]['groups'],timings[c['id']]['groupReviews'])],
   'passages':[{**p,**timings[c['id']]['paragraphs'][p['paragraph']],
                'review':{**timings[c['id']]['paragraphReviews'][p['paragraph']],
                          'audioSha256':timings[c['id']]['audioSha256'],
                          'textSha256':timings[c['id']]['textSha256']}}
               for p in editorial[c['id']]['passages']]}
  meaning_path=R/'data/meanings'/f'{c["id"]}.json'
  assert meaning_path.is_file(), f'Missing full Chinese paragraph meanings: {c["id"]}'
  meaning=json.loads(meaning_path.read_text())
  assert isinstance(meaning,dict), 'Invalid paragraph meanings file'
  assert meaning.get('chapter')==c['id'] and meaning.get('kind')=='project-paragraph-meaning', 'Invalid paragraph meaning source'
  assert meaning.get('textSha256')==timings[c['id']]['textSha256'], 'Stale Chinese paragraph meaning source'
  assert isinstance(meaning.get('paragraphs'),list) and len(meaning['paragraphs'])==len(c['paragraphs']), 'Chinese paragraph meaning coverage mismatch'
  assert all(isinstance(p,str) and p.strip() and len(p)<=20000 and re.search(r'[\u3400-\u9fff]',p) for p in meaning['paragraphs']), 'Empty Chinese paragraph meaning'
  manifest['chapters'][c['id']]=content_chunk(c['id'],f'chapter:{c["id"]}:',
   {'id':c['id'],'paragraphs':c['paragraphs'],'timing':timings[c['id']],'learning':learning,
    'meanings':meaning['paragraphs'],'meaningSource':{'kind':meaning['kind'],'textSha256':meaning['textSha256']}})
 dict_buckets={}
 for word,entry in sorted(dictionary.items()):
  dict_buckets.setdefault(word[0],{})[word]=entry
 manifest['dictionaryShards']={letter:content_chunk(f'dict-{letter}',f'dict:{letter}:',bucket) for letter,bucket in sorted(dict_buckets.items())}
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
        'build/asset-manifest.json','build/art-manifest.json','build/release-files.json',
        'data/sources.json','docs/CONTENT.md','LICENSE']
 files += [item['path'] for item in manifest['dictionaryShards'].values()]
 files += [item['path'] for item in manifest['chapters'].values()]
 artwork=json.loads((R/'build/art-manifest.json').read_text())
 files += [artwork['publishedPath'],manifest['libraryCover']['path']]
 files += [variant['path'] for variant in artwork['variants']]
 files += [scene['path'] for scene in manifest['desktopBackdrops'].values()]
 files += [c['audio'] for c in manifest['catalog']]
 files += [Path(c['audio']).with_suffix('.srt').as_posix() for c in manifest['catalog']]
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
