"""Regression for the shipped file, using an isolated browser with native storage."""
from pathlib import Path
import json, os, shutil
from playwright.sync_api import sync_playwright
R=Path(__file__).resolve().parents[2]
KEY='between_listening_v2'
CHAPTERS=json.loads((R/'data/chapters.json').read_text())
EDITORIAL=json.loads((R/'data/learning-editorial.json').read_text())
TIMINGS=json.loads((R/'data/timings.json').read_text())
DICTIONARY=json.loads((R/'data/dictionary.json').read_text())
MEANINGS={c['id']:json.loads((R/f"data/meanings/{c['id']}.json").read_text())['paragraphs'] for c in CHAPTERS}
# Fixture chapter: its editor passage is paragraph 0, which also holds the collected word.
MAIN='c04-19';OTHER='c05-18';WORD='sun';LONG_WORD='sets'
MAIN_CHAPTER=next(c for c in CHAPTERS if c['id']==MAIN)
MARK_PARAGRAPH=next(i for i,t in enumerate(TIMINGS[MAIN]['paragraphs']) if t and t['start']<=80<t['end'])
SHORTEST=min(CHAPTERS,key=lambda c:c['duration'])['id']
assert WORD in MAIN_CHAPTER['paragraphs'][0].split() and any(p['paragraph']==0 for p in EDITORIAL[MAIN]['passages'])
with sync_playwright() as p:
 candidates=[os.environ.get('BETWEEN_BROWSER'),shutil.which('chromium'),'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome']
 exe=next((x for x in candidates if x and Path(x).exists()),None)
 browser=p.chromium.launch(**({'executable_path':exe} if exe else {}),args=['--no-sandbox'])
 context=browser.new_context(viewport={'width':1440,'height':1000},accept_downloads=True,reduced_motion='reduce')
 page=context.new_page();errors=[];network=[]
 page.on('pageerror',lambda e:errors.append(str(e)))
 page.on('request',lambda r:network.append(r.url) if r.url.startswith(('http:','https:')) else None)
 url=(R/'index.html').as_uri()
 def route(path):
  page.evaluate('(path)=>location.hash=path', '#/'+path)
  page.wait_for_function('(path)=>location.hash===path',arg='#/'+path)
  page.wait_for_function('(path)=>{const main=document.querySelector("#main");return main?.dataset.location===path && main.getAttribute("aria-busy")==="false";}',arg='#/'+path)
 def seek(position):
  page.locator('#seek').evaluate('(e,position)=>{e.value=position;e.dispatchEvent(new Event("input",{bubbles:true}));}',position)
  page.wait_for_function('(position)=>Math.abs(Number(document.querySelector("#seek").value)-position)<0.1',arg=position)
 def stage(n):
  control=page.locator(f'button[data-stage="{n}"]')
  control.focus();page.keyboard.press('Enter')
  if page.locator('#confirm-read').is_visible():
   assert page.locator('button[data-stage="0"]').get_attribute('aria-current')=='step'
   page.locator('[data-action="confirm-read"]').click()
   assert not page.locator('#confirm-read').is_visible()
  assert control.get_attribute('aria-current')=='step'
  assert page.evaluate('document.activeElement.dataset.stage')==str(n)
 def full_text():
  details=page.locator('.full-transcript')
  if not details.evaluate('e=>e.open'):details.locator('summary').click()
 def sample_range(control):
  start=float(control.get_attribute('data-start'));end=float(control.get_attribute('data-end'))
  assert end>start
  control.click()
  page.wait_for_function("document.querySelector('#play').getAttribute('aria-label')==='暂停'")
  page.wait_for_function('(start)=>Number(document.querySelector("#seek").value)>start+0.3',arg=start)
  page.locator('#play').click()
  assert start<float(page.locator('#seek').input_value())<=end+0.3
 def assert_gloss(selector, expected=True):
  tokens=[token for token in page.locator(selector+' .word-token[data-word="sun"]').all() if token.is_visible()]
  assert tokens,selector
  glosses=[token.locator('rt').inner_text() for token in tokens if token.locator('rt').count()]
  if expected:
   assert glosses and all(x=='已选义' for x in glosses),(selector,glosses)
  else:assert not glosses,selector
 def word_dialog(key):
  assert page.locator('#word-title').inner_text()==key
  details=page.locator('#word-content .dictionary-details')
  if not details.evaluate('e=>e.open'):details.locator('summary').click()
  assert page.locator('#word-content .word-senses').inner_text()=='\n'.join(DICTIONARY[key]['senses'])
  assert page.locator('#word-content .word-definition').inner_text()==DICTIONARY[key]['definition']
 def word_mode():
  if page.locator('#word-mode').get_attribute('aria-pressed')=='false':page.locator('#word-mode').click()
 companion_ranges=0;recommended_played=0;companion_switches=0;synced_paragraphs=0;meaning_paragraphs=0;synced_commute_chapters=0
 page.goto(url);page.wait_for_selector('.landing-hero')
 assert page.locator('main .primary').count()==1
 assert page.evaluate(f"localStorage.getItem('{KEY}')") is None
 assert page.locator('.site-header .site-links').is_hidden() and page.locator('.site-header .realm-switch').is_hidden()
 page.screenshot(path=str(R/'qa/screenshots/landing-desktop.png'),full_page=True)
 page.screenshot(path=str(R/'qa/screenshots/landing-hero.png'))
 assert page.locator('.drawer').count()==3
 page.locator('.drawer').first.hover();assert page.locator('.drawer-body').first.evaluate("e=>getComputedStyle(e).clipPath").startswith('inset(0')
 assert page.evaluate(f"localStorage.getItem('{KEY}')") is None
 page.emulate_media(reduced_motion='reduce')
 assert page.locator('.seal-scene').is_visible()

 page.locator('main .primary').click();page.wait_for_selector('.editor-pick')
 assert json.loads(page.evaluate(f"localStorage.getItem('{KEY}')"))['prefs']=={'realm':'study'}
 page.locator('[data-carousel-go="2"]').press('Enter')
 page.wait_for_function("document.querySelector('[data-carousel-slide=\"2\"]').dataset.active==='true'")
 page.screenshot(path=str(R/'qa/screenshots/landing-journey.png'))
 page.locator('[data-carousel-go="0"]').press('Enter')
 assert page.locator('[data-library-carousel]').count()==1
 assert page.locator('[data-carousel-slide]').count()==5
 assert page.locator('[data-carousel-slide][data-active="true"]').count()==1
 assert page.locator('.chapter-card').count()==0
 assert page.locator('#library-filter').count()==0
 assert page.locator('[data-carousel-slide][data-active="true"] .primary').get_attribute('href')=='#/room/c02-19'
 page.locator('.skip-link').focus();page.keyboard.press('Enter');assert 'main' not in page.url.split('#')[-1]
 page.screenshot(path=str(R/'qa/screenshots/library-desktop.png'),full_page=True)
 page.screenshot(path=str(R/'qa/screenshots/library-hero.png'))
 route('catalog');assert page.locator('.chapter-card').count()==len(CHAPTERS)
 assert page.locator('[data-catalog-view="list"] .chapter-row').count()==len(CHAPTERS)
 assert not page.locator('.catalog-advanced').evaluate('e=>e.open')
 page.locator('.catalog-advanced summary').click()
 true_stories=[c for c in CHAPTERS if c['topic']=='true']
 page.locator('#topic-filter').select_option('true');page.wait_for_timeout(150);assert page.locator('.chapter-card').count()==len(true_stories)
 assert page.locator('#library-filter').bounding_box()['y']>=-2
 page.locator('#difficulty-filter').select_option('lighter');page.wait_for_timeout(150);assert page.locator('.chapter-card').count()==sum(c['difficulty']=='lighter' for c in true_stories)
 route('catalog?difficulty=lighter');assert page.locator('.chapter-card').count()==sum(c['difficulty']=='lighter' for c in CHAPTERS)
 route('catalog?sort=shortest');assert page.locator('.chapter-card').first.get_attribute('href')==f'#/story/{SHORTEST}'
 page.get_by_role('link',name='封面',exact=True).click()
 page.wait_for_selector('[data-catalog-view="covers"]')
 assert page.locator('.chapter-cover').count()==len(CHAPTERS)
 assert page.locator('.chapter-card').first.get_attribute('href')==f'#/story/{SHORTEST}'
 route('catalog');assert page.locator('.chapter-card').count()==len(CHAPTERS)
 page.locator('#length-filter').select_option('short');page.wait_for_timeout(100);assert page.locator('.chapter-card').count()==sum(c['duration']<=300 for c in CHAPTERS)
 page.locator('.trail-card[data-category="c02"]').click();page.wait_for_function("document.querySelector('[data-category=\"c02\"]').getAttribute('aria-current')==='page'")
 short_fiction=[c for c in CHAPTERS if c['collection']=='c02' and c['duration']<=300]
 assert 'length=short' in page.evaluate('location.hash') and page.locator('.chapter-card').count()==len(short_fiction)
 page.locator('#difficulty-filter').select_option('lighter');page.wait_for_timeout(100);assert page.locator('.chapter-card').count()==sum(c['difficulty']=='lighter' for c in short_fiction)
 page.locator('#difficulty-filter').select_option('all');page.wait_for_timeout(100);assert page.locator('.chapter-card').count()==len(short_fiction)
 page.locator('#library-search').fill('手套');page.locator('#library-filter button').click();page.wait_for_timeout(100);assert page.locator('.chapter-card').count()==1
 page.locator('#library-search').fill('not-a-real-story');page.locator('#library-filter button').click();page.wait_for_timeout(100);assert page.locator('.chapter-card').count()==0
 route('catalog?started=yes');assert page.locator('.chapter-card').count()==0
 route('catalog');page.screenshot(path=str(R/'qa/screenshots/catalog-desktop.png'),full_page=True)
 # Every chapter checks real captions, complete source/meaning pairs and native audio across all four stages.
 for n,c in enumerate(CHAPTERS,1):
  route(f"story/{c['id']}");assert page.locator('.story-copy h1').is_visible()
  if n==1:page.screenshot(path=str(R/'qa/screenshots/story-desktop.png'),full_page=True)
  page.locator('.story-copy .primary').click();page.wait_for_selector('.room-layout')
  page.wait_for_function("Number(document.querySelector('#seek').max)>1")
  page.locator('#play').click();page.wait_for_function("document.querySelector('#play').getAttribute('aria-label')==='暂停'")
  page.wait_for_function("Number(document.querySelector('#seek').value)>0.3")
  page.locator('#play').click()
  assert page.locator('.story-summary').inner_text()==EDITORIAL[c['id']]['summary']
  assert 0<len(page.locator('.story-summary').inner_text())<=100
  assert not page.locator('#companion').is_checked()
  assert page.locator('[data-action="reveal"], .transcript, .word-token').count()==0
  page.locator('#companion').check()
  assert page.locator('#companion-panel').is_visible()
  assert page.evaluate('document.activeElement.id')=='companion'
  groups=[]
  for i,g in enumerate(EDITORIAL[c['id']]['groups']):
   group_range=TIMINGS[c['id']]['groups'][i]
   assert group_range,(c['id'],g)
   groups.append({**g,**group_range})
   assert 0<len(g['gist'])<=30
   seek((group_range['start']+group_range['end'])/2)
   assert page.locator('#companion-gist').inner_text()==g['gist']
   companion_ranges+=1
  # Cross one actual playback boundary; the caption must follow timeupdate.
  next_group=groups[1]
  seek(next_group['start']-0.2)
  previous_gist=page.locator('#companion-gist').inner_text()
  page.locator('#play').click()
  page.wait_for_function('(gist)=>document.querySelector("#companion-gist").textContent===gist',arg=next_group['gist'])
  slider=page.locator('#seek')
  displayed=float(slider.input_value())
  assert displayed>=next_group['start']-float(slider.get_attribute('step'))/2,(displayed,next_group)
  assert previous_gist!=next_group['gist']
  page.locator('#play').click();companion_switches+=1
  stage(1)
  assert not page.locator('.full-transcript').evaluate('e=>e.open')
  assert page.locator('.selected-mark').count()==0
  full_text()
  assert page.locator('.full-transcript .paragraph').count()==len(c['paragraphs'])
  assert page.locator('.full-transcript .paragraph-meaning[data-meaning-status="provided"]').count()==len(c['paragraphs'])
  assert page.locator('.full-transcript .paragraph > p[lang="en"]').evaluate_all('(els)=>els.map(e=>e.textContent)')==c['paragraphs']
  assert page.locator('.full-transcript .paragraph-meaning p').evaluate_all('(els)=>els.map(e=>e.textContent)')==MEANINGS[c['id']]
  meaning_paragraphs+=len(c['paragraphs'])
  stage(2)
  assert page.locator('.transcript').is_visible()
  for i,t in enumerate(TIMINGS[c['id']]['paragraphs']):
   if t:
    seek((t['start']+t['end'])/2)
    assert page.locator('.paragraph.is-current').get_attribute('data-paragraph')==str(i),(c['id'],i)
    synced_paragraphs+=1
  stage(3)
  candidates=[item['paragraph'] for item in EDITORIAL[c['id']]['passages']]
  assert candidates,c['id']
  assert page.locator('.passage-choice').count()==len(candidates)
  assert not page.locator('#memorization-original').is_visible()
  assert page.locator('#passage, #draft, [data-action="attempt"]').count()==0
  for i,pindex in enumerate(candidates):
   page.locator(f'[data-action="choose-passage"][data-paragraph="{pindex}"]').click()
   assert page.locator(f'[data-action="choose-passage"][data-paragraph="{pindex}"]').get_attribute('aria-pressed')=='true'
   assert page.evaluate(f"JSON.parse(localStorage.getItem('{KEY}')).sessions['{c['id']}'].passage")==pindex
   assert not page.locator('#memorization-original').is_visible()
   sample_range(page.locator('.recall-tools [data-action="play-range"]'))
   recommended_played+=1
  page.locator('[data-action="next"]').click();assert page.locator('button[data-stage="0"]').get_attribute('aria-current')=='step'
  route(f"commute/{c['id']}")
  sentences=TIMINGS[c['id']]['sentences']
  assert page.locator('#cp-lyrics li').count()==len(sentences)
  middle=len(sentences)//2
  sentence=sentences[middle]
  page.locator('#cp-seek').evaluate('(e,t)=>{e.value=t;e.dispatchEvent(new Event("input",{bubbles:true}));}',(sentence['start']+sentence['end'])/2)
  page.wait_for_function('i=>document.querySelector("#cp-lyrics li.is-current")?.dataset.line===String(i)',arg=middle)
  assert page.locator('#cp-line').text_content()==sentence['text'],c['id']
  synced_commute_chapters+=1
 route('room/c04-19')
 seek(80)
 page.locator('[data-action="forward"]').click();page.wait_for_function("Number(document.querySelector('#seek').value)>89")
 page.locator('[data-action="back"]').click()
 route('room/c05-18');page.wait_for_timeout(300);route('room/c04-19');page.wait_for_function("Number(document.querySelector('#seek').value)>79")
 page.locator('.player-tools summary').click()
 assert page.locator('[data-action="speed"]').evaluate_all('els=>els.map(e=>e.dataset.rate)')==['0.7','0.8','0.9','1','1.1','1.2','1.3']
 page.locator('[data-action="speed"][data-rate="1.2"]').click();page.wait_for_function("document.querySelector('[data-rate=\"1.2\"]').getAttribute('aria-pressed')==='true'")
 assert page.locator('#speed-now').inner_text()=='1.2×'
 page.locator('.player-tools summary').click()
 assert page.locator('#loop').get_attribute('aria-pressed')=='true'  # 整篇循环默认开启
 page.locator('#loop').click();assert page.locator('#loop').get_attribute('aria-pressed')=='false'
 assert page.locator('#loop-tip').inner_text()=='循环关闭' and page.locator('#loop-tip').is_visible()
 page.locator('#loop').click();assert page.locator('#loop').get_attribute('aria-pressed')=='true'
 assert page.locator('#loop-tip').inner_text()=='循环开启' and page.locator('#loop-tip').is_visible()
 assert page.locator('[data-action="reveal"]').count()==0
 page.locator('#companion').check();assert page.locator('#companion-panel').is_visible()
 page.locator('#mark-current').click();assert page.locator('#mark-current').get_attribute('aria-pressed')=='true'
 assert page.evaluate('document.activeElement.id')=='mark-current'
 page.locator('#mark-current').click();assert page.locator('#mark-current').get_attribute('aria-pressed')=='false'
 page.locator('#mark-current').click()
 page.reload();page.wait_for_selector('#mark-current')
 assert page.locator('#companion').is_checked()
 assert page.locator('#mark-current').get_attribute('aria-pressed')=='true'
 assert page.locator('.marks-list .mark-row').count()==1
 page.screenshot(path=str(R/'qa/screenshots/companion-desktop.png'),full_page=True)

 stage(1);full_text();assert page.locator('.full-transcript .paragraph').count()==len(MAIN_CHAPTER['paragraphs'])
 page.locator('#note').evaluate("el => el.closest('details').open = true");page.locator('#note').fill('A sun, a personal note <script>never executed</script>')
 page.locator('.full-transcript [data-action="collect"]').first.click()
 assert page.locator('.marks-list .mark-row').count()==1
 page.locator('[data-action="select-mark"]').first.click()
 page.wait_for_selector(f'.selected-mark .paragraph[data-paragraph="{MARK_PARAGRAPH}"]')
 assert page.locator('.selected-mark .paragraph-meaning[data-meaning-status="provided"]').count()==1
 page.wait_for_function("document.querySelector('#play').getAttribute('aria-label')==='暂停'")
 page.locator('#play').click()
 word=page.locator('.full-transcript .word-token[data-word="sun"]').first
 word_mode();word.click();word_dialog('sun')
 page.locator('#word-sense').select_option('0');page.locator('[data-action="toggle-word"]').click()
 word_dialog('sun')
 page.screenshot(path=str(R/'qa/screenshots/word-dialog.png'))
 page.get_by_role('button',name='关闭释义').click()
 assert_gloss('.full-transcript')
 assert page.locator('.word-token[data-word="sun"] rt').first.evaluate('e=>getComputedStyle(e.parentElement).rubyPosition')=='under'
 timed=TIMINGS['c04-19']['paragraphs']
 shortest=min(((i,t) for i,t in enumerate(timed) if t),key=lambda x:x[1]['end']-x[1]['start'])
 page.locator(f'.full-transcript .paragraph[data-paragraph="{shortest[0]}"] [data-action="play-range"]').click()
 page.wait_for_function("document.querySelector('#play').getAttribute('aria-label')==='暂停'")
 page.wait_for_function("document.querySelector('#play').getAttribute('aria-label')==='播放'",timeout=15000)
 assert abs(float(page.locator('#seek').input_value())-shortest[1]['end'])<.3

 stage(2);assert page.locator('.transcript').is_visible()
 assert_gloss('.transcript')
 assert page.locator('#show-transcript').count()==0
 page.reload();page.wait_for_selector('.transcript');assert page.locator('.transcript').is_visible()
 seek(80)
 assert page.locator('.paragraph.is-current').count()==1
 assert page.locator('#resolve-current').is_visible()
 page.locator('#resolve-current').click();assert not page.locator('#resolve-current').is_visible()
 assert page.locator('.paragraph.is-marked').count()==0
 stage(1);assert page.locator('.marks-list .mark-row').count()==0
 stage(0);assert page.locator('#mark-current').get_attribute('aria-pressed')=='false'
 page.reload();page.wait_for_selector('#mark-current');assert page.locator('.marks-list .mark-row').count()==0
 # Explicit historical fixture in this isolated native-storage context; these are not new UI actions.
 history=page.evaluate(f"JSON.parse(localStorage.getItem('{KEY}'))")
 history['sessions']['c04-19']['drafts']['0']={'first':'A sun, my first attempt','current':'A sun, my second attempt'}
 page.evaluate('({key,state})=>localStorage.setItem(key,JSON.stringify(state))',{'key':KEY,'state':history})
 page.reload();page.wait_for_selector('#mark-current')
 stage(3);page.locator('[data-action="choose-passage"][data-paragraph="0"]').click()
 assert page.locator('#passage, #draft, [data-action="attempt"]').count()==0
 assert not page.locator('#memorization-original').is_visible()
 page.locator('[data-action="reveal"]').click();assert_gloss('.memorization-original blockquote')
 state=page.evaluate(f"JSON.parse(localStorage.getItem('{KEY}'))")
 assert state['sessions']['c04-19']['drafts']['0']['first']=='A sun, my first attempt'
 assert any(e['type']=='mark-add' and e['stage']==0 for e in state['sessions']['c04-19']['events'])
 assert any(e['type']=='mark-remove' and e['stage']==2 for e in state['sessions']['c04-19']['events'])
 page.reload();page.wait_for_selector('.recall-content')
 state=page.evaluate(f"JSON.parse(localStorage.getItem('{KEY}'))")
 assert state['sessions']['c04-19']['drafts']['0']==history['sessions']['c04-19']['drafts']['0']
 assert 'personal note' in state['sessions']['c04-19']['note']
 assert any(x['word']=='sun' and x['paragraph']==0 for x in page.evaluate(f"JSON.parse(localStorage.getItem('{KEY}')).wordContexts"))
 page.locator('.recall-content .first-attempt summary').click()
 assert 'A sun, my first attempt' in page.locator('.recall-content .first-attempt').inner_text()
 assert page.locator('.recall-content .first-attempt .word-token, .recall-content .first-attempt rt').count()==0
 page.locator('[data-action="focus"]').click();assert not page.locator('.site-header').is_visible()
 page.locator('[data-action="focus"]').click()
 stage(0);page.locator('#play').click()
 route('library');assert page.locator('#play').get_attribute('aria-label')=='暂停'
 route('notebook');assert page.locator('.clipping').count()==1
 assert_gloss('.clipping')
 assert page.locator('#play').get_attribute('aria-label')=='暂停'
 # The study player floats on other pages, drags, returns to its room, and keeps playing across 行舟.
 dock=page.locator('#player');assert dock.is_visible() and dock.get_attribute('data-origin')=='study'
 assert page.locator('#player-return').get_attribute('href').startswith('#/room/')
 grip=page.locator('#player #elapsed').bounding_box();before=dock.bounding_box()
 page.mouse.move(grip['x']+4,grip['y']+4);page.mouse.down();page.mouse.move(200,220,steps=6);page.mouse.up()
 assert abs(dock.bounding_box()['x']-(200-(grip['x']+4-before['x'])))<3,(dock.bounding_box(),grip,before)
 assert not page.locator('#volume').is_visible()
 page.locator('#volume-toggle').click();assert page.locator('#volume').is_visible()
 page.locator('#volume').evaluate('e=>{e.value="0.4";e.dispatchEvent(new Event("input",{bubbles:true}))}');assert page.locator('#volume').input_value()=='0.4'
 page.locator('#mute').click();assert page.locator('#mute').get_attribute('aria-pressed')=='true'
 page.locator('#mute').click();assert page.locator('#mute').get_attribute('aria-pressed')=='false'
 page.locator('main h1').click();assert not page.locator('#volume').is_visible()
 # Collapsing turns the study bar into a rolled memorial; one click unrolls it again.
 page.locator('#dock-collapse').click();assert page.locator('#dock-token .token-scroll').is_visible() and not page.locator('#seek').is_visible()
 assert dock.bounding_box()['width']<160
 page.locator('#dock-token').click();assert page.locator('#seek').is_visible() and not page.locator('#dock-token').is_visible()
 route('commute');assert dock.is_visible() and page.locator('#play').get_attribute('aria-label')=='暂停'
 assert dock.get_attribute('data-origin')=='study' and page.locator('#player-return').get_attribute('href').startswith('#/room/')
 route('notebook');assert dock.is_visible()
 page.locator('#play').click()
 with page.expect_download() as downloaded:page.locator('[data-action="export-notes"]').click()
 assert downloaded.value.suggested_filename=='between-notes.txt'
 route('notebook?view=notes');assert 'personal note' in page.locator('.saved-notes').inner_text()
 assert_gloss('.saved-notes',False)
 assert page.locator('.saved-notes script').count()==0
 route('notebook?view=attempts');assert 'my first attempt' in page.locator('.attempt-list').inner_text()
 assert 'my second attempt' in page.locator('.attempt-list').inner_text()
 assert_gloss('.attempt-columns section:first-child',False)
 assert_gloss('.attempt-columns section:last-child',False)
 page.locator('.attempt-card details summary').click();assert_gloss('.attempt-card details')
 page.screenshot(path=str(R/'qa/screenshots/attempts-desktop.png'),full_page=True)
 route('about')
 assert page.get_by_text(f'当前收录 {len(CHAPTERS)} 篇项目编写的稿件',exact=False).is_visible()
 with page.expect_download() as downloaded:page.locator('[data-action="export"]').click()
 backup=json.loads(Path(downloaded.value.path()).read_text())
 original=page.evaluate(f"localStorage.getItem('{KEY}')")
 invalid=[]
 def invalid_backup(field,value,message):
  candidate=json.loads(json.dumps(backup))
  if field=='words':candidate[field]=value
  else:candidate['sessions']['c04-19'][field]=value
  invalid.append((candidate,message))
 invalid.append(({'version':0},'备份格式不正确'))
 invalid_backup('companion','yes','听读选项无效')
 invalid_backup('showTranscript',1,'听读选项无效')
 invalid_backup('marks',[{'start':-1,'end':80,'paragraph':2}],'标记时间无效')
 invalid_backup('marks',[{'start':80,'end':80,'paragraph':2}],'标记时间无效')
 invalid_backup('marks',[{'start':79,'end':81,'paragraph':len(MAIN_CHAPTER['paragraphs'])}],'标记时间无效')
 invalid_backup('marks',[{'start':79,'end':81,'paragraph':2}]*2,'标记时间无效')
 invalid_backup('words',['sun','sun'],'生词记录无效')
 invalid_backup('words',['<script>'],'生词记录无效')
 for candidate,message in invalid:
  page.locator('#toast').evaluate('e=>e.hidden=true')
  page.locator('#import-file').set_input_files({'name':'broken.json','mimeType':'application/json','buffer':json.dumps(candidate).encode()})
  page.wait_for_function('()=>!document.querySelector("#toast").hidden')
  assert page.locator('#toast').inner_text()==message
  assert not page.locator('#confirm-import').is_visible()
  assert page.evaluate(f"localStorage.getItem('{KEY}')")==original
 payload=json.dumps(backup).encode()
 page.locator('#import-file').set_input_files({'name':'backup.json','mimeType':'application/json','buffer':payload})
 page.wait_for_selector('#confirm-import[open]');page.keyboard.press('Escape')
 assert page.evaluate(f"localStorage.getItem('{KEY}')")==original
 page.locator('#import-file').set_input_files({'name':'backup.json','mimeType':'application/json','buffer':payload})
 page.wait_for_selector('#confirm-import[open]');page.locator('[data-action="cancel-import"]').click()
 assert page.evaluate(f"localStorage.getItem('{KEY}')")==original
 page.locator('#import-file').set_input_files({'name':'backup.json','mimeType':'application/json','buffer':payload})
 page.wait_for_selector('#confirm-import[open]')
 page.locator('[data-action="confirm-import"]').click();assert not page.locator('#confirm-import').is_visible()
 restored=page.evaluate(f"JSON.parse(localStorage.getItem('{KEY}'))")
 assert restored['words']==backup['words']
 assert restored['wordContexts']==backup['wordContexts']
 assert restored['sessions']['c04-19']['companion']==backup['sessions']['c04-19']['companion']
 assert restored['sessions']['c04-19']['marks']==backup['sessions']['c04-19']['marks']
 assert restored['sessions']['c04-19']['drafts']==backup['sessions']['c04-19']['drafts']
 page.locator('#toast').wait_for(state='hidden')
 route('room/c04-19');stage(1)
 assert page.locator('[data-action="next"]').bounding_box()['y']+page.locator('[data-action="next"]').bounding_box()['height'] < page.locator('#player').bounding_box()['y']
 page.screenshot(path=str(R/'qa/screenshots/room-desktop.png'),full_page=True)
 route('notebook');page.screenshot(path=str(R/'qa/screenshots/notebook-desktop.png'),full_page=True)
 route('about');page.screenshot(path=str(R/'qa/screenshots/about-desktop.png'),full_page=True)
 # Real narrow layouts, each practice stage and dictionaries, with keyboard controls.
 for width in [320,390,768]:
  page.set_viewport_size({'width':width,'height':844})
  for path in ['', 'ui', 'library','catalog','story/c05-18','room/c04-19','notebook','notebook?view=attempts','about']:
   route(path);assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),(width,path)
   if width==390:page.screenshot(path=str(R/f'qa/screenshots/{path.split("/")[0].replace('?view=','-')}-mobile.png'),full_page=True)
  route('room/c04-19')
  for n in range(4):
   stage(n)
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),(width,'stage',n)
   assert page.locator('main .primary').count()==1
   if n==0:
    toggle=page.locator('#companion')
    toggle.focus();page.keyboard.press('Space')
    assert page.evaluate('document.activeElement.id')=='companion'
    page.keyboard.press('Space')
   if n in [1,2,3]:
    if n==1:full_text()
    if n==3:page.locator('[data-action="reveal"]').click()
    assert_gloss('.room-content')
    token=page.locator('.room-content .word-token[data-word="sun"]').first
    word_mode();token.focus();page.keyboard.press('Enter');word_dialog('sun')
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),(width,'word-dialog',n)
    assert page.locator('#word-dialog').evaluate('(e)=>e.getBoundingClientRect().right<=innerWidth && e.getBoundingClientRect().left>=0')
    page.keyboard.press('Escape')
    page.wait_for_function('document.activeElement.dataset.word==="sun"')
   if width==390:page.screenshot(path=str(R/f'qa/screenshots/room-stage-{n}-mobile.png'),full_page=True)
  stage(1)
  full_text()
  word_mode();page.locator(f'.word-token[data-word="{LONG_WORD}"]').first.click();word_dialog(LONG_WORD)
  assert page.locator('#word-dialog').evaluate('e=>e.scrollWidth<=e.clientWidth'),(width,'long dictionary entry')
  page.keyboard.press('Escape')
  page.locator('.room-tools').evaluate('e=>e.open=true')
  page.locator('[data-action="vocabulary"]').click()
  assert page.locator('#vocabulary-content [data-word="sun"]').is_visible()
  assert page.locator('#vocabulary-dialog').evaluate('e=>e.scrollWidth<=e.clientWidth'),(width,'vocabulary')
  page.keyboard.press('Escape')
 route('ui');page.locator('[data-action="open-ui-dialog"]').click()
 assert page.get_by_role('dialog',name='暂停一下，再回来。').is_visible()
 page.keyboard.press('Escape');assert not page.locator('#ui-dialog').is_visible()
 page.screenshot(path=str(R/'qa/screenshots/ui-mobile.png'),full_page=True)
 page.emulate_media(reduced_motion='reduce');route('library')
 assert page.locator('[data-carousel-slide="0"] .pick-seal').evaluate("e=>getComputedStyle(e).animationName")=='none'
 page.emulate_media(reduced_motion='reduce')
 # Removing a saved word removes every inline gloss, including retained prose.
 route('room/c04-19');stage(1)
 full_text()
 page.locator('.room-tools').evaluate('e=>e.open=true')
 page.locator('[data-action="vocabulary"]').focus();page.keyboard.press('Enter')
 page.locator('#vocabulary-content [data-word="sun"]').focus();page.keyboard.press('Enter')
 page.locator('[data-action="toggle-word"]').click()
 assert page.locator('[data-action="toggle-word"]').inner_text()=='收录生词'
 page.keyboard.press('Escape')
 assert page.locator('#vocabulary-dialog').is_visible()
 page.wait_for_function('document.activeElement.closest("#vocabulary-dialog")!==null && document.activeElement.textContent==="关闭生词本"')
 page.keyboard.press('Escape')
 page.wait_for_function('document.activeElement.dataset.action==="vocabulary"')
 for path,selector in [('room/c04-19','.room-content'),('room/c04-19?passage=0','.room-content'),('notebook','.clipping'),('notebook?view=attempts','.attempt-list'),('notebook?view=notes','.saved-notes')]:
  route(path)
  assert page.locator(selector+' .word-token[data-word="sun"]').count()>0,path
  assert page.locator(selector+' .word-token[data-word="sun"] rt').count()==0,path
 page.reload();page.wait_for_selector('main h1')
 assert page.evaluate(f"JSON.parse(localStorage.getItem('{KEY}')).words")==[]
 assert page.evaluate(f"JSON.parse(localStorage.getItem('{KEY}')).wordContexts")==[]
 route('missing');assert '小路' in page.locator('h1').inner_text()
 # New context proves migration while leaving both historic keys intact.
 migration=browser.new_context();m= migration.new_page()
 old=json.dumps({'version':1,'stage':2,'position':52,'note':'old note'})
 m.add_init_script(f"localStorage.setItem('between_listening_v1',{json.dumps(old)});localStorage.setItem('between_multipath_v03','legacy');")
 # Version 1 had one record; migration assigns it to the first catalog entry.
 m.goto(url+f"#/room/{CHAPTERS[0]['id']}");m.wait_for_selector('.room-layout')
 assert m.locator('button[data-stage="2"]').get_attribute('aria-current')=='step'
 m.locator('button[data-stage="1"]').click()
 if m.locator('#confirm-read').is_visible():m.locator('[data-action="confirm-read"]').click()
 m.wait_for_selector('#note', state='attached')
 assert m.locator('#note').input_value()=='old note'
 assert m.evaluate("localStorage.getItem('between_multipath_v03')")=='legacy'
 m.add_init_script(f"localStorage.setItem('{KEY}','broken')")
 m.reload();m.wait_for_selector('.room-layout')
 m.locator('button[data-stage="1"]').click()
 m.wait_for_selector('#confirm-read[open]');m.locator('[data-action="confirm-read"]').click()
 m.wait_for_selector('#note', state='attached');m.locator('#note').evaluate("el => el.closest('details').open = true");m.locator('#note').fill('temporary')
 assert m.evaluate(f"localStorage.getItem('{KEY}')")=='broken'
 assert m.locator('#storage-warning').is_visible()
 assert not errors,errors
 assert not network,network
 assert meaning_paragraphs==sum(len(c['paragraphs']) for c in CHAPTERS)
 assert companion_ranges==sum(len(EDITORIAL[c['id']]['groups']) for c in CHAPTERS)
 assert synced_paragraphs==sum(t is not None for c in CHAPTERS for t in TIMINGS[c['id']]['paragraphs'])
 (R/'qa/reports/browser-report.json').write_text(json.dumps({'nativeFile':True,'chaptersPlayed':len(CHAPTERS),'stagePaths':len(CHAPTERS)*4,'routes':9,'landingCreatesNoSession':True,'scrollJourney':True,'reducedMotion':True,'componentDialog':True,'catalogFilters':True,'notebookViews':3,'viewports':[320,390,768,1440],'practiceStagesAtEachViewport':4,'keyboardStageAndDialogFocus':True,'nativeStorage':True,'historicalFirstAttemptFixturePreserved':True,'summariesWithin100Chars':len(CHAPTERS),'companionCaptionsWithin30Chars':companion_ranges,'companionRangesChecked':companion_ranges,'actualCompanionTransitions':companion_switches,'marksSharedAndRestored':True,'contextGlossSurfaces':['full-transcript','repeat','memorization','clips','originalInAttempts'],'personalTextHasNoInferredGloss':True,'vocabularyRemovalPropagates':True,'fullDictionarySenses':True,'recommendedPassagesPlayed':recommended_played,'rangeAutoStop':True,'completeSourceMeaningPairsChecked':meaning_paragraphs,'syncedParagraphs':synced_paragraphs,'commuteSentenceChaptersChecked':synced_commute_chapters,'invalidImportsRejected':len(invalid),'importCancelButtonsAndEscape':True,'importsValidatedAndConfirmed':True,'legacyMigration':True,'runtimeNetworkRequests':network,'errors':errors,'realDeviceApproved':False,'humanListeningApproved':False},indent=2)+'\n')
 browser.close()
print(f'PASS: {len(CHAPTERS)} local audio files, {len(CHAPTERS)*4} stage paths, {companion_ranges} companion ranges, {recommended_played} memorization audio samples, {meaning_paragraphs} full meanings, {synced_paragraphs} synchronized paragraphs, historical fixtures, vocabulary, protected imports, offline and responsive checks.')
