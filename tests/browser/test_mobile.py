"""Use isolated touch contexts, the packaged Web app, and the browser's native storage."""

import json
import os
from pathlib import Path
import shutil

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[2]
ENTRY = (ROOT / "dist/index.html").as_uri()
CHAPTER = "c04-19"
KEY = "between_listening_v2"
ARCHIVE = "between_listening_v2_before_270"
PHONE_SIZES = ((320, 568), (375, 667), (390, 844), (430, 932), (667, 375), (852, 393))
STUDY_TABS = ("read", "original", "recite", "words")
ANNOTATION = f"study/{CHAPTER}?tab=original&sentence=0"
CHAPTERS = json.loads((ROOT / "data/chapters.json").read_text())
TIMINGS = json.loads((ROOT / "data/timings.json").read_text())


def open_route(page, path):
    page.goto(f"{ENTRY}#/{path}")
    expect(page.locator(f'#main[data-location="#/{path}"]')).to_have_attribute("aria-busy", "false")
    page.evaluate("() => document.fonts.ready")
    page.evaluate("() => new Promise(resolve => requestAnimationFrame(resolve))")


def in_viewport(locator, width, height, touch=False):
    box = locator.bounding_box()
    assert box, locator
    assert -1 <= box["x"] and box["x"] + box["width"] <= width + 1, (locator, box)
    assert -1 <= box["y"] and box["y"] + box["height"] <= height + 1, (locator, box)
    if touch:
        assert box["width"] >= 44 and box["height"] >= 44, (locator, box)
    return box


def blind_touch_lookup(page):
    open_route(page, f"listen/{CHAPTER}")
    page.locator('[data-mode="blind"]').tap()
    stream = page.locator("#listen-stream")
    first = stream.locator(".subtitle-paragraph").first
    adjacent = stream.locator(".subtitle-paragraph").nth(1)
    word = first.locator('[data-word="sun"]').first
    box = word.bounding_box()
    points = [{"x": box["x"] + box["width"] / 2, "y": box["y"] + box["height"] / 2}]
    cdp = page.context.new_cdp_session(page)

    def touch(kind, locations):
        cdp.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": locations})

    touch("touchStart", points)
    expect(first).to_have_class("subtitle-paragraph is-peeking")
    for sentence in first.locator(".sent-en").all():
        expect(sentence).to_have_css("filter", "none")
    expect(adjacent.locator(".sent-en").first).to_have_css("filter", "blur(6.5px)")
    assert page.evaluate("getSelection().toString()") == ""
    touch("touchEnd", [])
    expect(first.locator(".sent-en").first).to_have_css("filter", "blur(6.5px)")
    expect(page.locator("#word-dialog")).to_be_hidden()

    word.tap()
    dialog = page.locator("#word-dialog")
    expect(dialog.get_by_role("heading", name="sun", exact=True)).to_be_visible()
    expect(dialog.locator(".word-phonetic")).to_have_text("sʌn")
    expect(dialog.locator(".word-dictionary")).to_contain_text("太阳")
    expect(dialog.locator("blockquote")).to_have_count(0)
    expect(page.locator("#listen-play")).to_have_attribute("data-state", "paused")
    page.screenshot(path=str(ROOT / "qa/screenshots/word-dialog-phone-light.png"))
    dialog.get_by_role("button", name="加入生词本").tap()
    record = next(item for item in saved(page)["wordContexts"] if item["word"] == "sun")
    paragraph = next(item for item in CHAPTERS if item["id"] == CHAPTER)["paragraphs"][0]
    assert paragraph[record["offset"]:].startswith("sun") and record["sourceQuote"] in paragraph
    page.touchscreen.tap(8, 8)
    expect(dialog).to_be_hidden()

    scale = page.evaluate("visualViewport.scale")
    x, y = points[0]["x"], points[0]["y"] + 26
    touch("touchStart", [{"x": x - 12, "y": y, "id": 1}, {"x": x + 12, "y": y, "id": 2}])
    touch("touchMove", [{"x": x - 40, "y": y, "id": 1}, {"x": x + 40, "y": y, "id": 2}])
    touch("touchEnd", [])
    assert page.evaluate("visualViewport.scale") == scale
    expect(first.locator(".sent-en").first).to_have_css("filter", "blur(6.5px)")
    expect(dialog).to_be_hidden()


