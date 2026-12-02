"""Verify the commentary layout, theme overrides, and native word highlighting."""

import json
import os
from pathlib import Path
import shutil

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[2]
ENTRY = (ROOT / "dist/index.html").as_uri()
OUTPUT = ROOT / "qa/screenshots/ui-redesign/after"
OUTPUT.mkdir(parents=True, exist_ok=True)
CHAPTER = "c04-19"
READ = f"study/{CHAPTER}?tab=read&paragraph=0"
LISTEN = f"listen/{CHAPTER}"
TIMING = json.loads((ROOT / "data/timings.json").read_text())[CHAPTER]
EDITORIAL = json.loads((ROOT / "data/learning-editorial.json").read_text())[CHAPTER]
WORD_TIMINGS = ROOT / "data/word-timings.json"
MEANING = json.loads((ROOT / f"data/meanings/{CHAPTER}.json").read_text())["paragraphs"]
ROUTES = {
    "welcome": "welcome",
    "library": "library",
    "board": "library?collection=c04&page=2",
    "listen": LISTEN,
    "study": READ,
    "recite": f"study/{CHAPTER}?tab=recite",
    "transfer": f"study/{CHAPTER}?tab=transfer",
    "notes": f"study/{CHAPTER}?tab=notes",
    "words": f"study/{CHAPTER}?tab=words",
    "notebook": "notebook",
    "about": "about",
}


def route(page, destination):
    page.evaluate("(path) => location.hash = path", "#/" + destination)
    expect(page.locator(f'#main[data-location="#/{destination}"]')).to_have_attribute("aria-busy", "false")


def screenshot(page, name):
    page.evaluate("() => document.fonts.ready")
    page.screenshot(path=str(OUTPUT / f"{name}.png"), animations="disabled")


def commentary(page, width):
    route(page, READ)
    page.evaluate("() => document.fonts.ready")
    body = page.locator("#study-body")
    tabs = page.locator(".study-rail")
    tab_positions = tabs.locator("button").evaluate_all(
        "(buttons) => buttons.map(button => button.getBoundingClientRect().top)"
    )
    assert max(tab_positions) - min(tab_positions) < 2, tab_positions
    assert tabs.evaluate("""(el) => el.getBoundingClientRect().bottom
        <= document.querySelector('#study-body').getBoundingClientRect().top + 1""")
    passage = EDITORIAL["passages"][0]
    expect(body.locator(".passage-overview h2")).to_have_text(passage["title"])
    assert body.locator(".passage-overview li").all_text_contents() == [
        step.strip() for step in passage["structure"].split("→")
    ]
    expect(body.get_by_text(passage["objective"], exact=True)).to_be_visible()
    expect(body.get_by_text(passage["rationale"], exact=True)).to_be_visible()
    expect(body.locator(".reading-question h3")).to_have_text(passage["question"]["prompt"])
    expect(body.locator("#reading-answer")).not_to_have_attribute("open", "")
    expect(body.locator("#reading-meaning")).not_to_have_attribute("open", "")
    expect(body.locator("#reading-answer ul")).to_be_hidden()
    for kind in ("词语语境", "短语", "听"):
        assert body.locator(".margin-note").get_by_text(kind, exact=True).count() > 0
    assert body.locator(".commentary-prose .hl").count() >= len(passage["phrases"])
    row = body.locator(".commentary-row").filter(has=page.locator(".commentary-notes")).first
    prose, note = row.evaluate("""(el) => [".commentary-prose", ".commentary-notes"]
        .map(selector => el.querySelector(selector).getBoundingClientRect().toJSON())""")
    if width >= 1000:
        assert abs(prose["y"] - note["y"]) < 2 and note["x"] > prose["x"], (prose, note)
    else:
        assert note["y"] >= prose["y"] + prose["height"], (prose, note)

    nav = body.locator(".paragraph-nav")
    expect(nav.locator(":scope > *")).to_have_count(20)
    expect(nav.locator('[aria-current="page"]')).to_have_attribute("aria-label", "第 1 段，有词语语境")
    transport = page.locator(".reading-transport")
    expect(transport.locator(".primary")).to_have_count(1)
    expect(transport.get_by_text(passage["output"]["prompt"], exact=True)).to_be_visible()
    expect(transport.get_by_text(passage["output"]["purpose"], exact=True)).to_be_visible()
    body.locator("#reading-answer summary").click()
    expect(body.locator("#reading-answer p")).to_have_text(passage["question"]["answer"])
    assert body.locator("#reading-answer li").all_text_contents() == passage["question"]["evidence"]
    body.locator("#reading-meaning summary").click()
    expect(body.locator("#reading-meaning p")).to_have_text(MEANING[0])
    layout = body.evaluate("""async (el) => {
        const dock = document.querySelector('.reading-transport');
        const nextFrame = () => new Promise(resolve => requestAnimationFrame(resolve));
        await nextFrame();
        const before = dock.getBoundingClientRect().top;
        const initialScroll = el.scrollTop;
        el.scrollTop = 0;
        el.scrollTop = initialScroll === 0 ? el.scrollHeight : 0;
        await nextFrame();
        const after = dock.getBoundingClientRect();
        return {before, after: after.top, dockBottom: after.bottom,
            bodyBottom: el.getBoundingClientRect().bottom, viewport: innerHeight,
            initialScroll, lastScroll: el.scrollTop};
    }""")
    assert layout["lastScroll"] != layout["initialScroll"] or layout["initialScroll"] == 0, layout
    assert abs(layout["after"] - layout["before"]) <= 1, layout
    assert layout["bodyBottom"] <= layout["after"] + 1, layout
    assert layout["dockBottom"] <= layout["viewport"] + 1, layout

    nav.locator('a[href$="paragraph=1"]').click()
    expect(nav.locator('[aria-current="page"]')).to_have_attribute("href", f"#/study/{CHAPTER}?tab=read&paragraph=1")
    expect(body.locator(".passage-overview, .reading-question, .reading-output")).to_have_count(0)
    expect(body.locator(".commentary-prose").first).to_be_visible()
    assert body.locator(".margin-note-heading strong").all_text_contents() == [
        "词语语境"
    ] * body.locator(".margin-note").count()
    assert body.locator(".study-preview").first.locator(".preview-copy").evaluate(
        "(el) => getComputedStyle(el).maskImage !== 'none'"
    )

    route(page, f"study/{CHAPTER}?tab=recite")
    expect(page.locator('[id^="recite-paragraph-"] .lesson-prose').first).to_be_hidden()


