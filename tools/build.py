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

def publish_art(name,ext='webp'):
 payload=(R/f'assets/art/{name}.{ext}').read_bytes()
 digest=hashlib.sha256(payload).hexdigest()
 path=f'build/art/{name}.{digest[:16]}.{ext}'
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
 word_file=R/'data/word-timings.json'
 word_timings=json.loads(word_file.read_text()) if word_file.exists() else {}
 assert isinstance(word_timings,dict) and set(word_timings)<=set(timings), 'Unknown word timing chapter'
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
 manifest={'version':1,'catalog':[],'legacyCatalog':previous,'collections':books,'chapters':{}}
 study=json.loads((R/'data/study-guides.json').read_text(encoding='utf-8'))
 assert study['version']==1 and set(study['chapters'])==set(timings), 'Study guide coverage mismatch'
 guides=study['chapters']
 chapter_meanings={}
 for c in catalog:
  meaning_path=R/'data/meanings'/f'{c["id"]}.json'
  assert meaning_path.is_file(), f'Missing full Chinese paragraph meanings: {c["id"]}'
  meaning=json.loads(meaning_path.read_text())
  assert isinstance(meaning,dict), 'Invalid paragraph meanings file'
  assert meaning.get('chapter')==c['id'] and meaning.get('kind')=='project-paragraph-meaning', 'Invalid paragraph meaning source'
  assert meaning.get('textSha256')==timings[c['id']]['textSha256'], 'Stale Chinese paragraph meaning source'
  assert isinstance(meaning.get('paragraphs'),list) and len(meaning['paragraphs'])==len(c['paragraphs']), 'Chinese paragraph meaning coverage mismatch'
  assert all(isinstance(p,str) and p.strip() and len(p)<=20000 and re.search(r'[\u3400-\u9fff]',p) for p in meaning['paragraphs']), 'Empty Chinese paragraph meaning'
  chapter_meanings[c['id']]=meaning
 manifest['pwaIcons']={'appleTouch':publish_art('apple-touch-icon','png'),'icon512':publish_art('icon-512','png')}
 for c in catalog:
  study_record=guides[c['id']]
  assert all(study_record[k]==timings[c['id']][k] for k in ('audioSha256','textSha256')), f'Stale study guide: {c["id"]}'
  metadata={k:v for k,v in c.items() if k!='paragraphs'}
  metadata['paragraphCount']=len(c['paragraphs'])
  metadata['sentenceCount']=len(timings[c['id']]['sentences'])
  metadata['textSha256']=timings[c['id']]['textSha256']
  if c is catalog[0]:metadata['preview']=c['paragraphs'][0]
  manifest['catalog'].append(metadata)
  timing=timings[c['id']]
  runtime_timing={k:timing[k] for k in ('audioSha256','textSha256','humanReviewed','paragraphs','sentences','groups') if k in timing}
  learning={
   'sourceVersion':editorial[c['id']]['sourceVersion'],
   'audioSha256':editorial[c['id']]['audioSha256'],
   'textSha256':editorial[c['id']]['textSha256'],
   'contexts':editorial[c['id']]['contexts'],
   'guide':study_record['guide'],
   'groups':[{**g,'start':t['start'],'end':t['end']} for g,t in zip(editorial[c['id']]['groups'],timing['groups'])],
  }
  meaning=chapter_meanings[c['id']]
  payload={'id':c['id'],'paragraphs':c['paragraphs'],'timing':runtime_timing,'learning':learning,
    'meanings':meaning['paragraphs'],'meaningSource':{'kind':meaning['kind'],'textSha256':meaning['textSha256']}}
  if c['id'] in word_timings:payload['wordTiming']=word_timings[c['id']]
  manifest['chapters'][c['id']]=content_chunk(c['id'],f'chapter:{c["id"]}:',payload)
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
 tokens=(R/'src/styles/tokens.css').read_text()
 light_block=re.search(r':root\s*\{([^}]+)\}',tokens).group(1)
 dark_block=re.search(r':root\[data-theme="dark"\]\s*\{([^}]+)\}',tokens).group(1)
 theme_colors={}
 for token in ('chrome','seal','on-seal','paper'):
  light_val=re.search(rf'--{token}:\s*(#[a-fA-F0-9]{{6}})\b',light_block).group(1)
  dark_val=re.search(rf'--{token}:\s*(#[a-fA-F0-9]{{6}})\b',dark_block).group(1)
  theme_colors[token]=(light_val,dark_val)
  for theme,value in zip(('light','dark'), (light_val, dark_val)):
   placeholder=f'{token}-{theme}'.upper().replace('-','_')
   shell=shell.replace(f'__{placeholder}__',value).replace(f'__{placeholder}_HEX__',value[1:])
 shell=shell.replace('__APPLE_TOUCH_ICON__',manifest['pwaIcons']['appleTouch']['path'])
 def entry(script,style):
  return shell.replace('<!-- STYLES -->',f'<link rel="stylesheet" href="{style}">').replace('<!-- SCRIPTS -->',f'<script defer src="{script}"></script>')
 write_changed(R/'index.html',entry(assets['script'],assets['style']).encode())
 write_changed(R/'index.dev.html',entry('build/app.js','build/app.css').encode())

 webmanifest=json.dumps({
  'name':'句间 Between · 听读空间',
  'short_name':'句间',
  'description':'围绕长音频的离线英语听读应用',
  'lang':'zh-CN',
  'start_url':'./',
  'scope':'./',
  'display':'standalone',
  'background_color':theme_colors['paper'][0],
  'theme_color':theme_colors['chrome'][0],
  'icons':[
   {'src':manifest['pwaIcons']['appleTouch']['path'],'sizes':'180x180','type':'image/png'},
   {'src':manifest['pwaIcons']['icon512']['path'],'sizes':'512x512','type':'image/png','purpose':'any maskable'},
  ],
 },ensure_ascii=False,indent=2)+'\n'
 write_changed(R/'build/pwa/manifest.webmanifest',webmanifest.encode())

 sw_version=hashlib.sha256((assets['script']+assets['style']).encode()).hexdigest()[:12]
 precache=['./','./index.html','./'+assets['script'],'./'+assets['style'],
           *('./'+f for f in assets['fonts']),
           './'+manifest['pwaIcons']['appleTouch']['path']]
 sw_code=(
  f'const SHELL_CACHE = "between-shell-{sw_version}";\n'
  'const CONTENT_CACHE = "between-content-v1";\n'
  f'const PRECACHE = {json.dumps(precache,ensure_ascii=False)};\n'
  'self.addEventListener("install", (event) => {\n'
  '  event.waitUntil(caches.open(SHELL_CACHE).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));\n'
  '});\n'
  'self.addEventListener("activate", (event) => {\n'
  '  event.waitUntil(caches.keys().then((keys) => Promise.all(\n'
  '    keys.filter((k) => k !== SHELL_CACHE && k !== CONTENT_CACHE).map((k) => caches.delete(k))\n'
  '  )).then(() => self.clients.claim()));\n'
  '});\n'
  'self.addEventListener("fetch", (event) => {\n'
  '  const { request } = event;\n'
  '  if (request.method !== "GET" || request.headers.has("range")) return;\n'
  '  const url = new URL(request.url);\n'
  '  if (url.origin !== self.location.origin) return;\n'
  '  if (url.pathname.includes("/build/")) {\n'
  '    const target = url.pathname.includes("/build/content/") ? CONTENT_CACHE : SHELL_CACHE;\n'
  '    event.respondWith(caches.match(request).then((hit) => hit || fetch(request).then((res) => {\n'
  '      if (res.ok) { const copy = res.clone(); caches.open(target).then((c) => c.put(request, copy)); }\n'
  '      return res;\n'
  '    })));\n'
  '    return;\n'
  '  }\n'
  '  if (request.mode === "navigate" || url.pathname.endsWith("/index.html") || url.pathname.endsWith("/")) {\n'
  '    event.respondWith(fetch(request).then((res) => {\n'
  '      if (res.ok) { const copy = res.clone(); caches.open(SHELL_CACHE).then((c) => c.put("./index.html", copy)); }\n'
  '      return res;\n'
  '    }).catch(() => caches.match("./index.html")));\n'
  '  }\n'
  '});\n'
 )
 write_changed(R/'build/pwa/sw.js',sw_code.encode())

 cf_headers=(
  '/\n  Cache-Control: no-cache\n'
  '/index.html\n  Cache-Control: no-cache\n'
  '/manifest.webmanifest\n  Cache-Control: no-cache\n'
  '/sw.js\n  Cache-Control: no-cache\n'
  '/build/*\n  Cache-Control: public, max-age=31536000, immutable\n'
  '/assets/audio/*\n  Cache-Control: public, max-age=3600, must-revalidate\n'
  '/data/sources.json\n  Cache-Control: no-cache\n'
 )
 write_changed(R/'build/pwa/_headers',cf_headers.encode())

 pwa_mapped={
  'manifest.webmanifest':'build/pwa/manifest.webmanifest',
  'sw.js':'build/pwa/sw.js',
  '_headers':'build/pwa/_headers',
 }
 files=['index.html',assets['script'],assets['style'],'build/content-manifest.json',
        'build/asset-manifest.json','build/release-files.json',
        'data/sources.json','docs/CONTENT.md','LICENSE',
        *pwa_mapped.keys()]
 files += assets['fonts']
 files += [item['path'] for item in manifest['dictionaryShards'].values()]
 files += [item['path'] for item in manifest['chapters'].values()]
 files += [icon['path'] for icon in manifest['pwaIcons'].values()]
 files += [c['audio'] for c in manifest['catalog']]
 files += [Path(c['audio']).with_suffix('.srt').as_posix() for c in manifest['catalog']]
 files += [str(p.relative_to(R)) for p in (R/'docs/licenses').rglob('*') if p.is_file() and p.name!='.DS_Store']
 files=sorted(set(files))
 write_changed(R/'build/release-files.json',(json.dumps(files,indent=2)+'\n').encode())
 # Assemble completely before swapping the generated release; source assets are never removed.
 with tempfile.TemporaryDirectory(prefix='between-release-',dir=R) as temporary:
  staged=Path(temporary)/'next'
  for name in files:
   source=R/pwa_mapped.get(name,name)
   destination=staged/name
   destination.parent.mkdir(parents=True,exist_ok=True)
   shutil.copy2(source,destination)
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