def mobile_text_selection(page):
    cdp = page.context.new_cdp_session(page)
    for path, target in [
        ("library", "#catalog-heading"),
        (f"study/{CHAPTER}?tab=read", ".study-point details[open] .study-quote"),
        ("notebook?view=words", "#notebook-heading"),
        ("about", ".about-grid h2"),
    ]:
        open_route(page, path)
        text = page.locator(target).first
        text.scroll_into_view_if_needed()
        expect(text).to_have_css("user-select", "none")
        assert text.evaluate("""el => !el.dispatchEvent(new PointerEvent('contextmenu', {
            bubbles: true, cancelable: true, pointerType: 'touch'
        }))""")
        box = text.bounding_box()
        point = {"x": box["x"] + min(box["width"] / 2, 40),
                 "y": box["y"] + min(box["height"] / 2, 12)}
        cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [point]})
        page.wait_for_timeout(450)
        cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
        assert page.evaluate("getSelection().toString()") == ""
    open_route(page, ANNOTATION)
    note = page.locator("#sentence-note")
    expect(note).to_have_css("user-select", "text")
    note.fill("Editable note")
    assert note.evaluate("el => { el.setSelectionRange(0, 8); return el.selectionEnd === 8; }")


def no_horizontal_scroll(page):
    sizes = page.locator("html, #main, #listen-stream, #study-body").evaluate_all(
        "els => els.map(e => [e.scrollWidth, e.clientWidth])"
    )
    assert all(actual <= visible + 1 for actual, visible in sizes), sizes


def phone_edges(page):
    measurements = page.evaluate("""() => {
        const header = document.querySelector('.site-header');
        const dock = document.querySelector('.bottom-dock');
        const body = document.body;
        return {
            top: header.getBoundingClientRect().top,
            bottom: dock.getBoundingClientRect().bottom,
            height: visualViewport.height,
            rootScroll: scrollY,
            edgesMatch: [header, dock].every(el =>
                getComputedStyle(el).backgroundColor === getComputedStyle(body).backgroundColor),
        };
    }""")
    assert abs(measurements["top"]) <= 1 and measurements["rootScroll"] == 0, measurements
    assert abs(measurements["bottom"] - measurements["height"]) <= 1, measurements
    assert measurements["edgesMatch"], measurements


def phone_keyboard(page):
    seed(page, json.dumps({"version": 2, "active": None, "sessions": {}, "clips": [], "words": ["sun"]}))
    cdp = page.context.new_cdp_session(page)
    cdp.send("Emulation.setSafeAreaInsetsOverride", {
        "insets": {"top": 59, "topMax": 59, "bottom": 34, "bottomMax": 34}
    })
    # Simulate Safari's visual-only viewport resize, including delayed recovery after blur.
    page.add_init_script("""(() => {
        const viewport = visualViewport;
        const native = Object.getOwnPropertyDescriptor(VisualViewport.prototype, 'height').get;
        let visible = null;
        Object.defineProperty(viewport, 'height', {get: () => visible ?? native.call(viewport)});
        window.setKeyboardViewport = height => {
            visible = height;
            viewport.dispatchEvent(new Event('resize'));
        };
    })()""")
    root = page.locator("html")
    dock = page.locator(".bottom-dock")
    for path, selector in [
        ("library", "#library-search"),
        ("notebook?view=words", "#vocabulary-query"),
        (f"study/{CHAPTER}?tab=original&sentence={len(TIMINGS[CHAPTER]['sentences']) - 1}", "#sentence-note"),
    ]:
        open_route(page, path)
        phone_edges(page)
        assert page.locator(".site-header .brand").bounding_box()["y"] >= 59
        nav = page.locator(".mobile-nav").bounding_box()
        assert nav["y"] + nav["height"] <= 844 - 34 + 1
        field = page.locator(selector)
        assert field.evaluate("el => parseFloat(getComputedStyle(el).fontSize)") >= 16
        field.tap()
        field.fill("keyboard draft")
        page.evaluate("setKeyboardViewport(380)")
        expect(root).to_have_attribute("data-soft-keyboard", "open")
        expect(dock).to_be_hidden()
        bounds = field.bounding_box()
        assert bounds["y"] + bounds["height"] <= 380, (path, bounds)
        expect(field).to_be_focused()
        # Android's keyboard can close while the input retains focus.
        page.evaluate("setKeyboardViewport(null)")
        expect(dock).to_be_visible()
        expect(field).to_be_focused()
        expect(field).to_have_value("keyboard draft")
        phone_edges(page)

        page.evaluate("setKeyboardViewport(300)")
        expect(root).to_have_attribute("data-soft-keyboard", "compact")
        expect(page.locator(".site-header")).to_be_hidden()
        field.evaluate("el => el.blur()")
        expect(dock).to_be_hidden()
        page.evaluate("setKeyboardViewport(null)")
        expect(dock).to_be_visible()
        expect(page.locator(".site-header")).to_be_visible()
        expect(field).to_have_value("keyboard draft")
        phone_edges(page)
        no_horizontal_scroll(page)

    # Android-style layout resizing uses the same controls and restores the shell.
    note = page.locator("#sentence-note")
    note.tap()
    page.set_viewport_size({"width": 390, "height": 470})
    expect(root).to_have_attribute("data-soft-keyboard", "open")
    expect(dock).to_be_hidden()
    in_viewport(page.get_by_role("button", name="保存批注"), 390, 470, touch=True)
    page.set_viewport_size({"width": 390, "height": 844})
    expect(dock).to_be_visible()
    page.get_by_role("button", name="保存批注").tap()
    expect(page.locator("#sentence-note-status")).to_have_text("已保存到本机")
    phone_edges(page)


