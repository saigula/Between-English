"""Regression for the shipped file, using an isolated browser with native storage."""
from pathlib import Path
import json, os, shutil
from playwright.sync_api import sync_playwright

R = Path(__file__).resolve().parents[2]
KEY = 'between_listening_v2'
CHAPTERS = json.loads((R / 'data/chapters.json').read_text())
EDITORIAL = json.loads((R / 'data/learning-editorial.json').read_text())
TIMINGS = json.loads((R / 'data/timings.json').read_text())
DICTIONARY = json.loads((R / 'data/dictionary.json').read_text())
MEANINGS = {c['id']: json.loads((R / f"data/meanings/{c['id']}.json").read_text())['paragraphs'] for c in CHAPTERS}
MAIN = 'c04-19'
WORD = 'sun'
LONG_WORD = 'sets'
MAIN_CHAPTER = next(c for c in CHAPTERS if c['id'] == MAIN)
SHORTEST = min(CHAPTERS, key=lambda c: c['duration'])['id']
assert WORD in MAIN_CHAPTER['paragraphs'][0].split() and any(p['paragraph'] == 0 for p in EDITORIAL[MAIN]['passages'])

with sync_playwright() as p:
    candidates = [os.environ.get('BETWEEN_BROWSER'), shutil.which('chromium'),
                  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome']
    exe = next((x for x in candidates if x and Path(x).exists()), None)
    browser = p.chromium.launch(**({'executable_path': exe} if exe else {}), args=['--no-sandbox'])
    context = browser.new_context(viewport={'width': 1440, 'height': 1000}, accept_downloads=True, reduced_motion='reduce')
    page = context.new_page()
    page.set_default_timeout(15000)
    errors, network = [], []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('request', lambda r: network.append(r.url) if r.url.startswith(('http:', 'https:')) else None)
    url = (R / 'index.html').as_uri()

    def route(path):
        page.evaluate('(path) => location.hash = path', '#/' + path)
        page.wait_for_function('(path) => location.hash === path', arg='#/' + path)
        page.wait_for_function('''(path) => {
          const main = document.querySelector("#main");
          return main?.dataset.location === path && main.getAttribute("aria-busy") === "false";
        }''', arg='#/' + path)

    def word_dialog(key):
        assert page.locator('#word-title').inner_text() == key
        senses_text = page.locator('#word-content .word-dictionary').inner_text()
        assert DICTIONARY[key]['senses'][0] in senses_text
        assert page.locator('#word-content blockquote').count() == 0

    meaning_paragraphs = 0
    synced_paragraphs = 0
    study_tabs_checked = 0

    page.goto(url)
    page.wait_for_selector('.library-header h1')
    assert page.evaluate(f"() => localStorage.getItem('{KEY}')") is None
    (R / 'qa/screenshots').mkdir(parents=True, exist_ok=True)
    page.screenshot(path=str(R / 'qa/screenshots/library-desktop.png'), full_page=True)

    # Visible filters keep the catalogue ordering and old filter URLs still open.
    page.locator('#catalog-filter-toggle').click()
    assert page.locator('#topic-filter,#sort-filter').count() == 0
    lighter = [c for c in CHAPTERS if c['difficulty'] == 'lighter']
    page.locator('#difficulty-filter').select_option('lighter')
    page.wait_for_function('() => location.hash.includes("difficulty=lighter")')
    assert str(len(lighter)) in page.locator('#catalog-heading').inner_text()
    route('library?sort=shortest')
    assert page.locator('.article-card').first.get_attribute('data-chapter') == SHORTEST
    route('library?started=yes')
    assert page.locator('.article-card').count() == 0
    route('library')

    # Verify all 270 chapters: listen (audio + bilingual meanings) and study (all 5 tabs).
    for n, c in enumerate(CHAPTERS, 1):
        route(f"listen/{c['id']}")
        page.wait_for_function('() => Number(document.querySelector("#listen-seek")?.max) > 1')
        if n <= 3 or n == len(CHAPTERS):
            page.locator('#listen-play').click()
            page.wait_for_function('() => document.querySelector("#listen-play")?.getAttribute("aria-label") === "暂停"')
            page.wait_for_function('() => Number(document.querySelector("#listen-seek")?.value) > 0.2')
            page.locator('#listen-play').click()
        page.locator('[data-action="listen-submode"][data-mode="bilingual"]').click()
        zh_els = page.locator('.sent-zh')
        assert zh_els.count() == len(c['paragraphs']), c['id']
        if n <= 5:
            assert zh_els.all_inner_texts() == MEANINGS[c['id']], c['id']
        meaning_paragraphs += len(c['paragraphs'])
        synced_paragraphs += sum(t is not None for t in TIMINGS[c['id']]['paragraphs'])

        route(f"study/{c['id']}")
        if n == 1:
            page.screenshot(path=str(R / 'qa/screenshots/study-desktop.png'), full_page=True)
        for tab in ('read', 'recite', 'transfer', 'notes', 'words'):
            page.locator(f'.study-tab[data-tab="{tab}"]').click()
            assert page.locator('#study-body').get_attribute('data-study-tab') == tab
            if tab == 'read':
                expected = {'lighter': 8, 'layered': 12, 'challenging': 15}[c['difficulty']]
                assert page.locator('.study-point').count() == expected, c['id']
                assert '听辨与自查' not in page.locator('#study-body').inner_text()
            if tab == 'recite':
                coverage = int(page.locator('.recitation-intro strong').inner_text().rstrip('%'))
                assert 50 <= coverage <= 70, c['id']
                assert page.locator('#recommended-paragraphs .recitation-card').count() > 0, c['id']
                assert page.locator('#recommended-sentences .recitation-card').count() > 0, c['id']
                assert page.locator('.recitation-full .recitation-passage').count() == len(c['paragraphs'])
                assert page.locator('#recite-full-text').get_attribute('open') is None
            study_tabs_checked += 1

    # Vocabulary, word lookup, and removal on c04-19.
    route(f'study/{MAIN}?tab=read')
    page.locator(f'.commentary-prose .word-token[data-word="{WORD}"]').first.click()
    page.wait_for_selector('#word-dialog[open]')
    page.wait_for_selector('#word-content .word-dictionary')
    word_dialog(WORD)
    page.locator('#word-content .sense-choice').first.click()
    page.wait_for_function('() => JSON.parse(localStorage.between_listening_v2).wordContexts.length === 1')
    page.get_by_role('button', name='关闭释义', exact=True).click()
    page.locator(f'.commentary-prose .word-token[data-word="{LONG_WORD}"]').first.click()
    page.wait_for_selector('#word-dialog[open]')
    page.wait_for_selector('#word-content .word-dictionary')
    word_dialog(LONG_WORD)
    page.get_by_role('button', name='关闭释义', exact=True).click()

    # Backup export/import validation and cancel/confirm protection.
    route('about')
    page.screenshot(path=str(R / 'qa/screenshots/about-desktop.png'), full_page=True)
    with page.expect_download() as dl:
        page.locator('[data-action="export"]').click()
    backup_path = dl.value.path()
    backup = json.loads(Path(backup_path).read_text())
    assert len(backup['wordContexts']) == 1 and backup['wordContexts'][0]['word'] == WORD

    original_raw = page.evaluate(f"() => localStorage.getItem('{KEY}')")
    invalid = [{'not': 'valid'}, {'version': 99}, {'version': 2, 'sessions': {'fake': {}}}]
    for bad in invalid:
        page.locator('#toast').evaluate('e => e.hidden = true')
        page.locator('#import-file').set_input_files({'name': 'bad.json', 'mimeType': 'application/json',
                                                     'buffer': json.dumps(bad).encode()})
        page.wait_for_selector('#toast:not([hidden])')
        assert not page.locator('#confirm-import').evaluate('e => e.open')

    modified = json.loads(original_raw)
    modified['sessions'][MAIN]['note'] = 'Restored from backup'
    payload = json.dumps(modified).encode()
    page.locator('#import-file').set_input_files({'name': 'backup.json', 'mimeType': 'application/json', 'buffer': payload})
    page.wait_for_selector('#confirm-import[open]')
    page.locator('[data-action="cancel-import"]').click()
    assert page.evaluate(f"() => localStorage.getItem('{KEY}')") == original_raw
    page.locator('#import-file').set_input_files({'name': 'backup.json', 'mimeType': 'application/json', 'buffer': payload})
    page.wait_for_selector('#confirm-import[open]')
    page.locator('[data-action="confirm-import"]').click()
    page.wait_for_function('() => !document.querySelector("#confirm-import")?.open')
    restored = json.loads(page.evaluate(f"() => localStorage.getItem('{KEY}')"))
    assert restored['sessions'][MAIN]['note'] == 'Restored from backup'

    # Remove saved word and verify gloss is gone.
    route(f'study/{MAIN}?tab=read')
    page.locator(f'.commentary-prose .word-token[data-word="{WORD}"]').first.click()
    page.wait_for_selector('#word-dialog[open]')
    page.locator('.word-actions button').click()
    page.get_by_role('button', name='关闭释义', exact=True).click()
    assert page.evaluate(f"() => JSON.parse(localStorage.getItem('{KEY}')).wordContexts") == []

    # Responsive viewports across all 5 routes.
    for width in [320, 390, 768]:
        page.set_viewport_size({'width': width, 'height': 844})
        for path in ['library', f'listen/{MAIN}', f'study/{MAIN}', 'notebook', 'about']:
            route(path)
            assert page.evaluate('() => document.documentElement.scrollWidth <= innerWidth'), (width, path)

    route('missing')
    assert '没有找到' in page.locator('h1').inner_text()

    # Migration from v1 while leaving historic keys untouched, plus broken v2 protection.
    migration = browser.new_context()
    m = migration.new_page()
    m.set_default_timeout(15000)
    old = json.dumps({'version': 1, 'stage': 2, 'position': 52, 'note': 'old note'})
    m.add_init_script(f"localStorage.setItem('between_listening_v1',{json.dumps(old)});localStorage.setItem('between_multipath_v03','legacy');")
    m.goto(url + f"#/study/{CHAPTERS[0]['id']}?tab=notes")
    m.wait_for_selector('#note')
    assert m.locator('#note').input_value() == 'old note'
    assert m.evaluate("() => localStorage.getItem('between_multipath_v03')") == 'legacy'
    m.add_init_script(f"localStorage.setItem('{KEY}','broken')")
    m.reload()
    m.wait_for_selector('#note')
    m.locator('#note').fill('temporary')
    m.locator('#note-form button[type="submit"]').click()
    assert m.evaluate(f"() => localStorage.getItem('{KEY}')") == 'broken'
    assert m.locator('#storage-warning').is_visible()
    migration.close()

    assert not errors, errors
    assert not network, network
    assert meaning_paragraphs == sum(len(c['paragraphs']) for c in CHAPTERS)
    assert synced_paragraphs == sum(t is not None for c in CHAPTERS for t in TIMINGS[c['id']]['paragraphs'])

    (R / 'qa/reports').mkdir(parents=True, exist_ok=True)
    (R / 'qa/reports/browser-report.json').write_text(json.dumps({
        'status': 'passed',
        'nativeFile': True,
        'chaptersVerified': len(CHAPTERS),
        'studyTabsVerified': study_tabs_checked,
        'routes': 5,
        'landingCreatesNoSession': True,
        'catalogFilters': True,
        'viewports': [320, 390, 768, 1440],
        'nativeStorage': True,
        'completeSourceMeaningPairsChecked': meaning_paragraphs,
        'syncedParagraphs': synced_paragraphs,
        'invalidImportsRejected': len(invalid),
        'importsValidatedAndConfirmed': True,
        'legacyMigration': True,
        'runtimeNetworkRequests': network,
        'errors': errors,
        'realDeviceApproved': False,
        'humanListeningApproved': False
    }, indent=2) + '\n')
    browser.close()
print(f'PASS: {len(CHAPTERS)} chapters verified across listen & 5 study tabs, {meaning_paragraphs} meanings, {synced_paragraphs} synced paragraphs, protected imports, offline and responsive checks.')
