"""Exercise listening, word review, favorites and recitation in real local browser storage."""

import json
import os
from pathlib import Path
import shutil
import subprocess
import sys

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[2]
KEY = "between_listening_v2"
CHAPTER = "c04-19"
OTHER = "c01-23"
TIMINGS = json.loads((ROOT / "data/timings.json").read_text())
REPORT = {"pageErrors": [], "externalRequests": [], "viewports": [], "workflows": []}


def ready(page, path):
    expect(page.locator(f'#main[data-location="#/{path}"]')).to_have_attribute("aria-busy", "false")


def route(page, path):
    page.evaluate("(path) => location.hash = '#/' + path", path)
    ready(page, path)


def state(page):
    return page.evaluate("(key) => JSON.parse(localStorage.getItem(key))", KEY)


def context_page(browser, base, path, viewport=None):
    context = browser.new_context(viewport=viewport or {"width": 1440, "height": 1000},
                                  accept_downloads=True, reduced_motion="reduce")
    context.add_init_script("""window.qaMicCalls = 0;
      const NativeAudio = window.Audio;
      window.Audio = class extends NativeAudio {
        constructor(...args) { super(...args); window.qaAudio = this; }
      };
      if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = async () => {
        window.qaMicCalls++;
        throw new Error('Unexpected microphone request');
      };""")
    page = context.new_page()
    page.on("pageerror", lambda error: REPORT["pageErrors"].append(str(error)))
    page.on("request", lambda request: REPORT["externalRequests"].append(request.url)
            if request.url.startswith(("http:", "https:")) and not request.url.startswith(base.split("/index.html")[0]) else None)
    page.goto(base + "#/" + path)
    ready(page, path)
    return context, page


