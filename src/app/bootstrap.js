import { applyTheme, toggleTheme } from "../shared/theme.js";
import { english as englishMarkup } from "../shared/english.js";
import {
  wordKey,
  sourceQuoteFor,
  toggleMark,
  contextFor,
  toggleWordContext,
  wordContextKey,
  markAt,
} from "../domain/learning.js";
import { mountWelcome } from "../features/welcome/motion.js";
import { mountLibrary, mountCatalog } from "../features/library/motion.js";
import {
  catalog,
  collections,
  art,
  dictionary,
  loadChapter,
  loadDictionary,
} from "../infrastructure/catalog.js";
import { createStorage, download } from "../infrastructure/storage.js";
import { createPlayer } from "../infrastructure/player.js";
import { createRecorder } from "../infrastructure/recorder.js";
import {
  sessionFor,
  saveAttempt,
  toggleClip,
  validateState,
  retireMissing,
  mergeListeningRange,
  hasListenedFully,
} from "../domain/session.js";
import { welcome } from "../features/welcome/views.js";
import {
  commuteHub,
  commutePlayer,
  ferryPanel,
  lotSlip,
} from "../features/commute/views.js";
import { activeParagraph, activeSentence } from "../domain/learning.js";
import { setPref } from "../domain/session.js";
import { mountMascots } from "./mascot.js";
import { library, story, browse } from "../features/library/views.js";
import { room, updateRoomPlayback } from "../features/room/views.js";
import { notebook } from "../features/notebook/views.js";
import { about, colors } from "../features/about/views.js";
import { time, pad, routeLink, esc, action } from "../shared/ui.js";
import { shell } from "./shell.js";
import { parseRoute } from "./router.js";
export async function bootstrap() {
  let local;
  try {
    local = window.localStorage;
  } catch {
    local = {
      getItem() {
        throw Error("Unavailable");
      },
    };
  }
  const storage = createStorage(catalog, local);
  let state = storage.state,
    route,
    chapter,
    revealed = false,
    focused = false,
    pendingImport = null,
    toastTimer,
    playback = null,
    selectedWord = null,
    selectedContext = null,
    wordOpener = null,
    wordMode = false,
    wordHistory = false,
    wordLocation = "",
    wordNavigation = null,
    reviewRequest = 0,
    navigation = 0,
    importRequest = 0,
    selectedMark = null,
    markPage = 0,
    pendingStage = null,
    commuteText = false,
    playOrigin = null,
    dockClosed = false,
    dockCollapsed = false,
    dockPos = null,
    tokenPos = null,
    ferryBoard = null,
    ferryPages = {},
    lastLot = null,
    lyricsHold = 0,
    tipTimer;
  document.querySelector("#app").innerHTML = shell();
  const $ = (id) => document.getElementById(id);
  function notify(message) {
    $("toast").textContent = message;
    $("toast").hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => ($("toast").hidden = true), 3500);
  }
  // 归档提示留到第一次切换页面；暂停保存的警告则一直显示。
  let notice = storage.notice;
  function showStorage() {
    $("storage-warning").hidden = !storage.blocked && !notice;
    $("storage-warning").textContent = storage.blocked
      ? storage.message
      : notice;
  }
  function save() {
    const saved = storage.save(state);
    showStorage();
    return saved;
  }
  const recorder = createRecorder(catalog, (recording, tick) => {
    if (
      route?.name !== "room" ||
      !chapter?.paragraphs ||
      state.sessions[chapter.id]?.stage !== 3 ||
      $("main").dataset.route !== `room/${chapter.id}` ||
      $("main").getAttribute("aria-busy") === "true"
    )
      return;
    if (tick) {
      if ($("record-elapsed"))
        $("record-elapsed").textContent = time(recording.elapsed);
    } else rerenderRoom();
  });
  const player = createPlayer(
    (status) => {
      playback = status;
      if (route?.name === "commute" && route.id === status.chapter?.id)
        updateCommute(status);
      document.body.dataset.playing = String(!status.paused);
      if (!status.paused && recorder.state.activeId) recorder.pause();
      if (!status.chapter) return;
      const back = `#/${playOrigin === "commute" ? "commute" : "room"}/${status.chapter.id}`;
      $("player").hidden = dockClosed;
      document.body.classList.toggle("has-player", !dockClosed);
      $("player").dataset.origin = playOrigin || "study";
      $("track-title").textContent = status.chapter.titleZh;
      $("track-title").href = back;
      $("player-return").href = back;
      $("player-return").textContent =
        playOrigin === "commute" ? "回到船上 ↗" : "回到书斋 ↗";
      $("track-number").textContent = pad(status.chapter.number);
      $("play").dataset.state = status.paused ? "paused" : "playing";
      $("play").setAttribute("aria-label", status.paused ? "播放" : "暂停");
      $("seek").max = status.duration;
      $("seek").value = status.position;
      $("elapsed").textContent = time(status.position);
      $("duration").textContent = time(status.duration);
      $("speed-now").textContent = `${status.rate.toFixed(1)}×`;
      $("player")
        .querySelectorAll("[data-rate]")
        .forEach((b) =>
          b.setAttribute(
            "aria-pressed",
            String(+b.dataset.rate === status.rate),
          ),
        );
      $("loop").setAttribute("aria-pressed", String(status.loop));
      $("playback-range").textContent = status.range
        ? `选段 ${time(status.range.start)}—${time(status.range.end)} · ${time(status.range.end - status.range.start)}`
        : `整篇 · ${time(status.duration)}`;
      $("range-controls").hidden = !status.range;
      $("range-loop").disabled = !status.range;
      $("full-playback").disabled = !status.range;
      $("range-loop").setAttribute("aria-pressed", String(status.rangeLoop));
      $("range-loop").textContent = status.rangeLoop
        ? "停止重复这段"
        : "重复这段";
      $("audio-status").textContent = status.message;
      if (route?.name === "room" && chapter?.id === status.chapter.id)
        updateRoomPlayback(
          $("main"),
          chapter,
          sessionFor(state, chapter.id),
          status.position,
          status.paused,
        );
    },
    (id, position) => {
      sessionFor(state, id).position = position;
      save();
    },
    (id, start, end) =>
      mergeListeningRange(
        sessionFor(state, id),
        start,
        end,
        catalog.find((c) => c.id === id).duration,
      ),
  );
  // 行舟播放器：整篇播放，只在原处更新圆环、时间与当前段落，不重绘页面。
  function updateCommute(status) {
    const root = $("main").querySelector(".commute-player");
    if (!root || !chapter) return;
    const duration = status.duration || chapter.duration || 1;
    root.style.setProperty(
      "--p",
      Math.max(0, Math.min(1, status.position / duration)).toFixed(4),
    );
    root.dataset.playing = String(!status.paused);
    const set = (id, text) => {
      const el = $(id);
      if (el && el.textContent !== text) el.textContent = text;
    };
    set("cp-elapsed", time(status.position));
    set("cp-remaining", `-${time(Math.max(0, duration - status.position))}`);
    const toggle = $("cp-toggle");
    if (toggle) {
      toggle.setAttribute("aria-label", status.paused ? "播放" : "暂停");
      toggle.dataset.state = status.paused ? "paused" : "playing";
    }
    const sentence =
      chapter.timing?.sentences?.[activeSentence(chapter, status.position)];
    const p = sentence
      ? sentence.paragraph
      : activeParagraph(chapter, status.position);
    const line = sentence ? sentence.text : chapter.paragraphs?.[p];
    const text = $("cp-line");
    const key = sentence ? `${p}:${sentence.start}` : String(p);
    if (text && text.dataset.line !== key) {
      text.dataset.line = key;
      text.dataset.paragraph = String(p);
      text.innerHTML =
        p >= 0 && line
          ? englishFor(line, chapter, p)
          : "<span>开场或停顿，原文稍后出现。</span>";
    }
    // 歌词式原文：当前句点亮并滚到中间；用户刚手动滑过就先不抢位置。
    const lyrics = $("cp-lyrics");
    const index = chapter.timing?.sentences?.length
      ? activeSentence(chapter, status.position)
      : p;
    if (lyrics && index >= 0) {
      const lit = lyrics.querySelector("li.is-current");
      const line = lyrics.querySelector(`li[data-line="${index}"]`);
      if (lit !== line) {
        lit?.classList.remove("is-current");
        line?.classList.add("is-current");
        if (line && Date.now() > lyricsHold)
          lyrics.scrollTo({
            top:
              line.offsetTop - lyrics.clientHeight / 2 + line.offsetHeight / 2,
            behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
              ? "auto"
              : "smooth",
          });
      }
    }
    const seek = $("cp-seek");
    if (seek && document.activeElement !== seek) {
      seek.max = String(duration);
      seek.value = String(status.position);
    }
    root
      .querySelector(".cp-loop")
      ?.setAttribute("aria-pressed", String(status.loop));
    const s = sessionFor(state, chapter.id);
    const mark = $("commute-mark");
    if (mark) {
      const on = markAt(s, status.position, chapter.duration) >= 0;
      mark.setAttribute("aria-pressed", String(on));
      mark.querySelector("span").textContent = on
        ? "已标记 · 再点取消"
        : "没听懂";
    }
  }
  const english = (text, source = {}) =>
    englishMarkup(
      text,
      state.words || [],
      dictionary,
      (w) => wordKey(w, dictionary),
      {
        chapter: source.chapter?.id,
        paragraph: source.paragraph,
        offset:
          source.chapter?.paragraphs?.[source.paragraph]?.indexOf(text) >= 0
            ? source.chapter.paragraphs[source.paragraph].indexOf(text)
            : 0,
        at: source.chapter
          ? (w, offset) =>
              contextFor(
                source.chapter,
                source.paragraph,
                w,
                offset +
                  Math.max(
                    0,
                    source.chapter.paragraphs?.[source.paragraph]?.indexOf(
                      text,
                    ) ?? 0,
                  ),
              )
          : null,
        records: source.chapter
          ? (state.wordContexts || []).filter(
              (r) =>
                r.chapter === source.chapter.id &&
                r.paragraph === source.paragraph,
            )
          : [],
      },
    );
  const englishFor = (text, c, paragraph) =>
    english(text, { chapter: c, paragraph });
  function applyMascot() {
    const off = state.prefs?.mascot === false;
    document.body.dataset.mascot = off ? "off" : "on";
    const toggle = $("mascot-toggle");
    if (toggle) {
      toggle.textContent = off ? "请墨墨回来" : "让墨墨休息";
      toggle.setAttribute("aria-pressed", String(!off));
    }
  }
  // 书斋里没有底部播放条：唯一的播放器节点在听读室内嵌入左侧（手机为步骤栏），
  // 离开时放回原处。移动同一节点，播放与监听都不中断。
  function showVolume(state) {
    if (!state) return;
    const quiet = state.muted || state.volume === 0;
    $("mute").setAttribute("aria-pressed", String(quiet));
    $("mute").setAttribute("aria-label", quiet ? "取消静音" : "静音");
    $("mute").textContent = quiet ? "取消静音" : "静音";
    $("player").dataset.quiet = String(quiet);
    $("volume").value = String(state.muted ? 0 : state.volume);
  }
  // 收起：书斋卷成奏折，行舟化作系在岸边的小船；点一下再展开。
  function collapseDock(on) {
    dockCollapsed = on;
    $("loop-tip").hidden = true;
    $("player").classList.toggle("is-collapsed", on);
    $("player")
      .querySelectorAll("details[open]")
      .forEach((d) => (d.open = false));
    placeDock();
    (on ? $("dock-token") : $("dock-collapse")).focus({ preventScroll: true });
  }
  // 播放器浮在页面上，页脚末行只为真正挡住它的部分让位：
  // 播放器靠在一侧且旁边还放得下一行字，就把字挪到旁边；否则才垫出播放器本身的高度。
  function fitFooter() {
    const dock = $("player");
    const fine = document.querySelector(".footer-fine");
    const body = document.body.style;
    for (const name of ["--fine-l", "--fine-r", "--dock-pad"])
      body.removeProperty(name);
    if (dock.hidden || dock.parentElement !== $("app") || !fine) return;
    const d = dock.getBoundingClientRect();
    const f = fine.getBoundingClientRect();
    if (
      d.bottom < innerHeight - 18 - f.height ||
      d.right < f.left ||
      d.left > f.right
    )
      return;
    // 收起的小像只占一角：窄屏上旁边留得下一百多像素就让字绕开，
    // 不再为它垫出整条空白。
    const room = dockCollapsed ? 120 : 220;
    if (d.left - f.left >= room)
      body.setProperty("--fine-r", `${Math.ceil(f.right - d.left + 12)}px`);
    else if (f.right - d.right >= room)
      body.setProperty("--fine-l", `${Math.ceil(d.right - f.left + 12)}px`);
    else
      body.setProperty("--dock-pad", `${Math.ceil(innerHeight - d.top + 8)}px`);
  }
  new ResizeObserver(fitFooter).observe($("player"));
  // 音量与播放工具一次只开一个；点到别处就合上。
  $("player").addEventListener(
    "toggle",
    (e) => {
      if (e.target.open)
        $("player")
          .querySelectorAll("details[open]")
          .forEach((d) => d !== e.target && (d.open = false));
    },
    true,
  );
  function showTip(text, event, anchor) {
    const box = anchor.getBoundingClientRect();
    const tip = $("loop-tip");
    tip.textContent = text;
    tip.style.left = `${Math.round(event.clientX || box.left + box.width / 2)}px`;
    tip.style.top = `${Math.round(event.clientY || box.top)}px`;
    tip.hidden = false;
    tip.classList.remove("is-shown");
    void tip.offsetWidth;
    tip.classList.add("is-shown");
    clearTimeout(tipTimer);
    tipTimer = setTimeout(() => (tip.hidden = true), 1400);
  }
  // 渡口签牌：亮起所选渡口，并把江面划到那里。
  function showFerry(board, scroll) {
    ferryBoard = board;
    $("main")
      .querySelectorAll("[data-action='ferry-board']")
      .forEach((b) => {
        b.setAttribute("aria-pressed", String(b.dataset.board === board));
        if (b.dataset.board === board)
          b.parentElement.scrollLeft = b.offsetLeft - 16;
      });
    const landing = $(`ferry-${board}`);
    // 竖屏只停靠当前渡口；桌面仍是一整幅可横向划动的江面。
    $("main")
      .querySelectorAll(".landing")
      .forEach((l) => l.toggleAttribute("data-current", l === landing));
    if (!landing || !scroll) return;
    const river = landing.closest(".ferry-river");
    river.scrollTo({
      left: landing.offsetLeft - 12,
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    });
  }
  function closeDock() {
    dockClosed = true;
    $("player").hidden = true;
    document.body.classList.remove("has-player");
  }
  // 浮动播放器可以按住把手拖到任何位置；只在听读室之外生效。
  // 展开的播放条与收起的小像各记各的位置，切换时互不挪动。
  function placeDock() {
    const dock = $("player");
    const pos = dockCollapsed ? tokenPos : dockPos;
    fitFooter();
    if (!pos || dock.parentElement !== $("app")) {
      dock.style.removeProperty("left");
      dock.style.removeProperty("top");
      dock.classList.remove("is-moved");
      return;
    }
    const box = dock.getBoundingClientRect();
    const x = Math.max(8, Math.min(innerWidth - box.width - 8, pos.x));
    const y = Math.max(8, Math.min(innerHeight - box.height - 8, pos.y));
    const style = getComputedStyle(dock);
    dock.style.left = `${x - parseFloat(style.marginLeft || 0)}px`;
    dock.style.top = `${y - parseFloat(style.marginTop || 0)}px`;
    dock.classList.add("is-moved");
    fitFooter();
  }
  // 按住播放器任意空白处都能拖动；按钮、进度条、音量与链接照常使用。
  // 收起后的小像本身就是把手：移动超过 4 像素算拖动，否则松手即展开。
  $("player").addEventListener("pointerdown", (e) => {
    const dock = $("player");
    if (
      dock.parentElement !== $("app") ||
      e.button !== 0 ||
      (e.target.closest(
        "button, a, input, select, summary, label, .player-options",
      ) &&
        !e.target.closest(".dock-token"))
    )
      return;
    const box = dock.getBoundingClientRect();
    const start = { x: e.clientX, y: e.clientY };
    const dx = e.clientX - box.left;
    const dy = e.clientY - box.top;
    let dragging = false;
    const move = (ev) => {
      if (!dragging) {
        if (Math.hypot(ev.clientX - start.x, ev.clientY - start.y) < 4) return;
        dragging = true;
        dock.classList.add("is-dragging");
      }
      ev.preventDefault();
      const at = { x: ev.clientX - dx, y: ev.clientY - dy };
      if (dockCollapsed) tokenPos = at;
      else dockPos = at;
      placeDock();
    };
    const end = () => {
      // 拖动后紧跟的那次 click 不算展开。
      if (dragging) {
        addEventListener("click", swallow, true);
        setTimeout(() => removeEventListener("click", swallow, true));
      }
      dock.classList.remove("is-dragging");
      removeEventListener("pointermove", move);
      removeEventListener("pointerup", end);
      removeEventListener("pointercancel", end);
    };
    addEventListener("pointermove", move);
    addEventListener("pointerup", end);
    addEventListener("pointercancel", end);
  });
  const swallow = (e) => {
    e.stopPropagation();
    e.preventDefault();
  };
  addEventListener("resize", () => placeDock());
  function parkPlayer() {
    if ($("player").parentElement !== $("app"))
      $("app").insertBefore($("player"), $("toast"));
    placeDock();
  }
  function seatPlayer() {
    const slot = $("main").querySelector(".room-transport");
    if (slot && $("player").parentElement !== slot) {
      slot.append($("player"));
      placeDock();
    }
  }
  let unmountPage = () => {};
  function render() {
    unmountPage();
    parkPlayer();
    const views = {
      welcome,
      colors,
      commute: (context) =>
        route.id && chapter?.paragraphs
          ? commutePlayer({
              ...context,
              session: sessionFor(state, chapter.id),
              showText: commuteText,
            })
          : commuteHub({ ...context, board: ferryBoard, pages: ferryPages }),
      library,
      catalog: browse,
      story,
      room,
      notebook,
      about,
    };
    $("main").innerHTML =
      views[route.name]?.({
        catalog,
        collections,
        route,
        art,
        state,
        chapter,
        session: route.name === "room" ? sessionFor(state, chapter.id) : null,
        revealed,
        selectedMark,
        markPage,
        recording: recorder.state,
        dictionary,
        english,
      }) ||
      `<section class="not-found"><h1 tabindex="-1">这条小路暂时走不通。</h1><p>篇目可能已调整，回书斋重新选一段。</p>${routeLink("library", "返回书斋", "button primary")}</section>`;
    seatPlayer();
    const ferry = $("main").querySelector(".ferry-tabs [aria-pressed='true']");
    if (ferry) showFerry(ferry.dataset.board, true);
    $("main").dataset.route = route.id
      ? `${route.name}/${route.id}`
      : route.name;
    $("main").dataset.location = location.hash;
    $("main").setAttribute("aria-busy", "false");
    document.body.classList.toggle("is-landing", route.name === "welcome");
    document.body.dataset.realm =
      {
        commute: "commute",
        welcome: "home",
        catalog: "archive",
        notebook: "notes",
      }[route.name] || "study";
    unmountPage =
      route.name === "welcome"
        ? mountWelcome($("main"))
        : route.name === "library"
          ? mountLibrary($("main"))
          : route.name === "catalog"
            ? mountCatalog($("main"))
            : () => {};
    document.body.classList.toggle("is-room", route.name === "room");
    document.body.classList.toggle(
      "is-ride",
      route.name === "commute" && !!route.id && !!chapter?.paragraphs,
    );
    applyWordMode();
    document.body.classList.toggle(
      "focus-mode",
      route.name === "room" && focused,
    );
    const focus = document.querySelector('[data-action="focus"]');
    if (focus) {
      focus.setAttribute("aria-pressed", String(focused));
      focus.textContent = focused ? "退出专注" : "专注模式";
    }
    document
      .querySelectorAll(".site-header nav a")
      .forEach((a) =>
        a.setAttribute(
          "aria-current",
          a.hash === `#/${route.name}` ||
            (a.hash === "#/library" && ["room", "story"].includes(route.name))
            ? "page"
            : "false",
        ),
      );
    if (route.name === "room" && playback?.chapter?.id === chapter.id)
      updateRoomPlayback(
        $("main"),
        chapter,
        sessionFor(state, chapter.id),
        playback.position,
        playback.paused,
      );
    if (route.name === "commute" && playback?.chapter?.id === chapter?.id)
      updateCommute(playback);
    // 换页后页脚高度与类名都变了，按新页面重新让位给浮动播放器。
    fitFooter();
    document.title = `${chapter?.titleZh || { welcome: "听一个故事", colors: "色谱", commute: "行舟", library: "书斋", catalog: "万卷", notebook: "札记", about: "关于句间" }[route.name] || "页面未找到"} · 句间 Between`;
  }
  async function navigate() {
    const request = ++navigation;
    recorder.leave();
    pendingStage = null;
    $("confirm-read").close();
    selectedMark = null;
    markPage = 0;
    const previousName = route?.name;
    const focusId = document.activeElement?.id;
    route = parseRoute(location.hash, catalog);
    wordHistory = false;
    wordMode = false;
    $("word-dialog").close();
    $("vocabulary-dialog").close();
    chapter = catalog.find((c) => c.id === route.id);
    revealed = false;
    const loads = [];
    if (
      ["room", "commute"].includes(route.name) &&
      chapter &&
      !chapter.paragraphs
    )
      loads.push(loadChapter(chapter.id));
    if (route.name === "notebook") {
      const ids =
        route.view === "attempts"
          ? catalog
              .filter((c) =>
                Object.values(state.sessions[c.id]?.drafts || {}).some(
                  (d) => d.first !== null,
                ),
              )
              .map((c) => c.id)
          : route.view === "notes"
            ? []
            : state.clips.map((c) => c.chapter);
      for (const id of new Set(ids)) {
        if (!catalog.find((c) => c.id === id).paragraphs)
          loads.push(loadChapter(id));
      }
    }
    if (
      route.name === "room" ||
      (((state.words || []).length || (state.wordContexts || []).length) &&
        route.name === "notebook")
    ) {
      if (!Object.keys(dictionary).length) loads.push(loadDictionary());
    }
    if (loads.length) {
      unmountPage();
      parkPlayer();
      $("main").dataset.route = "loading";
      $("main").setAttribute("aria-busy", "true");
      $("main").innerHTML =
        '<section class="not-found" role="status"><h1 tabindex="-1">正在打开这段故事。</h1><p>正在读取随应用附带的内容。</p></section>';
      document.body.classList.remove(
        "is-landing",
        "is-room",
        "is-ride",
        "focus-mode",
      );
      try {
        await Promise.all(loads);
      } catch (error) {
        if (request !== navigation) return;
        parkPlayer();
        $("main").dataset.route = "error";
        $("main").setAttribute("aria-busy", "false");
        $("main").innerHTML =
          `<section class="not-found"><h1 tabindex="-1">这段故事暂时没能打开。</h1><p>${esc(error.message)}</p>${action("retry-route", "重新读取", "", "button primary")}${routeLink("library", "返回书斋", "text-link")}</section>`;
        $("main").querySelector("h1")?.focus();
        return;
      }
      if (request !== navigation) return;
    }
    // 播放器跟随正在听的那段音频：切换板块不暂停、不收起；
    // 只有打开新的听读室或行舟播放页时，才换成那一边的播放器与音频。
    if (route.name === "room" || (route.name === "commute" && chapter)) {
      playOrigin = route.name === "room" ? "study" : "commute";
      dockClosed = false;
      if (playback?.chapter) {
        $("player").hidden = false;
        $("player").dataset.origin = playOrigin;
        document.body.classList.add("has-player");
      }
    }
    if (route.name === "commute" && chapter) {
      const s = sessionFor(state, chapter.id);
      state.active = chapter.id;
      commuteText = false;
      player.load(chapter, s.position);
      save();
    }
    if (route.name === "room") {
      const s = sessionFor(state, chapter.id);
      state.active = chapter.id;
      if (route.passage !== null && route.passage < chapter.paragraphs.length) {
        s.passage = route.passage;
        s.stage = 3;
      }
      if (
        route.stage !== null ||
        (route.paragraph !== null &&
          route.paragraph < chapter.paragraphs.length)
      )
        s.stage = route.stage ?? 1;
      if (
        route.review &&
        route.passage !== null &&
        route.passage < chapter.paragraphs.length
      ) {
        revealed = false;
        s.events.push({ type: "review", stage: s.stage, at: Date.now() });
      }
      player.load(chapter, s.position);
      save();
      if (s.stage === 3) recorder.load();
    }
    render();
    if (route.name === "room" && route.paragraph !== null) {
      const full = $("main").querySelector(".full-transcript");
      if (full) full.open = true;
      applyWordMode();
      const target = $("main").querySelector(
        `.paragraph[data-paragraph="${route.paragraph}"]`,
      );
      if (target)
        $("room-content").scrollTop +=
          target.getBoundingClientRect().top -
          $("room-content").getBoundingClientRect().top;
    }
    if (
      route.name === "catalog" &&
      (previousName === route.name || location.hash.includes("?"))
    ) {
      const form = $("library-filter");
      form.scrollIntoView({ block: "start" });
      ($(focusId) || form).focus({ preventScroll: true });
    } else if (route.name === "notebook" && previousName === "notebook") {
      // 切换札记分类时留在原处，焦点回到刚点的那一格抽屉。
      $("main")
        .querySelector('.notebook-tabs a[aria-current="page"]')
        ?.focus({ preventScroll: true });
    } else {
      window.scrollTo(0, 0);
      $("main").querySelector("h1")?.focus({ preventScroll: true });
    }
  }
  function rerenderRoom() {
    const active = document.activeElement;
    const scroll = $("room-content")?.scrollTop || 0;
    const following = $("room-content")?.dataset.follow;
    const disclosures = [...$("main").querySelectorAll("details")].map((d) => ({
      id: d.id,
      className: d.className,
      open: d.open,
    }));
    render();
    [...$("main").querySelectorAll("details")].forEach((d, i) => {
      const previous = disclosures[i];
      if (
        previous &&
        previous.id === d.id &&
        previous.className === d.className
      )
        d.open = previous.open;
    });
    applyWordMode();
    if (following === "false") pauseFollow();
    if ($("room-content") && active?.id !== "show-transcript")
      $("room-content").scrollTop = scroll;
    if (active?.id) $(active.id)?.focus({ preventScroll: true });
    else if (active?.dataset.action) {
      const next = [...$("main").querySelectorAll("[data-action]")].find((b) =>
        Object.keys(active.dataset).every(
          (k) => b.dataset[k] === active.dataset[k],
        ),
      );
      (
        next ||
        $("mark-current") ||
        $("main").querySelector(".marks-list summary")
      )?.focus({ preventScroll: true });
    }
  }
  function changeStage(n, confirmed = false) {
    const s = sessionFor(state, chapter.id);
    if (!Number.isInteger(n) || n < 0 || n > 3) return;
    player.flush();
    if (
      !confirmed &&
      s.stage === 0 &&
      n > 0 &&
      !hasListenedFully(s, chapter.duration)
    ) {
      pendingStage = { chapter: chapter.id, stage: n };
      $("confirm-read").showModal();
      return;
    }
    recorder.leave();
    selectedMark = null;
    markPage = 0;
    player.clearRange();
    if (
      n === 3 &&
      !chapter.learning.passages.some((p) => p.paragraph === s.passage) &&
      chapter.learning.passages?.length
    )
      s.passage = chapter.learning.passages[0].paragraph;
    s.stage = n;
    s.events.push({ type: "stage", at: Date.now(), stage: n });
    revealed = false;
    save();
    render();
    if (n === 3) recorder.load();
    document
      .querySelector(`[data-stage="${n}"]`)
      ?.focus({ preventScroll: true });
  }
  function applyWordMode() {
    $("main").classList.toggle("word-mode", wordMode);
    const control = $("word-mode");
    if (control) {
      control.setAttribute("aria-pressed", String(wordMode));
      control.textContent = wordMode ? "退出选词查词" : "开启选词查词";
    }
    if ($("word-mode-help")) $("word-mode-help").hidden = !wordMode;
    const tokens = [...$("main").querySelectorAll(".word-token")];
    const first = tokens.find((token) => token.getClientRects().length);
    tokens.forEach((token) => {
      if (wordMode) {
        token.setAttribute("role", "button");
        token.tabIndex = token === first ? 0 : -1;
        token.setAttribute("aria-label", `${token.dataset.word}，查看释义`);
      } else {
        token.removeAttribute("role");
        token.removeAttribute("tabindex");
        token.removeAttribute("aria-label");
      }
    });
  }
  function pauseFollow() {
    if ($("room-content")) $("room-content").dataset.follow = "false";
    if ($("resume-follow")) $("resume-follow").hidden = false;
  }
  function savedContext() {
    return (
      selectedContext &&
      (state.wordContexts || []).find(
        (r) => wordContextKey(r) === wordContextKey(selectedContext),
      )
    );
  }
  function showWord(key) {
    selectedWord = key;
    const entry = Object.hasOwn(dictionary, key) ? dictionary[key] : null;
    const saved = selectedContext
      ? !!savedContext()
      : (state.words || []).includes(key);
    const annotation = selectedContext?.annotation;
    const personal = savedContext();
    $("word-content").innerHTML =
      `<h2 id="word-title">${esc(key)}</h2>${selectedContext ? `<p class="word-source" lang="en">${esc(selectedContext.sourceQuote)}</p><p class="context-meaning">${personal?.meaning ? `${personal.partOfSpeech ? esc(personal.partOfSpeech) + " · " : ""}${esc(personal.meaning)}` : annotation ? `${esc(annotation.partOfSpeech)} · ${esc(annotation.meaning)}` : "本句尚无编辑语境注释。在下方选定适合原句的义项，再收录。"}</p>` : "<p>此记录没有原句来源。词典义项供查阅，不作为本句释义。</p>"}${entry && selectedContext ? `<div class="word-choice"><label for="word-sense">选定本句义项</label><select id="word-sense"><option value="">请选择，系统不自动判断</option>${annotation ? `<option value="editorial" ${!personal || personal.senseId?.startsWith("editorial:") ? "selected" : ""}>语境注释：${esc(annotation.meaning)}</option>` : ""}${entry.senses.map((sense, i) => `<option value="${i}" ${personal?.senseId === `dictionary:${i}` ? "selected" : ""}>${esc(sense)}</option>`).join("")}</select></div>` : ""}<details class="disclosure dictionary-details"><summary>完整离线词典</summary>${entry ? `<p>${esc(entry.phonetic)}</p><p class="word-senses preserve-space">${esc(entry.senses.join("\n"))}</p><p class="word-definition preserve-space">${esc(entry.definition)}</p>` : "<p>离线词典暂未收录此拼写。</p>"}</details>${action("toggle-word", saved ? "取消生词" : "收录生词", `${!saved && selectedContext && !annotation && !personal ? "disabled" : ""}`, "button secondary")}<p class="fine-print">语境注释、完整词典与个人选义分别保存；未选义的旧收藏不再显示默认简释。</p>`;
    if (!$("word-dialog").open) {
      wordLocation = location.hash;
      wordHistory = true;
      history.pushState({ betweenWord: true }, "", location.href);
      const modal = $("vocabulary-dialog").open;
      $("word-dialog").setAttribute("aria-modal", String(modal));
      if (modal) $("word-dialog").showModal();
      else $("word-dialog").show();
    }
  }
  function canPlayOriginal() {
    if (
      recorder.state.status === "recording" ||
      recorder.state.status === "requesting"
    ) {
      notify("请先停止录音，再播放原音比较。 ");
      return false;
    }
    return true;
  }
  const handlers = {
    "retry-route": navigate,
    "cp-seek-line": (b) => {
      lyricsHold = 0;
      player.seek(Number(b.dataset.start));
    },
    word: async (b) => {
      // 行舟原文里，别的句子整行是跳转键；只有正在播放的那句可以点词。
      const line = b.closest(".cp-lyrics li");
      if (line && !line.classList.contains("is-current")) {
        handlers["cp-seek-line"](line);
        return;
      }
      // 点按任何阶段的原文单词都能查词、收生词；拖选文字时不打断。
      // 键盘的单词停靠点仍只在选词模式里出现。
      if (
        b.classList.contains("word-token") &&
        !wordMode &&
        getSelection()?.isCollapsed === false
      )
        return;
      const request = navigation;
      wordOpener = b;
      try {
        await loadDictionary();
      } catch (error) {
        if (request === navigation) notify(error.message);
        return;
      }
      if (request !== navigation || !b.isConnected) return;
      const key = wordKey(b.dataset.word, dictionary);
      const source = catalog.find((c) => c.id === b.dataset.chapter);
      const paragraph = Number(b.dataset.paragraph);
      const saved =
        b.dataset.contextIndex !== undefined
          ? state.wordContexts[Number(b.dataset.contextIndex)]
          : null;
      const annotation =
        source && source.paragraphs
          ? contextFor(source, paragraph, key, Number(b.dataset.offset))
          : null;
      selectedContext = saved
        ? { ...saved, annotation }
        : source?.paragraphs?.[paragraph]
          ? {
              chapter: source.id,
              paragraph,
              word: key,
              sourceQuote:
                annotation?.quote ||
                sourceQuoteFor(
                  source.paragraphs[paragraph],
                  Number(b.dataset.offset),
                ),
              offset: Number(b.dataset.offset),
              sourceSentence: source.paragraphs[paragraph],
              annotation,
            }
          : null;
      if (route.name === "room") {
        const s = sessionFor(state, chapter.id);
        s.events.push({ type: "word-open", stage: s.stage, at: Date.now() });
        save();
      }
      showWord(key);
    },
    "toggle-word": () => {
      if (!selectedWord) return;
      const disclosures = [...$("main").querySelectorAll("details")].map(
        (d) => d.open,
      );
      let added;
      if (selectedContext) {
        const previous = savedContext();
        let record = previous;
        if (!record) {
          const choice = $("word-sense")?.value;
          const annotation = selectedContext.annotation;
          const editorial =
            choice === "editorial" || (!$("word-sense") && annotation);
          const meaning = editorial
            ? annotation?.meaning
            : dictionary[selectedWord]?.senses[Number(choice)];
          if (!meaning || (choice === "" && !annotation)) return;
          record = {
            chapter: selectedContext.chapter,
            paragraph: selectedContext.paragraph,
            sourceQuote: selectedContext.sourceQuote,
            ...(selectedContext.offset !== undefined
              ? { offset: selectedContext.offset }
              : {}),
            sourceSentence: selectedContext.sourceSentence,
            word: selectedWord,
            meaning,
            partOfSpeech: editorial ? annotation.partOfSpeech : "个人选定义项",
            senseId: editorial
              ? `editorial:${annotation.id}`
              : `dictionary:${choice}`,
            addedAt: Date.now(),
          };
        }
        added = toggleWordContext(state, record);
      } else {
        state.words ||= [];
        const i = state.words.indexOf(selectedWord);
        if (i < 0) state.words.push(selectedWord);
        else state.words.splice(i, 1);
        added = i < 0;
      }
      if (route.name === "room")
        sessionFor(state, chapter.id).events.push({
          type: added ? "word-add" : "word-remove",
          stage: sessionFor(state, chapter.id).stage,
          at: Date.now(),
        });
      const saved = save();
      if (route.name === "room") rerenderRoom();
      else render();
      $("main")
        .querySelectorAll("details")
        .forEach((d, i) => {
          d.open = disclosures[i] ?? d.open;
        });
      if ($("vocabulary-dialog").open) showVocabulary();
      showWord(selectedWord);
      $("word-content").querySelector('[data-action="toggle-word"]').focus();
      if (!saved) notify("生词改动暂留本页，尚未保存。请导出备份。");
    },
    "toggle-theme": () => toggleTheme(),
    "toggle-word-mode": () => {
      wordMode = !wordMode;
      applyWordMode();
      if (wordMode)
        $("main")
          .querySelector(".paragraph.is-current .word-token, .word-token")
          ?.focus({ preventScroll: true });
    },
    "resume-follow": () => {
      $("room-content").dataset.follow = "true";
      $("resume-follow").hidden = true;
      updateRoomPlayback(
        $("main"),
        chapter,
        sessionFor(state, chapter.id),
        player.position,
        playback?.paused,
        true,
      );
    },
    "toggle-range-loop": () => player.toggleRangeLoop(),
    "full-playback": () => player.clearRange(),
    "toggle-review-prompts": () => {
      state.reviewPrompts = state.reviewPrompts === false;
      save();
      render();
      (
        $("main").querySelector('[data-action="toggle-review-prompts"]') ||
        $("main").querySelector("h1")
      )?.focus({ preventScroll: true });
    },
    "review-passage": (b) => {
      location.hash = `#/room/${b.dataset.chapter}?passage=${b.dataset.paragraph}&review=yes`;
    },
    "review-range": async (b) => {
      const request = navigation;
      const review = ++reviewRequest;
      try {
        await loadChapter(b.dataset.chapter);
        if (request !== navigation || review !== reviewRequest) return;
        const c = catalog.find((c) => c.id === b.dataset.chapter);
        player.load(c, sessionFor(state, c.id).position);
        await player.whenReady();
        if (
          request !== navigation ||
          review !== reviewRequest ||
          playback?.chapter?.id !== c.id
        )
          return;
        if (b.dataset.position !== undefined) {
          player.seek(Number(b.dataset.position));
          if (playback.paused) await player.toggle();
          if (
            request !== navigation ||
            review !== reviewRequest ||
            playback?.chapter?.id !== c.id
          )
            return;
          state.active = c.id;
          save();
        } else {
          const range = c.timing?.paragraphs[Number(b.dataset.paragraph)];
          if (!range) {
            notify("此段尚无可靠时间范围，可回到篇目整段听。");
            return;
          }
          if (await player.playRange(range.start, range.end)) {
            if (
              request !== navigation ||
              review !== reviewRequest ||
              playback?.chapter?.id !== c.id
            )
              return;
            state.active = c.id;
            const s = sessionFor(state, c.id);
            s.events.push({
              type: "play-range",
              stage: s.stage,
              at: Date.now(),
            });
            save();
          }
        }
      } catch (error) {
        notify(error.message);
      }
    },
    "skip-output": () => {
      const s = sessionFor(state, chapter.id);
      s.events.push({ type: "output-skip", stage: s.stage, at: Date.now() });
      save();
      changeStage(0);
    },
    vocabulary: async () => {
      const request = navigation;
      try {
        await loadDictionary();
      } catch (error) {
        if (request === navigation) notify(error.message);
        return;
      }
      if (request !== navigation) return;
      showVocabulary();
      $("vocabulary-dialog").showModal();
    },
    "mark-current": () => {
      const s = sessionFor(state, chapter.id);
      const added = toggleMark(s, chapter, player.position);
      if (added === undefined) return;
      s.events.push({
        type: added ? "mark-add" : "mark-remove",
        at: Date.now(),
        stage: s.stage,
      });
      save();
      rerenderRoom();
    },
    "mark-page": (b) => {
      markPage = Math.max(
        0,
        Math.min(
          Number(b.dataset.page) || 0,
          Math.max(
            0,
            Math.ceil(sessionFor(state, chapter.id).marks.length / 3) - 1,
          ),
        ),
      );
      rerenderRoom();
    },
    "select-mark": async (b) => {
      const s = sessionFor(state, chapter.id);
      const index = Number(b.dataset.index);
      if (!Number.isInteger(index) || !s.marks[index]) return;
      selectedMark = index;
      const mark = s.marks[index];
      rerenderRoom();
      $("room-content").scrollTop = 0;
      if (await player.playRange(mark.start, mark.end)) {
        s.events.push({ type: "play-range", stage: 1, at: Date.now() });
        save();
      }
    },
    "resolve-current": () => {
      const s = sessionFor(state, chapter.id);
      const index = markAt(s, player.position, chapter.duration);
      if (index >= 0) handlers["remove-mark"]({ dataset: { index } });
    },
    "remove-mark": (b) => {
      const s = sessionFor(state, chapter.id);
      const index = Number(b.dataset.index);
      if (!Number.isInteger(index) || !s.marks[index]) return;
      s.marks.splice(index, 1);
      if (selectedMark === index) selectedMark = null;
      else if (selectedMark > index) selectedMark--;
      s.events.push({ type: "mark-remove", at: Date.now(), stage: s.stage });
      save();
      rerenderRoom();
    },
    "play-range": async (b) => {
      if (!canPlayOriginal()) return;
      recorder.pause();
      const s = sessionFor(state, chapter.id);
      const stage = s.stage;
      if (
        await player.playRange(Number(b.dataset.start), Number(b.dataset.end))
      ) {
        s.events.push({ type: "play-range", stage, at: Date.now() });
        save();
      }
    },
    "choose-passage": (b) => {
      if (recorder.state.status !== "idle") {
        notify("请先停止当前录音，再选择段落。 ");
        return;
      }
      recorder.pause();
      const paragraph = Number(b.dataset.paragraph);
      if (!Number.isInteger(paragraph) || !chapter.paragraphs[paragraph])
        return;
      sessionFor(state, chapter.id).passage = paragraph;
      revealed = false;
      save();
      rerenderRoom();
    },
    "open-ui-dialog": () => $("ui-dialog").showModal(),
    "toggle-mute": () => showVolume(player.toggleMute()),
    "close-player": () => {
      player.pause();
      closeDock();
    },
    "commute-text": () => {
      commuteText = !commuteText;
      const root = $("main").querySelector(".commute-player");
      root?.classList.toggle("show-text", commuteText);
      $("cp-disc")?.setAttribute("aria-expanded", String(commuteText));
    },
    "commute-mark": () => {
      if (route.name !== "commute" || !chapter) return;
      const s = sessionFor(state, chapter.id);
      const added = toggleMark(s, chapter, player.position);
      if (added === undefined) return;
      s.events.push({
        type: added ? "mark-add" : "mark-remove",
        at: Date.now(),
        stage: s.stage,
      });
      const saved = save();
      if (playback) updateCommute(playback);
      notify(
        saved
          ? added
            ? "已标记这一段，回到书斋「读懂」可以细看。"
            : "已取消这处标记。"
          : "标记暂留本页，尚未保存。请导出备份。",
      );
    },
    "toggle-mascot": () => {
      setPref(state, "mascot", state.prefs?.mascot === false);
      applyMascot();
      save();
    },
    stage: (b) => changeStage(Number(b.dataset.stage)),
    next: () => changeStage((sessionFor(state, chapter.id).stage + 1) % 4),
    reveal: () => {
      revealed = !revealed;
      if (revealed) {
        const s = sessionFor(state, chapter.id);
        s.events.push({ type: "reveal", stage: s.stage, at: Date.now() });
        save();
      }
      rerenderRoom();
    },
    collect: (b) => {
      toggleClip(state, chapter.id, Number(b.dataset.paragraph));
      const saved = save();
      rerenderRoom();
      notify(saved ? "摘录已更新" : "摘录暂留在本页，尚未保存。请导出备份。");
    },
    "remove-clip": (b) => {
      toggleClip(state, b.dataset.chapter, Number(b.dataset.paragraph));
      const saved = save();
      render();
      notify(
        saved
          ? "已移除摘录，原文仍保留在篇目中"
          : "本页已移除摘录，尚未保存。请导出备份。",
      );
    },
    attempt: () => {
      if (saveAttempt(sessionFor(state, chapter.id), Date.now())) {
        const saved = save();
        rerenderRoom();
        notify(
          saved
            ? "尝试已保存；首次记录保持不变"
            : "尝试暂留在本页，尚未保存。请导出备份。",
        );
      } else notify("先写下一点你记住的内容");
    },
    focus: () => {
      focused = !focused;
      rerenderRoom();
    },
    "cancel-read": () => {
      pendingStage = null;
      $("confirm-read").close();
    },
    "confirm-read": () => {
      const pending = pendingStage;
      pendingStage = null;
      $("confirm-read").close();
      if (pending && route.name === "room" && pending.chapter === chapter.id)
        changeStage(pending.stage, true);
    },
    "record-start": () => {
      player.pause();
      recorder.start(chapter, sessionFor(state, chapter.id).passage);
    },
    "record-stop": () => recorder.stop(),
    "record-play": (b) => {
      player.pause();
      recorder.play(b.dataset.id);
    },
    "record-download": (b) => recorder.download(b.dataset.id),
    play: () => {
      if (canPlayOriginal()) {
        recorder.pause();
        player.toggle();
      }
    },
    back: () => player.jump(-10),
    forward: () => player.jump(10),
    loop: (b, event) => {
      player.loop();
      showTip(
        b.getAttribute("aria-pressed") === "true" ? "循环开启" : "循环关闭",
        event,
        b,
      );
    },
    speed: (b) => player.rate(Number(b.dataset.rate)),
    "collapse-player": () => collapseDock(true),
    "expand-player": () => collapseDock(false),
    "draw-lot": (b) => {
      const pool = catalog.filter((c) => c.id !== lastLot);
      const c = pool[Math.floor(Math.random() * pool.length)] || catalog[0];
      lastLot = c.id;
      b.classList.remove("is-shaking");
      void b.offsetWidth;
      b.classList.add("is-shaking");
      b.querySelectorAll("[data-board]").forEach((i) =>
        i.toggleAttribute("data-drawn", i.dataset.board === c.collection),
      );
      $("lot-slip").dataset.drawn = c.id;
      $("lot-slip").innerHTML = lotSlip(
        c,
        collections.find((x) => x.id === c.collection),
      );
    },
    "ferry-board": (b) => showFerry(b.dataset.board, true),
    "ferry-page": (b) => {
      const board = b.dataset.board;
      ferryPages[board] = Number(b.dataset.page);
      $(`ferry-${board}`).innerHTML = ferryPanel({
        catalog,
        collections,
        state,
        board,
        page: ferryPages[board],
      });
      showFerry(board, true);
      $(`ferry-${board}`).querySelector("a")?.focus({ preventScroll: true });
    },
    export: () => {
      player.flush();
      download("between-backup.json", JSON.stringify(state, null, 2));
      if (recorder.state.records.length)
        notify("听读记录已导出；背诵录音请在背诵页分别下载。 ");
    },
    "export-notes": async () => {
      const snapshot = structuredClone(state);
      try {
        await Promise.all(
          [...new Set(snapshot.clips.map((x) => x.chapter))].map(loadChapter),
        );
      } catch (error) {
        notify(error.message);
        return;
      }
      const notes = catalog
        .filter((c) => snapshot.sessions[c.id]?.note)
        .map((c) => `# ${c.titleZh}\n${snapshot.sessions[c.id].note}`);
      const clips = snapshot.clips.map((x) => {
        const c = catalog.find((c) => c.id === x.chapter);
        return `# ${c.titleZh} · 段落 ${x.paragraph + 1}\n${c.paragraphs[x.paragraph]}`;
      });
      download(
        "between-notes.txt",
        [...notes, ...clips].join("\n\n") || "尚未保存摘录或手记。",
        "text/plain;charset=utf-8",
      );
    },
    "export-raw": () =>
      download(
        "between-original-record.txt",
        storage.raw ?? "没有可读取的原始记录",
        "text/plain;charset=utf-8",
      ),
    import: () => $("import-file").click(),
    "cancel-import": () => {
      importRequest++;
      $("confirm-import").close();
      pendingImport = null;
    },
    "confirm-import": async () => {
      if (!pendingImport) return;
      player.pause();
      try {
        storage.replace(pendingImport);
      } catch {
        $("storage-warning").hidden = !storage.blocked;
        $("storage-warning").textContent = storage.message;
        notify("未能保存备份，原记录没有被替换");
        return;
      }
      player.reset();
      $("player").hidden = true;
      document.body.classList.remove("has-player");
      state = pendingImport;
      pendingImport = null;
      $("confirm-import").close();
      $("storage-warning").hidden = true;
      if (state.active) {
        const c = catalog.find((c) => c.id === state.active);
        player.load(c, sessionFor(state, c.id).position);
      }
      applyMascot();
      await navigate();
      notify("备份已恢复");
    },
  };
  function showVocabulary() {
    const contextual = (state.wordContexts || []).map((r, i) =>
      action(
        "word",
        `${esc(r.word)} · ${esc(r.meaning || "未选语境义项")}`,
        `data-word="${esc(r.word)}" data-context-index="${i}" data-chapter="${esc(r.chapter)}" data-paragraph="${r.paragraph}"`,
        "text-button",
      ),
    );
    const legacy = (state.words || []).map((w) =>
      action(
        "word",
        `${esc(w)} · 旧收藏，未选语境`,
        `data-word="${esc(w)}"`,
        "text-button",
      ),
    );
    $("vocabulary-content").innerHTML =
      [...contextual, ...legacy].join("") ||
      "<p>开启选词查词后，可保存原句与自己选定的义项。</p>";
  }
  $("word-dialog").addEventListener("close", () => {
    if (
      wordHistory &&
      history.state?.betweenWord &&
      wordLocation === location.hash
    ) {
      wordHistory = false;
      history.back();
    }
    const active = document.activeElement;
    if (
      $("word-dialog").open ||
      (active !== document.body && !$("word-dialog").contains(active))
    )
      return;
    const scope = $("vocabulary-dialog").open
      ? $("vocabulary-content")
      : $("main");
    (wordOpener?.isConnected
      ? wordOpener
      : [...scope.querySelectorAll("[data-word]")].find(
          (b) => b.dataset.word === selectedWord,
        ) ||
        ($("vocabulary-dialog").open
          ? $("vocabulary-dialog").querySelector("form button")
          : $("main").querySelector("h1"))
    )?.focus({ preventScroll: true });
  });
  $("vocabulary-dialog").addEventListener("close", () => {
    const active = document.activeElement;
    if (
      $("vocabulary-dialog").open ||
      (active !== document.body && !$("vocabulary-dialog").contains(active))
    )
      return;
    $("main")
      .querySelector('[data-action="vocabulary"]')
      ?.focus({ preventScroll: true });
  });
  document.addEventListener("click", (event) => {
    const realm = event.target.closest(
      "a[data-realm-enter], .realm-switch a[data-realm]",
    );
    // 只有明确选择板块时才记住它；浏览页面本身不写记录。
    const choice = realm?.dataset.realmEnter || realm?.dataset.realm;
    if (
      ["study", "commute"].includes(choice) &&
      state.prefs?.realm !== choice
    ) {
      setPref(state, "realm", choice);
      save();
    }
    if (
      realm &&
      document.startViewTransition &&
      !matchMedia("(prefers-reduced-motion: reduce)").matches &&
      !(event.metaKey || event.ctrlKey || event.shiftKey) &&
      realm.hash !== location.hash &&
      !$("word-dialog").open
    ) {
      event.preventDefault();
      const box = realm.getBoundingClientRect();
      const x = event.clientX || box.left + box.width / 2;
      const y = event.clientY || box.top + box.height / 2;
      const root = document.documentElement;
      root.style.setProperty("--vt-x", `${Math.round(x)}px`);
      root.style.setProperty("--vt-y", `${Math.round(y)}px`);
      root.dataset.transition = realm.dataset.realmEnter || realm.dataset.realm;
      const target = realm.hash;
      document
        .startViewTransition(async () => {
          history.pushState(null, "", target);
          await navigate();
        })
        .finished.finally(() => delete root.dataset.transition);
      return;
    }
    const link = event.target.closest('a[href^="#/"]');
    if (link && $("word-dialog").open && wordHistory) {
      event.preventDefault();
      wordNavigation = link.hash;
      $("word-dialog").close();
      return;
    }
    const summary = event.target.closest("summary");
    const help = summary?.parentElement;
    if (help?.dataset.help && !help.open && route.name === "room") {
      const s = sessionFor(state, chapter.id);
      s.events.push({
        type: help.dataset.help,
        stage: s.stage,
        at: Date.now(),
      });
      save();
    }
    if (event.target.closest(".skip-link")) {
      event.preventDefault();
      $("main").querySelector("h1")?.focus();
      return;
    }
    if (!event.target.closest(".player-pop"))
      $("player")
        .querySelectorAll("details[open]")
        .forEach((d) => (d.open = false));
    const b = event.target.closest("[data-action]");
    if (b) handlers[b.dataset.action]?.(b, event);
  });
  document.addEventListener("input", (event) => {
    const el = event.target;
    if (el.id === "volume") {
      showVolume(player.volume(Number(el.value)));
      return;
    }
    if (el.id === "seek" || el.id === "cp-seek") {
      player.seek(Number(el.value));
      return;
    }
    if (!chapter || route.name !== "room") return;
    const s = sessionFor(state, chapter.id);
    if (el.id === "note") {
      s.note = el.value;
      save();
    }
    if (el.id === "draft") {
      s.drafts[s.passage] ||= { first: null, current: "" };
      s.drafts[s.passage].current = el.value;
      save();
    }
  });
  function filterLibrary(form) {
    const data = new FormData(form);
    const params = new URLSearchParams();
    for (const name of [
      "collection",
      "length",
      "q",
      "topic",
      "difficulty",
      "sort",
      "view",
    ]) {
      const value = String(data.get(name) || "").trim();
      if (value && value !== "all") params.set(name, value);
    }
    if (data.get("started")) params.set("started", "yes");
    location.hash = `#/${route.name === "library" ? "library" : "catalog"}${params.size ? "?" + params.toString() : ""}`;
  }
  document.addEventListener("submit", (event) => {
    if (event.target.id === "library-filter") {
      event.preventDefault();
      filterLibrary(event.target);
    }
  });
  document.addEventListener("change", (event) => {
    if (
      event.target.closest("#library-filter") &&
      event.target.id !== "library-search"
    )
      filterLibrary(event.target.form);
    if (
      route.name === "room" &&
      ["companion", "show-transcript"].includes(event.target.id)
    ) {
      const s = sessionFor(state, chapter.id);
      s[event.target.id === "companion" ? "companion" : "showTranscript"] =
        event.target.checked;
      if (event.target.checked)
        s.events.push({
          type: event.target.id === "companion" ? "companion" : "reveal",
          stage: s.stage,
          at: Date.now(),
        });
      save();
      rerenderRoom();
    }
    if (event.target.id === "word-sense") {
      $("word-content").querySelector('[data-action="toggle-word"]').disabled =
        !event.target.value && !savedContext();
    }
    if (event.target.id === "passage") {
      sessionFor(state, chapter.id).passage = Number(event.target.value);
      revealed = false;
      save();
      rerenderRoom();
    }
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && $("word-dialog").open) {
      event.preventDefault();
      $("word-dialog").close();
      return;
    }
    const token = event.target.closest(".word-token");
    if (wordMode && token) {
      if (event.key === "Tab") {
        event.preventDefault();
        (event.shiftKey
          ? $("word-mode")
          : $("main").querySelector('[data-action="next"]')
        )?.focus({ preventScroll: true });
      }
      if (["Enter", " "].includes(event.key)) {
        event.preventDefault();
        handlers.word(token);
      }
      if (event.key === "Escape") {
        event.preventDefault();
        wordMode = false;
        applyWordMode();
        $("word-mode")?.focus({ preventScroll: true });
      }
      if (
        [
          "ArrowLeft",
          "ArrowRight",
          "ArrowUp",
          "ArrowDown",
          "Home",
          "End",
        ].includes(event.key)
      ) {
        event.preventDefault();
        const tokens = [...$("main").querySelectorAll(".word-token")].filter(
          (x) => x.getClientRects().length,
        );
        const i = tokens.indexOf(token);
        const n =
          event.key === "Home"
            ? 0
            : event.key === "End"
              ? tokens.length - 1
              : Math.max(
                  0,
                  Math.min(
                    tokens.length - 1,
                    i + (["ArrowLeft", "ArrowUp"].includes(event.key) ? -1 : 1),
                  ),
                );
        token.tabIndex = -1;
        tokens[n].tabIndex = 0;
        tokens[n].focus({ preventScroll: true });
        const pane = $("room-content");
        if (pane) {
          const box = tokens[n].getBoundingClientRect(),
            bounds = pane.getBoundingClientRect();
          if (box.top < bounds.top || box.bottom > bounds.bottom)
            pane.scrollTop += box.top - bounds.top - 24;
        }
      }
    }
    if (
      event.target.closest("#room-content") &&
      [
        "PageUp",
        "PageDown",
        "Home",
        "End",
        "ArrowUp",
        "ArrowDown",
        " ",
      ].includes(event.key) &&
      !event.target.matches("input,textarea,select")
    )
      pauseFollow();
  });
  for (const type of ["wheel", "touchstart", "pointerdown"])
    $("main").addEventListener(
      type,
      (event) => {
        if (event.target.closest("#room-content")) pauseFollow();
        if (event.target.closest("#cp-lyrics")) lyricsHold = Date.now() + 4000;
      },
      { passive: true },
    );
  window.addEventListener("popstate", () => {
    if (wordNavigation) {
      const destination = wordNavigation;
      wordNavigation = null;
      location.hash = destination;
    }
    if ($("word-dialog").open) {
      wordHistory = false;
      $("word-dialog").close();
    }
  });
  const resizeWorkspace = () =>
    document.documentElement.style.setProperty(
      "--workspace-height",
      `${window.visualViewport?.height || innerHeight}px`,
    );
  window.visualViewport?.addEventListener("resize", resizeWorkspace);
  window.addEventListener("resize", resizeWorkspace);
  resizeWorkspace();
  $("import-file").addEventListener("change", async (event) => {
    const request = ++importRequest;
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;
    pendingImport = null;
    $("confirm-import").close();
    try {
      if (file.size > 5_000_000) throw Error("备份超过 5 MB，未导入");
      const data = JSON.parse(await file.text());
      let parsed;
      try {
        parsed = validateState(data, catalog);
      } catch (error) {
        parsed = retireMissing(data, catalog);
        if (!parsed) throw error;
      }
      if (request !== importRequest) return;
      await Promise.all(
        [
          ...new Set((parsed.wordContexts || []).map((entry) => entry.chapter)),
        ].map(loadChapter),
      );
      if (request !== importRequest) return;
      validateState(parsed, catalog);
      pendingImport = parsed;
      $("import-summary").textContent =
        `这个备份包含 ${Object.keys(parsed.sessions).length} 篇听读记录、${parsed.clips.length} 段摘录、${Object.values(parsed.sessions).reduce((n, s) => n + (s.marks?.length || 0), 0)} 处标记、${(parsed.words?.length || 0) + (parsed.wordContexts?.length || 0)} 条生词记录。`;
      $("confirm-import").showModal();
    } catch (error) {
      if (request !== importRequest) return;
      notify(
        error instanceof SyntaxError
          ? "文件不是有效的 JSON 备份"
          : error.message,
      );
    }
  });
  $("confirm-import").addEventListener("cancel", () => {
    importRequest++;
    pendingImport = null;
  });
  window.addEventListener("hashchange", navigate);
  $("confirm-read").addEventListener("cancel", () => {
    pendingStage = null;
  });
  $("main").addEventListener(
    "toggle",
    (event) => {
      if (event.target instanceof HTMLDetailsElement) applyWordMode();
    },
    true,
  );
  window.addEventListener("beforeunload", (event) => {
    if (
      recorder.state.status !== "idle" ||
      recorder.state.records.some((r) => !r.saved)
    ) {
      event.preventDefault();
      event.returnValue = "";
    }
  });
  window.addEventListener("pagehide", () => {
    player.flush();
    recorder.leave();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      player.flush();
      recorder.stop();
    }
  });
  showStorage();
  addEventListener("hashchange", () => (notice = ""), { once: true });
  applyTheme();
  mountMascots();
  applyMascot();
  await navigate();
}