def saved(page):
    raw = page.evaluate("key => localStorage.getItem(key)", KEY)
    return json.loads(raw) if raw else None


def check_transport(page, selector, width, height):
    nav = in_viewport(page.locator(".mobile-nav"), width, height)
    transport = in_viewport(page.locator(selector), width, height)
    assert transport["y"] + transport["height"] <= nav["y"] + 1, (nav, transport)
    return transport


def phone_layout(page, width, height):
    open_route(page, "library")
    phone_edges(page)
    brand = in_viewport(page.locator(".site-header .brand"), width, height, touch=True)
    expect(page.locator(".site-header .brand small")).to_have_text("Between")
    expect(page.locator(".site-header .brand small")).to_be_visible()
    expect(page.locator(".mobile-nav a")).to_have_text(["文库", "聆听", "研读", "札记"])
    no_horizontal_scroll(page)
    expect(page.locator(".ambient-backdrop")).to_be_hidden()
    in_viewport(page.locator("#library-search"), width, height, touch=True)
    for tab in page.locator(".mobile-nav a").all():
        in_viewport(tab, width, height, touch=True)
    board_choices = page.locator(".board-choice")
    expect(board_choices).to_have_count(9)
    board = page.locator(".board-picker").bounding_box()
    article = page.locator(".article-card").first.bounding_box()
    assert board["x"] + board["width"] < article["x"], (board, article)
    bounds = [choice.bounding_box() for choice in board_choices.all()]
    assert all(box["height"] >= 44 and box["width"] >= 44 for box in bounds)
    assert all(abs(box["x"] - bounds[0]["x"]) <= 1 for box in bounds)
    assert [box["y"] for box in bounds] == sorted({box["y"] for box in bounds})

    board_choices.last.tap()
    expect(page.locator("#catalog-heading")).to_contain_text("神话、寓言与经典")
    expect(board_choices.last).to_have_attribute("aria-current", "page")
    expect(board_choices.last).to_be_in_viewport()
    expect(page.locator(".article-card")).to_have_count(10)
    page.locator(".board-clear").tap()
    expect(page.locator(".board-clear")).to_have_attribute("aria-current", "page")

    open_route(page, f"listen/{CHAPTER}")
    expect(page.locator("#main")).to_have_css("padding-left", "0px")
    expect(page.locator("#main")).to_have_css("padding-bottom", "0px")
    expect(page.locator('.mobile-nav [data-nav="listen"]')).to_have_attribute("aria-current", "page")
    title = in_viewport(page.locator(".site-header .brand"), width, height, touch=True)
    assert abs(title["x"] - brand["x"]) <= 1 and abs(title["y"] - brand["y"]) <= 1
    assert title["y"] + title["height"] <= page.locator(".stage-topbar").bounding_box()["y"] + 1
    no_horizontal_scroll(page)
    check_transport(page, ".listen-dock", width, height)
    for control in page.locator(".transport-main button:visible").all():
        in_viewport(control, width, height, touch=True)
    stream = page.locator("#listen-stream")
    assert stream.bounding_box()["height"] >= (145 if height < 500 else 185)
    assert page.locator(".stage-topbar").bounding_box()["height"] <= 115
    after_scroll = stream.evaluate("""async (el) => {
        const dock = document.querySelector('.listen-dock');
        const before = dock.getBoundingClientRect().top;
        el.scrollTop = el.scrollHeight;
        await new Promise(resolve => requestAnimationFrame(resolve));
        return {before, after: dock.getBoundingClientRect().top, scrolled: el.scrollTop};
    }""")
    assert after_scroll["scrolled"] > 0 and abs(after_scroll["after"] - after_scroll["before"]) <= 1, (
        width, height, after_scroll
    )

    open_route(page, f"study/{CHAPTER}")
    expect(page.locator('.mobile-nav [data-nav="study"]')).to_have_attribute("aria-current", "page")
    title = in_viewport(page.locator(".site-header .brand"), width, height, touch=True)
    assert abs(title["x"] - brand["x"]) <= 1 and abs(title["y"] - brand["y"]) <= 1
    assert title["y"] + title["height"] <= page.locator(".study-header").bounding_box()["y"] + 1
    for tab in page.locator(".study-tab").all():
        in_viewport(tab, width, height, touch=True)
    for tab in STUDY_TABS:
        page.locator(f'.study-tab[data-tab="{tab}"]').tap()
        expect(page.locator("#study-body")).to_have_attribute("data-study-tab", tab)
        no_horizontal_scroll(page)
        check_transport(page, ".study-transport", width, height)

    open_route(page, "notebook")
    title = in_viewport(page.locator(".site-header .brand"), width, height, touch=True)
    assert abs(title["x"] - brand["x"]) <= 1 and abs(title["y"] - brand["y"]) <= 1
    no_horizontal_scroll(page)
    mini = in_viewport(page.locator("#mini-player"), width, height)
    nav = in_viewport(page.locator(".mobile-nav"), width, height)
    assert mini["y"] + mini["height"] <= nav["y"] + 1, (mini, nav)
    main = page.locator("#main").bounding_box()
    assert main["y"] + main["height"] <= mini["y"] + 1, (main, mini)
    page.locator(".site-info").tap()
    expect(page.locator('#main[data-route="about"]')).to_be_visible()
    no_horizontal_scroll(page)


