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
with sync_playwright() as p:
 candidates=[os.environ.get('BETWEEN_BROWSER'),shutil.which('chromium'),'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome']
 exe=next((x for x in candidates if x and Path(x).exists()),None)
 browser=p.chromium.launch(**({'executable_path':exe} if exe else {}),args=['--no-sandbox'])
 context=browser.new_context(viewport={'width':1440,'height':1000},accept_downloads=True)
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
  control=page.locator(f'[data-stage="{n}"]')
  control.focus();page.keyboard.press('Enter')
  assert control.get_attribute('aria-current')=='step'
  assert page.evaluate('document.activeElement.dataset.stage')==str(n)
 def sample_range(control):
  start=float(control.get_attribute('data-start'));end=float(control.get_attribute('data-end'))
  assert end>start
  control.click()
  page.wait_for_function("document.querySelector('#play').textContent==='暂停'")
  page.wait_for_function('(start)=>Number(document.querySelector("#seek").value)>start+0.3',arg=start)
  page.locator('#play').click()
  assert start<float(page.locator('#seek').input_value())<=end+0.3
 def assert_gloss(selector):
  tokens=[token for token in page.locator(selector+' .word-token[data-word="book"]').all() if token.is_visible()]
  assert tokens,selector
  for token in tokens:
   assert token.locator('rt').inner_text()==DICTIONARY['book']['short'],selector
 def word_dialog(key):
  assert page.locator('#word-title').inner_text()==key
  assert page.locator('#word-content .word-senses').inner_text()=='\n'.join(DICTIONARY[key]['senses'])
  page.locator('#word-content details summary').click()
  assert page.locator('#word-content details p').inner_text()==DICTIONARY[key]['definition']
 groups_played=0;recommended_played=0;companion_switches=0;synced_paragraphs=0;synced_groups=0
 page.goto(url);page.wait_for_selector('.landing-hero')
 assert page.locator('main .primary').count()==1
 assert page.evaluate(f"localStorage.getItem('{KEY}')") is None
 assert page.locator('.site-header nav').is_hidden()
 page.screenshot(path=str(R/'qa/screenshots/landing-desktop.png'),full_page=True)
 page.screenshot(path=str(R/'qa/screenshots/landing-hero.png'))
 page.locator('[data-landing-scroll]').click()
 page.wait_for_function("scrollY > 300")
 page.locator('[data-journey-go="1"]').click()
 page.wait_for_function("document.querySelector('.journey-object').dataset.scene==='1'")
 page.locator('[data-journey-go="3"]').click()
 page.wait_for_function("document.querySelector('.journey-object').dataset.scene==='3'")
 page.locator('[data-landing-reveal]').click();assert page.locator('.memory-original').is_visible()
 assert page.evaluate(f"localStorage.getItem('{KEY}')") is None
 page.screenshot(path=str(R/'qa/screenshots/landing-journey.png'))
 page.emulate_media(reduced_motion='reduce')
 assert page.locator('.portal-frame').evaluate("e=>getComputedStyle(e).transform")=='none'
 page.emulate_media(reduced_motion='no-preference')

 page.locator('main .primary').click();page.wait_for_selector('.chapter-card')
 assert page.locator('.chapter-card').count()==len(CHAPTERS)
 page.locator('.skip-link').focus();page.keyboard.press('Enter');assert 'main' not in page.url.split('#')[-1]
 page.screenshot(path=str(R/'qa/screenshots/library-desktop.png'),full_page=True)
 page.screenshot(path=str(R/'qa/screenshots/library-hero.png'))
 page.locator('#topic-filter').select_option('love');page.wait_for_timeout(150);assert page.locator('.chapter-card').count()==1
 assert page.locator('#library-filter').bounding_box()['y']>=-2
 page.locator('#difficulty-filter').select_option('lighter');page.wait_for_timeout(150);assert page.locator('.chapter-card').count()==0
 route('library?difficulty=lighter');assert page.locator('.chapter-card').count()==1
 route('library?sort=shortest');assert page.locator('.chapter-card').first.get_attribute('href')=='#/story/wilde-3'

 route('catalog');assert page.locator('.chapter-card').count()==len(CHAPTERS)
 page.locator('#collection-filter').select_option('wilde');page.wait_for_timeout(100);assert page.locator('.chapter-card').count()==5
 page.locator('#length-filter').select_option('short');page.wait_for_timeout(100);assert page.locator('.chapter-card').count()==2
 page.locator('#library-search').fill('巨人');page.locator('#library-filter button').click();page.wait_for_timeout(100);assert page.locator('.chapter-card').count()==1
 page.locator('#library-search').fill('not-a-real-story');page.locator('#library-filter button').click();page.wait_for_timeout(100);assert page.locator('.chapter-card').count()==0
 route('catalog?started=yes');assert page.locator('.chapter-card').count()==0
 route('catalog');page.screenshot(path=str(R/'qa/screenshots/catalog-desktop.png'),full_page=True)
 # Every chapter uses its own editorial groups and native audio, across all stages.
 for n,c in enumerate(CHAPTERS,1):
  route(f"story/{c['id']}");assert page.locator('.story-copy h1').is_visible()
  if n==1:page.screenshot(path=str(R/'qa/screenshots/story-desktop.png'),full_page=True)
  page.locator('.story-copy .primary').click();page.wait_for_selector('#note')
  page.wait_for_function("Number(document.querySelector('#seek').max)>1")
  page.locator('#play').click();page.wait_for_function("document.querySelector('#play').textContent==='暂停'")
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
  # Cross one actual playback boundary; the caption must follow timeupdate.
  next_group=groups[1]
  seek(next_group['start']-0.2)
  previous_gist=page.locator('#companion-gist').inner_text()
  page.locator('#play').click()
  page.wait_for_function('(gist)=>document.querySelector("#companion-gist").textContent===gist',arg=next_group['gist'])
  assert float(page.locator('#seek').input_value())>=next_group['start']
  assert previous_gist!=next_group['gist']
  page.locator('#play').click();companion_switches+=1
  stage(1)
  assert page.locator('.study-group').count()==len(groups)
  assert page.locator('.paragraph').count()==len(c['paragraphs'])
  for i,g in enumerate(groups):
   control=page.locator('.study-group').nth(i).locator('header [data-action="play-range"]')
   assert float(control.get_attribute('data-start'))==g['start']
   assert float(control.get_attribute('data-end'))==g['end']
   sample_range(control);groups_played+=1
  stage(2)
  assert page.locator('.transcript').is_visible()
  for i,g in enumerate(groups):
   seek((g['start']+g['end'])/2)
   assert page.locator('.transcript-group.is-current-group').get_attribute('data-group')==str(i),(c['id'],i)
   synced_groups+=1
  for i,t in enumerate(TIMINGS[c['id']]['paragraphs']):
   if t:
    seek((t['start']+t['end'])/2)
    assert page.locator('.paragraph.is-current').get_attribute('data-paragraph')==str(i),(c['id'],i)
    synced_paragraphs+=1
  stage(3)
  candidates=[i for i,text in enumerate(c['paragraphs']) if 30<=len(text.split())<=80 and TIMINGS[c['id']]['paragraphs'][i]][:3]
  assert candidates,c['id']
  assert page.locator('.recall-content details .mark-row').count()==len(candidates)
  for i,pindex in enumerate(candidates):
   row=page.locator('.recall-content details .mark-row').nth(i)
   row.locator('[data-action="choose-passage"]').click()
   assert page.locator('#passage').input_value()==str(pindex)
   sample_range(page.locator('.recall-content details .mark-row').nth(i).locator('[data-action="play-range"]'))
   recommended_played+=1
  page.locator('[data-action="next"]').click();assert page.locator('[data-stage="0"]').get_attribute('aria-current')=='step'
 route('room/alice-1')
 seek(80)
 page.locator('[data-action="forward"]').click();page.wait_for_function("Number(document.querySelector('#seek').value)>89")
 page.locator('[data-action="back"]').click()
 route('room/alice-2');page.wait_for_timeout(300);route('room/alice-1');page.wait_for_function("Number(document.querySelector('#seek').value)>79")
 page.locator('#speed').select_option('1.25')
 page.locator('#loop').click();assert page.locator('#loop').get_attribute('aria-pressed')=='true'
 page.locator('#note').fill('A book, a personal note <script>never executed</script>')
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

 page.locator('[data-stage="1"]').click();assert page.locator('.paragraph').count()==30
 page.locator('[data-action="collect"]').first.click()
 assert page.locator('.marks-list .mark-row').count()==1
 assert page.locator('.paragraph.is-marked[data-paragraph="2"]').is_visible()
 word=page.locator('.word-token[data-word="book"]').first
 word.click();page.locator('[data-action="toggle-word"]').click()
 word_dialog('book')
 page.screenshot(path=str(R/'qa/screenshots/word-dialog.png'))
 page.get_by_role('button',name='关闭释义').click()
 assert_gloss('.study-group')
 assert page.locator('.word-token[data-word="book"] rt').first.evaluate('e=>getComputedStyle(e.parentElement).rubyPosition')=='under'
 timed=TIMINGS['alice-1']['paragraphs']
 shortest=min(((i,t) for i,t in enumerate(timed) if t),key=lambda x:x[1]['end']-x[1]['start'])
 page.locator(f'.paragraph[data-paragraph="{shortest[0]}"] [data-action="play-range"]').click()
 page.wait_for_function("document.querySelector('#play').textContent==='暂停'")
 page.wait_for_function("document.querySelector('#play').textContent==='播放'",timeout=15000)
 assert abs(float(page.locator('#seek').input_value())-shortest[1]['end'])<.3

 page.locator('[data-stage="2"]').click();assert page.locator('.transcript').is_visible()
 assert_gloss('.transcript')
 page.locator('#show-transcript').uncheck();assert not page.locator('.transcript').is_visible()
 assert page.evaluate('document.activeElement.id')=='show-transcript'
 page.reload();page.wait_for_selector('#show-transcript');assert not page.locator('#show-transcript').is_checked()
 assert not page.locator('.transcript').is_visible()
 page.locator('#show-transcript').check();assert page.locator('.transcript').is_visible()
 seek(80)
 assert page.locator('.paragraph.is-current').count()==1
 assert page.locator('.marks-list .mark-row').count()==1
 page.locator('[data-action="remove-mark"]').first.click();assert page.locator('.marks-list .mark-row').count()==0
 assert page.locator('.paragraph.is-marked').count()==0
 page.locator('#mark-current').click();assert page.locator('.marks-list .mark-row').count()==1
 page.locator('[data-stage="1"]').click();assert page.locator('.marks-list .mark-row').count()==1
 page.locator('[data-stage="0"]').click();assert page.locator('#mark-current').get_attribute('aria-pressed')=='true'
 page.locator('#mark-current').click();assert page.locator('.marks-list .mark-row').count()==0
 page.reload();page.wait_for_selector('#mark-current');assert page.locator('.marks-list .mark-row').count()==0
 page.locator('[data-stage="3"]').click();page.locator('#passage').select_option('0')
 assert_gloss('.recall-content blockquote')
 page.locator('#draft').fill('A book, my first attempt')
 page.locator('[data-action="attempt"]').click();page.locator('#draft').fill('A book, my second attempt')
 page.locator('[data-action="attempt"]').click()
 state=page.evaluate(f"JSON.parse(localStorage.getItem('{KEY}'))")
 assert state['sessions']['alice-1']['drafts']['0']['first']=='A book, my first attempt'
 assert any(e['type']=='mark-add' and e['stage']==0 for e in state['sessions']['alice-1']['events'])
 assert any(e['type']=='mark-add' and e['stage']==2 for e in state['sessions']['alice-1']['events'])
 page.reload();page.wait_for_selector('#draft');assert page.locator('#draft').input_value()=='A book, my second attempt'
 assert 'personal note' in page.locator('#note').input_value()
 assert 'book' in page.evaluate(f"JSON.parse(localStorage.getItem('{KEY}')).words")
 page.locator('.recall-content details:last-child summary').click()
 assert_gloss('.recall-content details:last-child')
 page.locator('[data-action="focus"]').click();assert not page.locator('.site-header').is_visible()
 page.locator('[data-action="focus"]').click()
 page.locator('[data-stage="0"]').click();page.locator('#play').click()
 route('');assert page.locator('#play').get_attribute('aria-label')=='暂停'
 page.locator('[data-journey-go="1"]').click()
 page.wait_for_function('document.querySelector(".journey-object").dataset.scene==="1"')
 assert_gloss('.journey-excerpt')
 route('notebook');assert page.locator('.clipping').count()==1
 assert_gloss('.clipping')
 assert page.locator('#play').get_attribute('aria-label')=='暂停'
 page.locator('#play').click()
 with page.expect_download() as downloaded:page.locator('[data-action="export-notes"]').click()
 assert downloaded.value.suggested_filename=='between-notes.txt'
 route('notebook?view=notes');assert 'personal note' in page.locator('.saved-notes').inner_text()
 assert_gloss('.saved-notes')
 assert page.locator('.saved-notes script').count()==0
 route('notebook?view=attempts');assert 'my first attempt' in page.locator('.attempt-list').inner_text()
 assert 'my second attempt' in page.locator('.attempt-list').inner_text()
 assert_gloss('.attempt-columns section:first-child')
 assert_gloss('.attempt-columns section:last-child')
 page.locator('.attempt-card details summary').click();assert_gloss('.attempt-card details')
 page.screenshot(path=str(R/'qa/screenshots/attempts-desktop.png'),full_page=True)
 route('about')
 with page.expect_download() as downloaded:page.locator('[data-action="export"]').click()
 backup=json.loads(Path(downloaded.value.path()).read_text())
 original=page.evaluate(f"localStorage.getItem('{KEY}')")
 invalid=[]
 def invalid_backup(field,value,message):
  candidate=json.loads(json.dumps(backup))
  if field=='words':candidate[field]=value
  else:candidate['sessions']['alice-1'][field]=value
  invalid.append((candidate,message))
 invalid.append(({'version':0},'备份格式不正确'))
 invalid_backup('companion','yes','听读选项无效')
 invalid_backup('showTranscript',1,'听读选项无效')
 invalid_backup('marks',[{'start':-1,'end':80,'paragraph':2}],'标记时间无效')
 invalid_backup('marks',[{'start':80,'end':80,'paragraph':2}],'标记时间无效')
 invalid_backup('marks',[{'start':79,'end':81,'paragraph':len(CHAPTERS[0]['paragraphs'])}],'标记时间无效')
 invalid_backup('marks',[{'start':79,'end':81,'paragraph':2}]*2,'标记时间无效')
 invalid_backup('words',['book','book'],'生词记录无效')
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
 assert restored['sessions']['alice-1']['companion']==backup['sessions']['alice-1']['companion']
 assert restored['sessions']['alice-1']['marks']==backup['sessions']['alice-1']['marks']
 assert restored['sessions']['alice-1']['drafts']==backup['sessions']['alice-1']['drafts']
 page.locator('#toast').wait_for(state='hidden')
 route('room/alice-1');page.locator('[data-stage="1"]').click()
 assert page.locator('[data-action="next"]').bounding_box()['y']+page.locator('[data-action="next"]').bounding_box()['height'] < page.locator('#player').bounding_box()['y']
 page.screenshot(path=str(R/'qa/screenshots/room-desktop.png'),full_page=True)
 route('notebook');page.screenshot(path=str(R/'qa/screenshots/notebook-desktop.png'),full_page=True)
 route('about');page.screenshot(path=str(R/'qa/screenshots/about-desktop.png'),full_page=True)
 # Real narrow layouts, each practice stage and dictionaries, with keyboard controls.
 for width in [320,390,768]:
  page.set_viewport_size({'width':width,'height':844})
  for path in ['', 'ui', 'library','catalog','story/wilde-2','room/alice-1','notebook','notebook?view=attempts','about']:
   route(path);assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),(width,path)
   if width==390:page.screenshot(path=str(R/f'qa/screenshots/{path.split("/")[0].replace('?view=','-')}-mobile.png'),full_page=True)
  route('room/alice-1')
  for n in range(4):
   stage(n)
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),(width,'stage',n)
   assert page.locator('main .primary').count()==1
   if n in [0,2]:
    toggle=page.locator('#companion' if n==0 else '#show-transcript')
    toggle.focus();page.keyboard.press('Space')
    assert page.evaluate('document.activeElement.id')==('companion' if n==0 else 'show-transcript')
    page.keyboard.press('Space')
   if n in [1,2,3]:
    assert_gloss('.room-content')
    token=page.locator('.room-content .word-token[data-word="book"]').first
    token.focus();page.keyboard.press('Enter');word_dialog('book')
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),(width,'word-dialog',n)
    assert page.locator('#word-dialog').evaluate('(e)=>e.getBoundingClientRect().right<=innerWidth && e.getBoundingClientRect().left>=0')
    page.keyboard.press('Escape')
    page.wait_for_function('document.activeElement.dataset.word==="book"')
   if width==390:page.screenshot(path=str(R/f'qa/screenshots/room-stage-{n}-mobile.png'),full_page=True)
  stage(1)
  page.locator('.word-token[data-word="round"]').first.click();word_dialog('round')
  assert page.locator('#word-dialog').evaluate('e=>e.scrollWidth<=e.clientWidth'),(width,'long dictionary entry')
  page.keyboard.press('Escape')
  page.locator('[data-action="vocabulary"]').click()
  assert page.locator('#vocabulary-content [data-word="book"]').is_visible()
  assert page.locator('#vocabulary-dialog').evaluate('e=>e.scrollWidth<=e.clientWidth'),(width,'vocabulary')
  page.keyboard.press('Escape')
 route('ui');page.locator('[data-action="open-ui-dialog"]').click()
 assert page.get_by_role('dialog',name='暂停一下，再回来。').is_visible()
 page.keyboard.press('Escape');assert not page.locator('#ui-dialog').is_visible()
 page.screenshot(path=str(R/'qa/screenshots/ui-mobile.png'),full_page=True)
 page.emulate_media(reduced_motion='reduce');route('library')
 assert page.locator('.discovery-top').evaluate("e=>getComputedStyle(e).animationName")=='none'
 page.emulate_media(reduced_motion='no-preference')
 # Removing a saved word removes every inline gloss, including retained prose.
 route('room/alice-1');stage(1)
 page.locator('[data-action="vocabulary"]').focus();page.keyboard.press('Enter')
 page.locator('#vocabulary-content [data-word="book"]').focus();page.keyboard.press('Enter')
 page.locator('[data-action="toggle-word"]').click()
 assert page.locator('[data-action="toggle-word"]').inner_text()=='收录生词'
 page.keyboard.press('Escape')
 assert page.locator('#vocabulary-dialog').is_visible()
 page.wait_for_function('document.activeElement.closest("#vocabulary-dialog")!==null && document.activeElement.textContent==="关闭生词本"')
 page.keyboard.press('Escape')
 page.wait_for_function('document.activeElement.dataset.action==="vocabulary"')
 for path,selector in [('room/alice-1','.room-content'),('room/alice-1?passage=0','.room-content'),('notebook','.clipping'),('notebook?view=attempts','.attempt-list'),('notebook?view=notes','.saved-notes'),('','.journey-excerpt')]:
  route(path)
  assert page.locator(selector+' .word-token[data-word="book"]').count()>0,path
  assert page.locator(selector+' .word-token[data-word="book"] rt').count()==0,path
 page.reload();page.wait_for_selector('.landing-hero')
 assert page.evaluate(f"JSON.parse(localStorage.getItem('{KEY}')).words")==[]
 route('missing');assert '小路' in page.locator('h1').inner_text()
 # New context proves migration while leaving both historic keys intact.
 migration=browser.new_context();m= migration.new_page()
 old=json.dumps({'version':1,'stage':2,'position':52,'note':'old note'})
 m.add_init_script(f"localStorage.setItem('between_listening_v1',{json.dumps(old)});localStorage.setItem('between_multipath_v03','legacy');")
 m.goto(url+'#/room/alice-1');m.wait_for_selector('#note')
 assert m.locator('#note').input_value()=='old note'
 assert m.evaluate("localStorage.getItem('between_multipath_v03')")=='legacy'
 m.add_init_script(f"localStorage.setItem('{KEY}','broken')")
 m.reload();m.wait_for_selector('#note');m.locator('#note').fill('temporary')
 assert m.evaluate(f"localStorage.getItem('{KEY}')")=='broken'
 assert m.locator('#storage-warning').is_visible()
 assert not errors,errors
 assert not network,network
 (R/'qa/reports/browser-report.json').write_text(json.dumps({'nativeFile':True,'chaptersPlayed':len(CHAPTERS),'stagePaths':len(CHAPTERS)*4,'routes':9,'landingCreatesNoSession':True,'scrollJourney':True,'reducedMotion':True,'componentDialog':True,'catalogFilters':True,'notebookViews':3,'viewports':[320,390,768,1440],'practiceStagesAtEachViewport':4,'keyboardStageAndDialogFocus':True,'nativeStorage':True,'firstAttemptPreserved':True,'summariesWithin100Chars':len(CHAPTERS),'companionCaptionsWithin30Chars':groups_played,'actualCompanionTransitions':companion_switches,'marksSharedAndRestored':True,'vocabularyGlossSurfaces':['study','repeat','recall','firstAttempt','clips','notes','savedAttempts','landingExcerpt'],'vocabularyRemovalPropagates':True,'fullDictionarySenses':True,'semanticGroupsPlayed':groups_played,'recommendedPassagesPlayed':recommended_played,'rangeAutoStop':True,'syncedParagraphs':synced_paragraphs,'syncedSemanticGroups':synced_groups,'invalidImportsRejected':len(invalid),'importCancelButtonsAndEscape':True,'importsValidatedAndConfirmed':True,'legacyMigration':True,'runtimeNetworkRequests':network,'errors':errors,'realDeviceApproved':False,'humanListeningApproved':False},indent=2)+'\n')
 browser.close()
print(f'PASS: {len(CHAPTERS)} local audio files, {len(CHAPTERS)*4} stage paths, {groups_played} semantic audio groups, {recommended_played} recall audio samples, {synced_paragraphs} synchronized paragraphs, vocabulary, protected imports, offline and responsive checks.')