def favorite_recite_and_review(browser, base):
    context, page = context_page(browser, base, "library?collection=c04&page=2")
    expect(page.locator("#topic-filter, #sort-filter")).to_have_count(0)
    board_colors = page.locator(".board-choice").evaluate_all(
        "(boards) => boards.map(board => getComputedStyle(board).backgroundColor)"
    )
    assert len(set(board_colors)) == 9, board_colors
    card = page.locator(f'.article-card[data-chapter="{CHAPTER}"]')
    control = card.locator('[data-action="toggle-favorite"]')
    control.click()
    expect(control).to_have_attribute("aria-pressed", "true")
    assert state(page)["favorites"] == [CHAPTER]
    assert state(page)["sessions"] == {}
    page.reload()
    expect(control).to_have_attribute("aria-pressed", "true")
    route(page, "notebook?view=favorites")
    expect(page.locator(".journal-entry h3")).to_have_text("冰岛的夏夜为什么这么亮？")
    page.locator(".journal-entry").get_by_role("link", name="聆听", exact=True).click()
    ready(page, f"listen/{CHAPTER}")
    page.locator("#listen-play").click()
    page.wait_for_function('() => Number(document.querySelector("#listen-seek")?.value) > 1')
    route(page, "library")
    expect(page.locator("#mini-play")).to_have_attribute("aria-label", "暂停")
    route(page, f"listen/{CHAPTER}")
    expect(page.locator("#listen-play")).to_have_attribute("aria-label", "暂停")
    page.locator("#listen-play").click()
    assert state(page)["sessions"][CHAPTER]["listenRanges"]
    # Desktop Space shortcut toggles play/pause, and per-sentence jump button seeks cleanly.
    page.locator("#listen-stream").focus()
    page.keyboard.press("Space")
    expect(page.locator("#listen-play")).to_have_attribute("data-state", "playing")
    page.keyboard.press("Space")
    expect(page.locator("#listen-play")).to_have_attribute("data-state", "paused")
    second_jump = page.locator('[data-action="seek-sentence"]').nth(1)
    second_start = float(second_jump.get_attribute("data-start"))
    second_jump.click()
    page.wait_for_function("(start) => !qaAudio.paused && qaAudio.currentTime >= start - 0.1", arg=second_start)
    page.locator("#listen-play").click()
    page.locator('[data-action="toggle-sent-mark"]').first.click()
    route(page, "notebook?view=marks")
    expect(page.locator(".journal-entry")).to_have_count(1)
    expect(page.locator('.notebook-tabs a[href*="view=clips"]')).to_have_count(0)

    route(page, f"study/{CHAPTER}?tab=read")
    for word, definition in [("sun", False), ("sets", True)]:
        page.locator(f'.study-point details[open] .study-quote [data-word="{word}"]').first.click()
        popup = page.locator("#word-dialog")
        expect(popup.locator(".word-dictionary")).to_be_visible()
        expect(popup.locator(".word-context")).to_have_count(1 if definition else 0)
        popup.get_by_role("button", name="加入生词本", exact=True).click()
        popup.get_by_role("button", name="关闭释义").click()
    # A second source for the same word stays one notebook headword.
    route(page, f"study/{CHAPTER}?tab=original")
    word = page.locator('.original-paragraph[data-paragraph="3"] [data-word="sun"]').first
    word.click()
    popup = page.locator("#word-dialog")
    popup.get_by_role("button", name="加入生词本", exact=True).click()
    popup.get_by_role("button", name="关闭释义").click()
    assert len([entry for entry in state(page)["wordContexts"] if entry["word"] == "sun"]) == 2
    route(page, "notebook?view=words")
    expect(page.locator(".vocabulary-card")).to_have_count(2)
    page.get_by_role("link", name="遮住释义").click()
    ready(page, "notebook?view=words&recall=yes")
    page.locator("#vocabulary-query").fill("sun")
    page.locator("#notebook-word-search").get_by_role("button", name="搜索").click()
    ready(page, "notebook?view=words&recall=yes&q=sun")
    expect(page.locator(".vocabulary-card")).to_have_count(1)
    expect(page.locator(".notebook-senses").first).to_be_hidden()
    page.locator(".vocabulary-recall > summary").click()
    expect(page.locator(".notebook-senses").first).to_be_visible()
    page.get_by_role("button", name="移除生词 sun").click()
    assert [entry["word"] for entry in state(page)["wordContexts"]] == ["sets"]
    page.get_by_role("button", name="撤销").click()
    assert len([entry for entry in state(page)["wordContexts"] if entry["word"] == "sun"]) == 2
    route(page, "notebook?view=words")
    expect(page.locator("#toast")).to_be_hidden()
    page.screenshot(path=str(ROOT / "qa/screenshots/notebook-vocabulary-desktop.png"))

    route(page, f"study/{CHAPTER}?tab=original&sentence=0")
    page.locator("#sentence-note").fill("Isolated learning note")
    page.get_by_role("button", name="保存批注").click()
    expect(page.locator("#sentence-note-status")).to_have_text("已保存到本机")
    route(page, "notebook?view=notes")
    expect(page.locator(".notebook-personal")).to_have_text("Isolated learning note")

    route(page, f"study/{CHAPTER}?tab=recite")
    expect(page.locator("#recitation-heading")).to_have_text("推荐背诵")
    assert page.locator(".recitation-item").count() >= 2
    expect(page.locator("#record-elapsed, [data-action^='record-']")).to_have_count(0)
    assert page.evaluate("qaMicCalls") == 0
    expect(page.locator(".recitation-original").first).to_be_visible()
    translation = page.locator(".recitation-sheet .study-translation").first
    expect(translation).to_be_hidden()
    page.get_by_role("button", name="中英对照", exact=True).click()
    expect(translation).to_be_visible()
    page.get_by_role("button", name="英文", exact=True).click()
    expect(translation).to_be_hidden()
    # Active recall mode masks English text and reveals individual items on demand without <details>.
    page.get_by_role("button", name="遮住英文背诵", exact=True).click()
    expect(page.locator(".recitation-original.is-masked")).to_have_count(page.locator(".recitation-item").count())
    expect(page.locator("#study-body details")).to_have_count(0)
    page.locator('[data-action="toggle-recite-item"]').first.click()
    expect(page.locator(".recitation-original").first).not_to_have_class("recitation-original en-serif is-masked")
    page.get_by_role("button", name="显示英文", exact=True).click()
    expect(page.locator(".recitation-original.is-masked")).to_have_count(0)
    clip = page.locator('.recitation-item .study-range[data-kind="paragraph"]').first
    index = int(clip.get_attribute("data-index"))
    play_fragment(page, clip, TIMINGS[CHAPTER]["paragraphs"][index])
    clip.click()
    expect(clip).to_have_attribute("data-state", "paused")
    selected = page.locator('.recitation-bookmark[data-kind="paragraph"]').first
    selected.click()
    index = int(selected.get_attribute("data-index"))
    expect(selected).to_have_attribute("aria-pressed", "true")
    assert state(page)["recitations"][0]["index"] == index
    page.reload()
    expect(selected).to_have_attribute("aria-pressed", "true")
    route(page, "notebook?view=recitations")
    expect(page.locator(".journal-entry")).to_have_count(1)
    with page.expect_download() as pending:
        page.locator('[data-action="export-notes"]').click()
    backup = json.loads(Path(pending.value.path()).read_text())
    assert backup["favorites"] == [CHAPTER] and backup["recitations"] == state(page)["recitations"]
    page.get_by_role("button", name="取消收藏", exact=True).click()
    expect(page.locator(".journal-entry")).to_have_count(0)
    route(page, "notebook?view=favorites")
    page.locator(".favorite-control").click()
    assert state(page)["favorites"] == []
    context.close()
    REPORT["workflows"].extend(["playback across routes", "notes and marks", "source-based contextual vocabulary",
                                "grouped word review and undo", "recitation range, favorites and reload",
                                "backup includes both collections", "no microphone request"])