def phone_interactions(page):
    open_route(page, "library")
    assert "编辑精选" not in page.locator("#main").inner_text()
    page.locator('.board-grid [data-category="c04"]').tap()
    expect(page.locator('#main[data-location="#/library?collection=c04"]')).to_be_visible()
    visited = []
    for number in (1, 2, 3):
        if number > 1:
            page.locator("#library-page").select_option(f"#/library?collection=c04&page={number}")
            expect(page.locator(f'#main[data-location$="page={number}"]')).to_be_visible()
        expect(page.locator(".article-card")).to_have_count(10)
        visited.extend(page.locator(".article-card").evaluate_all("els => els.map(el => el.dataset.chapter)"))
    assert visited == sorted(chapter["id"] for chapter in CHAPTERS if chapter["collection"] == "c04")
    page.locator("#catalog-filter-toggle").tap()
    expect(page.locator("#topic-filter, #sort-filter")).to_have_count(0)
    expect(page.get_by_label("按难度筛选")).to_be_visible()
    page.locator("#catalog-filter-toggle").tap()
    page.locator("#library-search").fill("冰岛")
    page.get_by_role("button", name="搜索", exact=True).tap()
    article = page.locator(f'.article-card[data-chapter="{CHAPTER}"]')
    expect(article).to_be_visible()
    assert saved(page) is None
    article.get_by_role("link", name="聆听", exact=True).tap()
    expect(page.locator(".listen-stage")).to_be_visible()

    page.get_by_role("button", name="同类篇目").tap()
    queue = page.locator("#listen-playlist")
    expect(queue.locator(".playlist-item[aria-current=page]")).to_be_visible()
    queue_ids = queue.locator(".playlist-item").evaluate_all("els => els.map(el => el.hash)")
    assert queue_ids == sorted(queue_ids)
    queue.get_by_role("button", name="关闭").tap()

    page.locator("#listen-options summary").tap()
    expect(page.get_by_label("播放方式")).to_have_value("chapter")
    page.get_by_label("播放速度").select_option("0.8")
    expect(page.get_by_label("播放速度")).to_have_value("0.8")
    expect(page.locator(".option-panel").get_by_role("button")).to_have_count(0)
    page.locator("#listen-options summary").tap()
    for label in ("后退十秒", "前进十秒"):
        expect(page.locator(".transport-main").get_by_role("button", name=label)).to_be_visible()

    stream = page.locator("#listen-stream")
    mark = stream.locator(".sent-card").nth(7).get_by_role("button", name="留待回听", exact=True)
    mark.scroll_into_view_if_needed()
    previous = stream.evaluate("el => el.scrollTop")
    mark.tap()
    expect(stream.locator(".sent-card").nth(7).get_by_role("button", name="已留待回听")).to_be_visible()
    assert previous > 0 and abs(stream.evaluate("el => el.scrollTop") - previous) <= 2

    page.locator('[data-action="listen-submode"][data-mode="bilingual"]').tap()
    full_translation = json.loads((ROOT / "data/meanings/c04-19.json").read_text())["paragraphs"]
    blocks = stream.locator(".subtitle-paragraph")
    assert blocks.locator(".sent-zh").all_text_contents() == full_translation
    assert stream.locator(".sent-en").all_text_contents() == [
        sentence["text"] for sentence in TIMINGS[CHAPTER]["sentences"]
    ]
    line = stream.locator(".sent-card").first
    start = float(line.get_attribute("data-start"))
    page.locator("#listen-play").tap()
    page.wait_for_function("start => Number(document.querySelector('#listen-seek').value) > start + 0.15", arg=start)
    page.locator('.mobile-nav [data-nav="study"]').tap()
    page.locator('.study-tab[data-tab="recite"]').tap()
    expect(page.locator("#study-play")).to_have_attribute("data-state", "playing")
    page.locator("#study-play").tap()
    page.locator('.study-tab[data-tab="read"]').tap()
    expect(page.locator("#study-points-heading")).to_have_text("本篇要点")
    word = page.locator('.study-point details[open] .word-token[data-word="sun"]').first
    word.tap()
    expect(page.locator("#word-dialog")).to_be_visible()
    page.get_by_role("button", name="加入生词本", exact=True).tap()
    expect(page.get_by_role("button", name="移出生词本", exact=True)).to_be_visible()
    page.get_by_role("button", name="关闭释义").tap()

    page.locator('.study-tab[data-tab="recite"]').tap()
    assert page.locator('#study-body [data-action="record-start"]').count() == 0
    expect(page.locator(".recitation-original").first).to_be_visible()
    expect(page.locator(".recitation-sheet .study-translation").first).to_be_hidden()
    page.get_by_role("button", name="中英对照", exact=True).tap()
    expect(page.locator(".recitation-sheet .study-translation").first).to_be_visible()
    first_bookmark = page.locator(".recitation-bookmark").first
    first_bookmark.tap()
    expect(first_bookmark).to_have_attribute("aria-pressed", "true")

    page.locator('.study-tab[data-tab="original"]').tap()
    page.locator("#annotation-toggle-0").tap()
    text = "手机布局回归测试"
    page.locator("#sentence-note").fill(text)
    assert not saved(page)["sessions"][CHAPTER].get("sentenceNotes")
    page.get_by_role("button", name="保存批注").tap()
    expect(page.locator("#sentence-note-status")).to_have_text("已保存到本机")
    page.reload()
    expect(page.locator(".study-shell")).to_be_visible()
    page.locator('.study-tab[data-tab="original"]').tap()
    page.locator("#annotation-toggle-0").tap()
    expect(page.locator("#sentence-note")).to_have_value(text)
    page.locator('.study-tab[data-tab="words"]').tap()
    card = page.locator("#study-body .note-card")
    expect(card.get_by_role("heading", name="sun")).to_be_visible()
    expect(card.locator(".notebook-phonetic")).to_have_text("[sʌn]")
    expect(card.locator(".notebook-senses li").first).to_contain_text("太阳")
    expect(page.locator("#study-body blockquote, #study-source")).to_have_count(0)
    card.get_by_role("button", name="移除生词 sun").tap()
    expect(page.locator("#study-body .vocabulary-card")).to_have_count(0)
    page.get_by_role("button", name="撤销").tap()
    expect(card.get_by_role("heading", name="sun")).to_be_visible()
    page.locator('.study-tab[data-tab="recite"]').tap()
    expect(first_bookmark).to_have_attribute("aria-pressed", "true")
    open_route(page, "notebook?view=notes")
    expect(page.locator(".note-card")).to_contain_text(text)
    open_route(page, "notebook?view=words")
    expect(page.locator(".vocabulary-card")).to_have_count(1)
    page.screenshot(path=str(ROOT / "qa/screenshots/notebook-vocabulary-phone.png"))