def word_playback(page, setting_screenshot):
    route(page, LISTEN)
    expect(page.locator(".subtitle-section h2").first).to_have_text(EDITORIAL["groups"][0]["gist"])
    expect(page.locator("#listen-seek")).to_have_count(1)
    expect(page.locator("#main .primary")).to_have_count(1)
    page.locator('[data-mode="blind"]').click()
    expect(page.locator("#listen-stream")).to_have_attribute("data-mode", "blind")
    assert "按住句子可查看英文" not in page.locator("#listen-stream").inner_text()
    page.locator('[data-mode="en"]').click()
    expect(page.locator("#listen-stream")).to_have_attribute("data-mode", "en")
    page.locator("#listen-options summary").click()
    settings = page.locator(".option-panel")
    expect(settings.locator("select")).to_have_count(3)
    assert "词级高亮为近似" not in settings.inner_text()
    assert "尚待人工听审" not in settings.inner_text()
    panel = settings.bounding_box()
    viewport = page.viewport_size
    assert panel["x"] >= 0 and panel["y"] >= 0
    assert panel["x"] + panel["width"] <= viewport["width"] + 1
    assert panel["y"] + panel["height"] <= viewport["height"]
    assert all(select.bounding_box()["height"] >= 44 for select in settings.locator("select").all())
    screenshot(page, setting_screenshot)
    page.locator("#listen-options summary").click()
    sentence = page.locator(".sent-en").first
    first_paragraph = page.locator(".subtitle-paragraph").first
    assert sentence.bounding_box()["width"] >= first_paragraph.bounding_box()["width"] * 0.7
    expect(sentence).to_have_accessible_name(TIMING["sentences"][0]["text"])
    assert sentence.locator('.w:not([aria-hidden="true"])').count() == 0
    first_node = sentence.locator(".w").first.element_handle()
    page.locator("#listen-play").click()
    current = page.locator(".sent-card.is-current .w--now")
    expect(current).to_have_count(1)
    initial = current.inner_text()
    page.wait_for_function(
        "(word) => document.querySelector('.sent-card.is-current .w--now')?.textContent !== word && document.querySelector('.w--past')",
        arg=initial,
    )
    assert first_node.evaluate("(word) => word === document.querySelector('#listen-stream .w')")
    page.wait_for_function("""() => {
        const el = document.querySelector('.sent-card.is-current .w--now');
        if (!el) return false;
        const style = getComputedStyle(el);
        return style.textDecorationLine === 'none' && Number(style.scale) > 1
            && style.color !== getComputedStyle(el.closest('.sent-en')).color;
    }""")
    page.locator("#listen-play").click()
    expect(page.locator("#listen-play")).to_have_attribute("data-state", "paused")