def play_fragment(page, control, cue):
    control.click()
    expect(control).to_have_attribute("data-state", "playing")
    page.wait_for_function("""({start, end}) => !qaAudio.paused &&
        qaAudio.currentTime > start + 0.1 && qaAudio.currentTime < end""", arg=cue)


def article_notes_and_word_favorites(browser, base):
    context, page = context_page(browser, base, f"study/{CHAPTER}?tab=original")
    cues = TIMINGS[CHAPTER]["sentences"]
    short = min(range(len(cues)), key=lambda i: cues[i]["end"] - cues[i]["start"])
    control = page.locator(f"#original-sentence-{short} .study-range")
    play_fragment(page, control, cues[short])
    expect(control).to_have_attribute("data-state", "paused")
    assert abs(page.evaluate("qaAudio.currentTime") - cues[short]["end"]) < 0.15
    page.locator("#study-play").click()
    page.wait_for_function("(end) => !qaAudio.paused && qaAudio.currentTime > end + 0.2", arg=cues[short]["end"])
    page.locator("#study-play").click()

    samples = [(CHAPTER, "sun", "One note for Iceland"), (OTHER, "doctor", "A different article's note")]
    for chapter, word, note in samples:
        route(page, f"study/{chapter}?tab=original")
        page.locator("#annotation-toggle-0").click()
        page.locator("#sentence-note").fill(note)
        page.get_by_role("button", name="保存批注").click()
        expect(page.locator("#sentence-note-status")).to_have_text("已保存到本机")
        assert state(page)["sessions"][chapter]["sentenceNotes"][0]["quote"] == TIMINGS[chapter]["sentences"][0]["text"]
        page.locator(f'.original-paragraph [data-word="{word}"]').first.click()
        dialog = page.locator("#word-dialog")
        dialog.get_by_role("button", name=f"收藏生词 {word}", exact=True).click()
        expect(dialog.get_by_role("button", name=f"取消收藏生词 {word}", exact=True)).to_have_attribute("aria-pressed", "true")
        dialog.get_by_role("button", name="关闭释义").click()

    route(page, "notebook?view=notes")
    expect(page.locator(".chapter-history")).to_have_count(2)
    page.get_by_label("按篇目筛选").select_option(CHAPTER)
    ready(page, f"notebook?view=notes&chapter={CHAPTER}")
    expect(page.locator(".chapter-history")).to_have_count(1)
    expect(page.locator(".notebook-personal")).to_have_text(samples[0][2])
    page.get_by_role("link", name="回到原句").click()
    ready(page, f"study/{CHAPTER}?tab=original&sentence=0")
    expect(page.locator("#sentence-note")).to_have_value(samples[0][2])
    page.locator("#sentence-note").fill("An updated sentence note")
    page.get_by_role("button", name="保存批注").click()
    expect(page.locator("#sentence-note-status")).to_have_text("已保存到本机")
    route(page, f"study/{OTHER}?tab=original&sentence=0")
    page.get_by_role("button", name="删除批注").click()
    assert state(page)["sessions"][OTHER]["sentenceNotes"] == []

    route(page, "notebook?view=words")
    expect(page.locator(".notebook-word")).to_have_text(["doctor", "sun"])
    page.get_by_label("按篇目筛选").select_option(CHAPTER)
    ready(page, f"notebook?view=words&chapter={CHAPTER}")
    page.get_by_role("link", name="只看收藏").click()
    ready(page, f"notebook?view=words&chapter={CHAPTER}&saved=yes")
    expect(page.locator(".notebook-word")).to_have_text("sun")
    page.reload()
    expect(page.get_by_role("button", name="取消收藏生词 sun")).to_have_attribute("aria-pressed", "true")
    page.get_by_role("button", name="取消收藏生词 sun").click()
    expect(page.locator(".vocabulary-card")).to_have_count(0)
    assert state(page)["wordFavorites"] == ["doctor"]
    page.get_by_role("link", name="显示全部生词").click()
    expect(page.locator(".notebook-word")).to_have_text("sun")
    with page.expect_download() as pending:
        page.locator('[data-action="export-notes"]').click()
    backup = json.loads(Path(pending.value.path()).read_text())
    assert backup["wordFavorites"] == ["doctor"]
    assert backup["sessions"][CHAPTER]["sentenceNotes"][0]["text"] == "An updated sentence note"
    context.close()
    REPORT["workflows"].extend(["sentence range stops at source boundary", "annotations by article",
                                "original sentence links", "word favorites by article"])