def seed(page, raw):
    page.context.add_init_script(f"""
        if (!sessionStorage.getItem("between-test-initialized")) {{
          localStorage.setItem({json.dumps(KEY)}, {json.dumps(raw)});
          sessionStorage.setItem("between-test-initialized", "yes");
        }}
    """)


def legacy_recovery(page):
    bounds = json.loads((ROOT / "data/legacy-chapter-bounds.json").read_text())["chapters"]
    old = next(chapter for chapter in bounds if chapter["id"] == "c01-01")
    paragraph = old["paragraphCount"] - 1
    session = {
        "position": old["duration"] - 1, "stage": 3, "note": "旧版测试笔记",
        "passage": paragraph, "drafts": {str(paragraph): {"first": "Original recall", "current": "Later"}},
        "events": [{"type": "reveal", "at": 1000, "stage": 3}],
        "marks": [], "listenRanges": [{"start": 0, "end": old["duration"] - 1}],
    }
    raw = json.dumps({"version": 2, "active": old["id"], "sessions": {old["id"]: session}, "clips": []})
    seed(page, raw)
    open_route(page, "library")
    expect(page.locator("#storage-warning")).to_be_hidden()
    assert page.evaluate("key => localStorage.getItem(key)", ARCHIVE) == raw
    record = saved(page)
    assert record["retired"]["sessions"][old["id"]] == session
    assert record["sessions"][old["id"]]["position"] == 0
    assert record["sessions"][old["id"]]["listenRanges"] == []
    open_route(page, f"notebook?view=notes&chapter={old['id']}")
    expect(page.get_by_text(session["note"], exact=True)).to_have_count(1)
    open_route(page, f"study/{old['id']}?tab=original&sentence=0")
    page.locator("#sentence-note").fill("已在新版保存")
    page.get_by_role("button", name="保存批注").tap()
    expect(page.locator("#sentence-note-status")).to_have_text("已保存到本机")
    assert saved(page)["sessions"][old["id"]]["note"] == session["note"]
    assert page.evaluate("key => localStorage.getItem(key)", ARCHIVE) == raw


