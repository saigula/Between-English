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
    page.locator(".journal-entry").get_by_role("link", name="纯听", exact=True).click()
    ready(page, f"listen/{CHAPTER}")
    page.locator("#listen-play").click()
    page.wait_for_function('() => Number(document.querySelector("#listen-seek")?.value) > 1')
    route(page, "library")
    expect(page.locator("#mini-play")).to_have_attribute("aria-label", "暂停")
    route(page, f"listen/{CHAPTER}")
    expect(page.locator("#listen-play")).to_have_attribute("aria-label", "暂停")
    page.locator("#listen-play").click()
    assert state(page)["sessions"][CHAPTER]["listenRanges"]
    page.locator('[data-action="toggle-sent-mark"]').first.click()
    route(page, "notebook?view=marks")
    expect(page.locator(".journal-entry")).to_have_count(1)

    route(page, f"study/{CHAPTER}?tab=read")
    for word, definition in [("sun", False), ("sets", True)]:
        page.locator(f'.study-point details[open] .study-quote [data-word="{word}"]').first.click()
        popup = page.locator("#word-dialog")
        expect(popup.locator(".word-dictionary")).to_be_visible()
        expect(popup.locator(".word-context")).to_have_count(1 if definition else 0)
        popup.get_by_role("button", name="加入生词本", exact=True).click()
        popup.get_by_role("button", name="关闭释义").click()
    # A second source for the same word stays one notebook headword.
    route(page, f"study/{CHAPTER}?tab=recite")
    word = page.locator('.recitation-item[data-paragraph="3"] [data-word="sun"]').first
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
    ready(page, "notebook?view=words&q=sun&recall=yes")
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

    route(page, f"study/{CHAPTER}?tab=notes")
    page.locator("#note").fill("Isolated learning note")
    page.locator("#note-form button").click()
    expect(page.locator("#note-status")).to_have_text("已保存到本机")
    route(page, "notebook?view=notes")
    expect(page.locator(".notebook-personal")).to_have_text("Isolated learning note")

    route(page, f"study/{CHAPTER}?tab=recite")
    expect(page.locator("#recitation-heading")).to_have_text("推荐背诵")
    assert page.locator(".recitation-item").count() >= 2
    expect(page.locator("#record-elapsed, [data-action^='record-']")).to_have_count(0)
    assert page.evaluate("qaMicCalls") == 0
    expect(page.locator(".recitation-original").first).to_be_visible()
    expect(page.locator(".recitation-translation").first).to_be_hidden()
    page.get_by_role("button", name="中英对照", exact=True).click()
    expect(page.locator(".recitation-translation").first).to_be_visible()
    page.get_by_role("button", name="英文", exact=True).click()
    expect(page.locator(".recitation-translation").first).to_be_hidden()
    selected = page.locator('.recitation-item [data-kind="paragraph"]').first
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
    REPORT["workflows"] = ["playback across routes", "notes and marks", "source-based contextual vocabulary",
                           "grouped word review and undo", "favorites and recitation save and reload",
                           "backup includes both collections", "no microphone request"]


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