server = subprocess.Popen([sys.executable, "tools/serve.py", str(ROOT / "dist"), "--port", "0"], cwd=ROOT,
                          stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True)
port = int(server.stdout.readline().strip())
try:
    with sync_playwright() as p:
        executable = next((x for x in [os.environ.get("BETWEEN_BROWSER"), shutil.which("chromium"),
                                       "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"]
                           if x and Path(x).exists()), None)
        browser = p.chromium.launch(**({"executable_path": executable} if executable else {}), args=["--no-sandbox"])
        base = f"http://127.0.0.1:{port}/index.html"
        favorite_recite_and_review(browser, base)
        article_notes_and_word_favorites(browser, base)
        for width, height in [(1440, 1000), (390, 844), (320, 568), (667, 375)]:
            context, page = context_page(browser, base, f"listen/{CHAPTER}", {"width": width, "height": height})
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 2")
            expect(page.locator("#listen-play")).to_be_in_viewport()
            REPORT["viewports"].append({"width": width, "height": height})
            context.close()
        assert not REPORT["pageErrors"], REPORT["pageErrors"]
        assert not REPORT["externalRequests"], REPORT["externalRequests"]
        browser.close()
finally:
    server.terminate()
    server.wait()

(ROOT / "qa/reports/learning-flow-report.json").write_text(json.dumps(REPORT, ensure_ascii=False, indent=2) + "\n")
print("PASS: local notebooks, deduplicated vocabulary, favorites, recitation, notes, backups and uninterrupted audio.")