def protected_import(page):
    seed(page, "{")
    open_route(page, "library")
    expect(page.locator("#storage-warning")).to_be_visible()
    expect(page.locator("#storage-export-raw")).to_be_visible()
    incoming = {"version": 2, "active": None, "sessions": {}, "clips": []}
    file = {"name": "backup.json", "mimeType": "application/json", "buffer": json.dumps(incoming).encode()}
    page.locator("#import-file").set_input_files(file)
    expect(page.locator("#confirm-import")).to_be_visible()
    assert page.evaluate("key => localStorage.getItem(key)", KEY) == "{"
    page.get_by_role("button", name="保留当前", exact=True).tap()
    assert page.evaluate("key => localStorage.getItem(key)", KEY) == "{"
    page.locator("#import-file").set_input_files([])
    page.locator("#import-file").set_input_files(file)
    expect(page.locator("#confirm-import")).to_be_visible()
    page.get_by_role("button", name="确认替换", exact=True).tap()
    expect(page.locator("#storage-warning")).to_be_hidden()
    assert saved(page) == incoming


def desktop_layout(page, width):
    open_route(page, "library")
    expect(page.locator("h1")).to_have_text("文库", use_inner_text=True)
    backdrop = page.locator(".ambient-backdrop")
    expect(backdrop).to_be_visible()
    scene_name = "rain-window" if page.locator("html").get_attribute("data-theme") == "dark" else "maple-mist"
    assert backdrop.locator("img").evaluate("""async (image, name) => {
        await image.decode();
        return image.currentSrc.includes(`/build/art/${name}.`) && image.naturalWidth > 1000;
    }""", scene_name)
    expect(page.locator(".board-choice")).to_have_count(9)
    assert page.locator(".site-header").bounding_box()["x"] == 0
    page.locator('.board-choice[data-category="c04"]').click()
    expect(page.locator("#catalog-heading")).to_contain_text("地理与旅行")
    expect(page.locator('.board-choice[data-category="c04"]')).to_be_visible()
    expect(page.locator(".article-card")).to_have_count(10)
    no_horizontal_scroll(page)

    open_route(page, f"listen/{CHAPTER}")
    expect(page.locator(".top-nav")).to_be_visible()
    expect(page.locator(".mobile-nav")).to_be_hidden()
    if width > 1100:
        expect(page.locator(".playlist-rail")).to_be_visible()
        assert page.locator(".playlist-rail").bounding_box()["x"] > page.locator(".listen-stage").bounding_box()["x"]
    else:
        expect(page.locator(".playlist-rail")).to_be_hidden()
        page.get_by_role("button", name="同类篇目").click()
        expect(page.locator("#listen-playlist")).to_be_visible()
        page.locator("#listen-playlist").get_by_role("button", name="关闭").click()
    page.locator('[data-mode="bilingual"]').click()
    first = page.locator(".subtitle-paragraph").first
    expect(first.locator(".sent-zh")).to_be_visible()
    if width >= 1440:
        assert first.locator(".sent-zh").bounding_box()["x"] > first.locator(".subtitle-english").bounding_box()["x"]
    no_horizontal_scroll(page)

    open_route(page, f"study/{CHAPTER}")
    expect(page.locator(".study-rail")).to_be_visible()
    expect(page.locator(".study-tab")).to_have_count(4)
    no_horizontal_scroll(page)
    open_route(page, "notebook")
    expect(page.locator(".notebook-empty")).to_be_visible()
    expect(page.locator("#mini-player")).to_be_visible()
    assert scene_name in page.locator(".notebook-view .heading-scene img").evaluate(
        "async image => { await image.decode(); return image.currentSrc; }"
    )
    no_horizontal_scroll(page)


