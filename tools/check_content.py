"""Validate authored content, curriculum graph and every encoded audio segment."""
from pathlib import Path
import base64,hashlib,json,subprocess,sys
R=Path(__file__).resolve().parents[1]
def check(decode=False):
 c=json.loads((R/'data/content.json').read_text());units={u['id']:u for u in c['units']};assert len(units)==len(c['units'])
 manifest={}
 for part in ['base','extra']:
  rows=json.loads((R/f'data/audio-{part}-manifest.json').read_text());manifest.update(rows)
 ids=set();graded=0
 for u in c['units']:
  assert u['method'] in {m['id'] for m in c['methods']};assert u['level'] in {l['id'] for l in c['levels']};assert u['goal'] in {g['id'] for g in c['goals']}
  for pre in u.get('prerequisites',[]):assert pre in units and pre!=u['id']
  for st in u['steps']:
   assert st['id'] not in ids;ids.add(st['id'])
   if st.get('audio'):assert st['audio'] in manifest
   if st['type'] in ['analysis','shadow']:assert len(st['segments'])==len(manifest[st['audio']]['segments'])
   if st['type'] in ['choice','dialogue','evidence']:
    opts=st.get('options',st.get('sentences',[]));assert st['answers'] and all(isinstance(x,int) and 0<=x<len(opts) for x in st['answers']);graded+=1
    if st['type']=='dialogue':assert len(st['feedback'])==len(opts)
   if st['type']=='recall':assert st['targets'] and all(isinstance(x,str) and x.strip() for x in st['targets']);graded+=1
   if st['type']=='order':assert sorted(st['order'])==list(range(len(st['blocks'])));graded+=1
   if st['type']=='output':assert 'answers' not in st and 'targets' not in st
  for card in u['cards']:assert card['target'] in card.get('targets',[card['target']])
 for route in c['routes']:
  assert len(route['units'])==len(set(route['units']))==len(route['stages'])
  for i,st in enumerate(route['stages']):
   assert st['unitId']==route['units'][i];assert all(pre in route['units'][:i] for pre in st['requires'])
   assert st['delayDays']>=0
 for u in units.values():
  def walk(id,path):
   assert id not in path,('cycle',path,id)
   for pre in units[id].get('prerequisites',[]):walk(pre,path+[id])
  walk(u['id'],[])
 texts=json.loads((R/'data/audio-texts.json').read_text())
 for u in c['units']:
  if u['origin']=='retained-v02':
   st=next(x for x in u['steps'] if x['type']=='analysis');texts[st['audio']]={'texts':[s['en'] for s in st['segments']]}
 for f in c['forms']:
  for it in f['items']:
   if it['dimension']=='listening':texts[it['id']]={'texts':[it['stimulus']]}
 audio=[]
 for id,m in manifest.items():
  path=R/'assets/audio'/f'{id}.mp3';assert path.is_file();assert m['sourceTextHash']==hashlib.sha256('\n'.join(texts[id]['texts']).encode()).hexdigest()
  assert m.get('audioSha256')==hashlib.sha256(path.read_bytes()).hexdigest()
  last=0
  for b in m['segments']:assert 0<=last<=b['start']<b['end']<=m['duration']+.1;last=b['end']
  if decode:
   from build_audio import ffmpeg
   subprocess.run([ffmpeg(),'-v','error','-i',str(path),'-f','null','-'],check=True,stdout=subprocess.DEVNULL)
  audio.append({'id':id,'segments':len(m['segments']),'decoded':decode})
 report={'methods':len(c['methods']),'units':len(units),'steps':len(ids),'gradedSteps':graded,'audioFiles':len(audio),'allAudioDecodable':decode,'routes':len(c['routes']),'routeStages':[len(r['units']) for r in c['routes']],'forms':len(c['forms']),'assessmentItems':sum(len(f['items']) for f in c['forms']),'contentRevision':c['revision'],'audio':audio,'note':'Schema, graph, text hashes and media checks; not teacher or human listening approval.'}
 (R/'qa/reports/content-report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n');print('CONTENT PASS',len(units),'units',len(ids),'steps',len(audio),'audio')
if __name__=='__main__':check('--decode' in sys.argv)