def packaged_word_clock(page):
    if not WORD_TIMINGS.is_file():
        return
    entry = json.loads(WORD_TIMINGS.read_text())[CHAPTER]
    sentence = TIMING["sentences"][0]
    words = entry["sentences"][0]
    weights = [sum(letter.isalnum() for letter in word["w"]) for word in words]
    total = sum(weights)
    duration = sentence["end"] - sentence["start"]
    for index, word in enumerate(words):
        sample = round((word["start"] + word["end"]) / 2, 1)
        approximate_start = sentence["start"] + duration * sum(weights[:index]) / total
        approximate_end = approximate_start + duration * weights[index] / total
        if word["start"] + 0.02 < sample < word["end"] - 0.02 and not approximate_start <= sample < approximate_end:
            break
    else:
        raise AssertionError("Need a sample where the model clock and the estimate differ")
    page.locator("#listen-seek").evaluate("""(el, time) => {
        el.value = String(time);
        el.dispatchEvent(new Event('input', {bubbles: true}));
    }""", sample)
    expect(page.locator(".sent-card.is-current .w--now")).to_have_text(word["w"])


def local_fonts(page):
    loaded = page.evaluate("""async () => {
        const [latin, headings] = await Promise.all([
            document.fonts.load('400 1rem "Between Serif"', "Reykjavík"),
            document.fonts.load('400 1rem "Between Headings"', "句间"),
        ]);
        return [latin[0]?.status, headings[0]?.status];
    }""")
    assert loaded == ["loaded", "loaded"]


def special_preferences(browser):
    for width in (999, 1000):
        page = browser.new_page(viewport={"width": width, "height": 900})
        page.goto(ENTRY + "#/" + READ)
        commentary(page, width)
        page.close()

    page = browser.new_page(viewport={"width": 1280, "height": 900})
    page.goto(ENTRY + "#/" + READ)
    route(page, READ)
    local_fonts(page)
    assert page.locator('meta[name="theme-color"]').count() == 2
    assert sorted(page.locator('meta[name="theme-color"]').evaluate_all(
        "(tags) => tags.map(tag => tag.content.toLowerCase())"
    )) == ["#1b1814", "#f4eee1"]
    page.locator("#theme-toggle").click()
    expect(page.locator("html")).to_have_attribute("data-theme", "dark")
    assert page.locator("html").evaluate("(el) => getComputedStyle(el).colorScheme") == "dark"
    route(page, "library")
    expect(page.locator("#main h1")).to_have_css("color", "rgb(241, 231, 214)")
    page.reload()
    expect(page.locator("html")).to_have_attribute("data-theme", "dark")
    route(page, READ)
    page.emulate_media(contrast="more", reduced_motion="reduce")
    assert page.locator("html").evaluate("""(el) => {
        const s = getComputedStyle(el);
        return s.getPropertyValue('--line').trim() === s.getPropertyValue('--line-strong').trim()
          && s.getPropertyValue('--muted').trim() === s.getPropertyValue('--ink-2').trim();
    }""")
    page.emulate_media(forced_colors="active", reduced_motion="reduce")
    page.locator(".paragraph-cell").first.focus()
    page.keyboard.press("Tab")
    focused = page.locator(".paragraph-cell").nth(1)
    expect(focused).to_be_focused()
    expect(focused).to_have_css("outline-width", "2px")
    expect(focused).to_have_css("outline-style", "solid")
    page.close()


with sync_playwright() as playwright:
    executables = [os.environ.get("BETWEEN_BROWSER"), shutil.which("chromium"),
                   "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"]
    executable = next((x for x in executables if x and Path(x).is_file()), None)
    browser = playwright.chromium.launch(
        **({"executable_path": executable} if executable else {}), args=["--no-sandbox"]
    )
    for form, width, height in (("desktop", 1440, 1000), ("phone", 390, 844)):
        for theme in ("light", "dark"):
            touch = form == "phone"
            context = browser.new_context(
                viewport={"width": width, "height": height},
                is_mobile=touch, has_touch=touch, color_scheme=theme, reduced_motion="reduce",
            )
            page = context.new_page()
            errors = []
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.goto(ENTRY)
            for name, destination in ROUTES.items():
                route(page, destination)
                assert page.locator("#main .primary:visible").count() <= 1, destination
                assert page.locator("#main").evaluate("(el) => el.scrollWidth <= el.clientWidth + 1")
                screenshot(page, f"{form}-{theme}-{name}")
            commentary(page, width)
            word_playback(page, f"{form}-{theme}-playback-settings")
            packaged_word_clock(page)
            screenshot(page, f"{form}-{theme}-word-highlight")
            assert not errors, errors
            context.close()
            print(f"{form}/{theme}: {len(ROUTES) + 2} screenshots and UI checks passed", flush=True)
    special_preferences(browser)
    browser.close()