def run_case(browser, size, check, *, mobile=True, theme="light"):
    width, height = size
    context = browser.new_context(
        viewport={"width": width, "height": height}, is_mobile=mobile,
        has_touch=mobile, reduced_motion="reduce", color_scheme=theme,
    )
    try:
        page = context.new_page()
        page.set_default_timeout(5000)
        errors, network, desktop_images = [], [], []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.on("request", lambda request: network.append(request.url)
                if request.url.startswith(("http:", "https:")) else None)
        page.on("request", lambda request: desktop_images.append(request.url)
                if "/build/art/maple-mist." in request.url or "/build/art/rain-window." in request.url else None)
        check(page)
        assert not errors, errors
        assert not network, network
        if mobile:
            assert not desktop_images, desktop_images
    finally:
        context.close()


if __name__ == "__main__":
    choices = [os.environ.get("BETWEEN_BROWSER"), shutil.which("chromium"),
               "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"]
    executable = next((p for p in choices if p and Path(p).exists()), None)
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(**({"executable_path": executable} if executable else {}))
        for size in PHONE_SIZES:
            for theme in ("light", "dark"):
                run_case(browser, size, lambda page: phone_layout(page, *size), theme=theme)
            print(f"PASS: {size[0]}×{size[1]} light and dark", flush=True)
        for check in (blind_touch_lookup, mobile_text_selection, phone_keyboard, phone_interactions, legacy_recovery, protected_import):
            run_case(browser, (390, 844), check)
            print(f"PASS: {check.__name__}", flush=True)
        for size in ((820, 900), (1024, 768), (1440, 1000), (1920, 1080)):
            for theme in ("light", "dark"):
                run_case(browser, size, lambda page: desktop_layout(page, size[0]), mobile=False, theme=theme)
            print(f"PASS: desktop {size[0]}×{size[1]} light and dark", flush=True)
        browser.close()
