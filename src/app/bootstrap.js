import { applyTheme } from "../shared/theme.js";
import { english as englishMarkup } from "../shared/english.js";
import { action, esc } from "../shared/ui.js";
import {
  wordKey,
  contextFor,
  toggleMark,
  groupedVocabulary,
} from "../domain/learning.js";
import { sessionFor, reviseSentenceNote } from "../domain/session.js";
import {
  catalog,
  legacyCatalog,
  collections,
  dictionary,
  loadChapter,
  loadDictionary,
} from "../infrastructure/catalog.js";
import {
  createStorage,
  hydrateNativeStorage,
} from "../infrastructure/storage.js";
import { createPracticeStore } from "../infrastructure/practice-store.js";
import { library } from "../features/library/views.js";
import { listenView } from "../features/listen/views.js";
import { alignCurrentSubtitle } from "../features/listen/subtitles.js";
import { bindBlindHold } from "../features/listen/hold-to-reveal.js";
import { studyView, updateStudyPlayback } from "../features/study/views.js";
import { notebookView } from "../features/notebook/views.js";
import { aboutView } from "../features/about/views.js";
import { shell } from "./shell.js";
import { parseRoute } from "./router.js";
import { createWordController } from "./word-controller.js";
import { createBackupController } from "./backup-controller.js";
import { createPlaybackController } from "./playback-controller.js";
import { bindActions } from "./actions.js";
import { bindMobileViewport } from "./mobile-viewport.js";
import { bindShortcuts } from "./shortcuts.js";

const MAX_SESSION_EVENTS = 500;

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

  await hydrateNativeStorage(local);
  const storage = createStorage(catalog, local, legacyCatalog);
  const practice = createPracticeStore(local);
  let state = storage.state;
  let route = null;
  let chapter = null;
  let navId = 0;
  let toastTimer = null;
  let vocabularyUndo = null;
  const noteDrafts = new Map();

  let listenSubMode = practice.subMode;
  const studyOpts = {
    tab: "read",
    sourceParagraph: null,
    sourceSentence: null,
    chapterId: null,
    noteIndex: null,
    originalLanguage: practice.originalLanguage,
    reciteLanguage: practice.reciteLanguage,
    reciteRecall: false,
    reciteRevealed: new Set(),
  };
  const noteKey = () => `${chapter.id}:${studyOpts.noteIndex}`;

  document.getElementById("app").innerHTML = shell();
  applyTheme();
  bindMobileViewport();

  const $ = (id) => document.getElementById(id);

  function notify(message, undo = null) {
    if (!message) return;
    vocabularyUndo = undo;
    const toast = $("toast");
    toast.innerHTML = `<span role="status">${esc(message)}</span>${
      undo ? action("undo-word-removal", "撤销", "", "pill-btn toast-undo") : ""
    }`;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(
      () => {
        toast.hidden = true;
        vocabularyUndo = null;
      },
      undo ? 6000 : 3200,
    );
  }

  function showStorageWarning() {
    $("storage-warning").hidden = !storage.blocked;
    $("storage-message").textContent = storage.blocked ? storage.message : "";
    $("storage-export-raw").hidden = storage.raw === null;
  }

  function save(next = state) {
    const ok = storage.save(next);
    if (ok) state = next;
    showStorageWarning();
    return ok;
  }

  function recordEvent(type, next = state, target = chapter) {
    if (!target) return false;
    const s = sessionFor(next, target.id);
    s.events.push({ type, at: Date.now(), stage: s.stage || 0 });
    if (s.events.length > MAX_SESSION_EVENTS) {
      const attempts = s.events.filter((e) => e.type === "attempt");
      const recent = s.events
        .filter((e) => e.type !== "attempt")
        .slice(-(MAX_SESSION_EVENTS - attempts.length));
      s.events = [...attempts, ...recent].sort((a, b) => a.at - b.at);
    }
    return save(next);
  }

  const english = (text, source = {}) => {
    const paraText = source.chapter?.paragraphs?.[source.paragraph] || "";
    const offset = source.offset ?? paraText.indexOf(text);
    if (offset < 0 || !paraText.startsWith(text, offset)) return esc(text);
    return englishMarkup(
      text,
      state.words || [],
      dictionary,
      (w) => wordKey(w, dictionary),
      {
        chapter: source.chapter?.id,
        paragraph: source.paragraph,
        offset,
        at: (w, start) =>
          source.chapter
            ? contextFor(source.chapter, source.paragraph, w, offset + start)
            : null,
        records: (state.wordContexts || []).filter(
          (w) =>
            w.chapter === source.chapter?.id &&
            w.paragraph === source.paragraph,
        ),
      },
    );
  };

  const playbackCtrl = createPlaybackController({
    $,
    catalog,
    practice,
    getRoute: () => route,
    getChapter: () => chapter,
    setChapter: (next) => {
      chapter = next;
    },
    getState: () => state,
    getNavId: () => navId,
    loadChapter,
    save,
    notify,
  });

  const wordCtrl = createWordController({
    $,
    getState: () => state,
    getChapter: (id) => catalog.find((entry) => entry.id === id),
    dictionary,
    loadDictionary,
    notify,
    save,
    recordEvent,
    onWordsChanged: () => renderCurrent(),
  });

  const backupCtrl = createBackupController({
    $,
    catalog,
    legacyCatalog,
    storage,
    getState: () => state,
    setState: (next) => {
      state = next;
      noteDrafts.clear();
      vocabularyUndo = null;
    },
    loadChapter,
    notify,
    render: () => navigate(),
  });

  function updateNavLinks() {
    const targetId = state.active || chapter?.id || catalog[0]?.id || "";
    $("nav-listen").href = `#/listen/${targetId}`;
    $("mnav-listen").href = `#/listen/${targetId}`;
    $("nav-study").href = `#/study/${targetId}`;
    $("mnav-study").href = `#/study/${targetId}`;
    document.querySelectorAll("[data-nav]").forEach((link) => {
      const activeNav = ["library", "catalog", "welcome"].includes(route?.name)
        ? "library"
        : route?.name;
      link.setAttribute(
        "aria-current",
        link.dataset.nav === activeNav ? "page" : "false",
      );
    });
  }

  function renderCurrent() {
    if (!route) return;
    updateNavLinks();
    showStorageWarning();
    const main = $("main");
    const playback = playbackCtrl.playback;
    const locationKey = location.hash || "#/";
    const sameLocation = main.dataset.location === locationKey;
    const hadRoute = !!main.dataset.route;
    const wasLibrary = !!main.querySelector("#library-filter");
    const boardScroll = main.querySelector(".board-picker")?.scrollTop;
    const scrollPane = main.querySelector("#listen-stream, #study-body");
    const paneScroll = scrollPane?.scrollTop || 0;
    const openPanels = sameLocation
      ? [...main.querySelectorAll("details[id]")].map((el) => [el.id, el.open])
      : [];
    const focused =
      sameLocation && main.contains(document.activeElement)
        ? document.activeElement
        : null;
    const isPractice = ["listen", "study"].includes(route.name) && !!chapter;
    document.body.classList.toggle("practice-open", isPractice);
    document.body.classList.toggle(
      "study-open",
      route.name === "study" && !!chapter,
    );

    if (["library", "catalog", "welcome"].includes(route.name)) {
      main.innerHTML = library({
        catalog,
        collections,
        state,
        route,
        filtersOpen:
          $("catalog-filter-toggle")?.getAttribute("aria-expanded") === "true",
      });
    } else if (route.name === "listen" && chapter) {
      main.innerHTML = listenView({
        chapter,
        catalog,
        session: sessionFor(state, chapter.id),
        subMode: listenSubMode,
        sleepMinutes: playbackCtrl.sleepMinutes,
        playback,
        state,
      });
    } else if (route.name === "study" && chapter) {
      main.innerHTML = studyView({
        chapter,
        session: sessionFor(state, chapter.id),
        state,
        english,
        dictionary,
        studyOpts,
        noteDraft: noteDrafts.get(noteKey()),
        playback,
      });
    } else if (route.name === "notebook") {
      main.innerHTML = notebookView({
        catalog,
        state,
        route,
        english,
        dictionary,
        practice: practice.sentences,
      });
    } else if (route.name === "about") {
      main.innerHTML = aboutView({ catalog });
    } else {
      main.innerHTML = `<section class="catalog-panel paper-panel route-message">
        <h1>没有找到这个页面</h1>
        <p class="muted">链接可能已变更，回到全部篇目继续听读。</p>
        <a class="pill-btn primary" href="#/library">回到全部篇目</a>
      </section>`;
    }
    const listenStream = $("listen-stream");
    playbackCtrl.subtitles.attach(listenStream, chapter);
    if (listenStream && playback) playbackCtrl.subtitles.sync(playback, false);
    main.dataset.route = route.name;
    main.dataset.location = locationKey;
    main.setAttribute("aria-busy", "false");
    const boardPicker = main.querySelector(".board-picker");
    if (boardPicker) {
      const selected = boardPicker.querySelector('[aria-current="page"]');
      boardPicker.scrollTop =
        boardScroll ??
        Math.max(
          0,
          (selected ? selected.offsetTop + selected.offsetHeight : 0) -
            boardPicker.clientHeight,
        );
    }
    if (sameLocation) {
      for (const [id, open] of openPanels) {
        const panel = $(id);
        if (panel) panel.open = open;
      }
      const nextPane = scrollPane && $(scrollPane.id);
      if (
        nextPane &&
        nextPane.dataset.studyTab === scrollPane.dataset.studyTab
      ) {
        if (nextPane.dataset.mode !== scrollPane.dataset.mode)
          alignCurrentSubtitle(nextPane);
        else nextPane.scrollTop = paneScroll;
      }
      const nextFocus = focused?.id
        ? $(focused.id)
        : focused?.dataset.action &&
          [
            ...main.querySelectorAll(
              `[data-action="${focused.dataset.action}"]`,
            ),
          ].find((el) =>
            Object.entries(focused.dataset).every(
              ([key, value]) => el.dataset[key] === value,
            ),
          );
      nextFocus?.focus({ preventScroll: true });
    } else if (wasLibrary && $("catalog-heading")) {
      $("catalog-heading").focus({ preventScroll: true });
    } else {
      main.scrollTop = 0;
      window.scrollTo(0, 0);
      const stream = $("listen-stream");
      if (stream) alignCurrentSubtitle(stream);
      const target = main.querySelector(
        ".study-point details[data-target] > summary, .original-sentence[data-target]",
      );
      target?.scrollIntoView({
        block: target.matches(".original-sentence") ? "start" : "nearest",
      });
      if (hadRoute)
        (target || main.querySelector("h1"))?.focus({ preventScroll: true });
    }
    if (route.name === "study" && playback?.chapter?.id === chapter?.id) {
      updateStudyPlayback(main, playback);
    }
    playbackCtrl.updateMiniPlayer(playback);
  }

  function readingVocabulary() {
    return (
      (route.name === "notebook" && route.view === "words") ||
      (route.name === "study" && studyOpts.tab === "words")
    );
  }

  function refreshVocabulary() {
    if (!readingVocabulary()) return;
    const missing = groupedVocabulary(
      state,
      route.name === "study" ? chapter.id : undefined,
    )
      .filter(
        ({ word, favorite, records }) =>
          !Object.hasOwn(dictionary, word) &&
          (!route.saved || favorite) &&
          (!route.chapter ||
            records.some((record) => record.chapter === route.chapter)),
      )
      .map(({ word }) => word);
    if (!missing.length) return;
    const req = navId;
    loadDictionary(missing)
      .then(() => {
        if (
          req === navId &&
          readingVocabulary() &&
          missing.some((word) => Object.hasOwn(dictionary, word))
        )
          renderCurrent();
      })
      .catch(() => {});
  }

  async function navigate() {
    const req = ++navId;
    playbackCtrl.subtitles.attach(null);
    route = parseRoute(location.hash, catalog);
    const main = $("main");
    main.setAttribute("aria-busy", "true");
    updateNavLinks();

    if (["listen", "study"].includes(route.name) && route.id) {
      playbackCtrl.cancelMarkQueue();
      main.innerHTML = `<section class="catalog-panel paper-panel route-message">
        <p class="muted">正在载入《${esc(catalog.find((c) => c.id === route.id)?.titleZh || "")}》…</p>
      </section>`;
      try {
        const loaded = await loadChapter(route.id);
        if (req !== navId) return;
        chapter = loaded;
        state.active = chapter.id;
        const s = sessionFor(state, chapter.id);
        if (route.name === "study") {
          if (studyOpts.chapterId !== chapter.id) {
            studyOpts.chapterId = chapter.id;
            studyOpts.sourceParagraph = null;
            studyOpts.tab = "read";
            studyOpts.reciteRecall = false;
            studyOpts.reciteRevealed = new Set();
          }
          if (route.tab) studyOpts.tab = route.tab;
          const paragraph = route.paragraph ?? route.passage;
          studyOpts.sourceParagraph =
            paragraph !== null && paragraph < chapter.paragraphCount
              ? paragraph
              : null;
          studyOpts.sourceSentence =
            studyOpts.tab === "original" &&
            route.sentence !== null &&
            chapter.timing?.sentences?.[route.sentence]
              ? route.sentence
              : null;
          studyOpts.noteIndex = studyOpts.sourceSentence;
        }
        save();
        if (playbackCtrl.playback?.chapter?.id !== chapter.id) {
          playbackCtrl.player.load(chapter, s.position || 0);
        }
        renderCurrent();
        refreshVocabulary();
      } catch (err) {
        if (req !== navId) return;
        document.body.classList.remove("practice-open", "study-open");
        main.setAttribute("aria-busy", "false");
        main.innerHTML = `<section class="catalog-panel paper-panel route-message">
          <h2>暂时无法打开这篇内容</h2>
          <p class="muted">${esc(err.message || "请检查应用文件后重试。")}</p>
          <div class="article-actions route-message-actions">
            <button class="pill-btn primary" data-action="retry-load">重试</button>
            <a class="pill-btn seal-outline" href="#/library">回到文库</a>
          </div>
        </section>`;
      }
      return;
    }

    if (route.name === "notebook") {
      const needed = new Set(
        route.view === "clips"
          ? state.clips.map((x) => x.chapter)
          : route.view === "marks"
            ? catalog
                .filter((c) => state.sessions[c.id]?.marks?.length)
                .map((c) => c.id)
            : [],
      );
      for (const id of needed) {
        try {
          await loadChapter(id);
        } catch {
          /* ignore single missing chapter in overview */
        }
      }
      if (req !== navId) return;
    }

    renderCurrent();
    refreshVocabulary();
  }

  function updateNotebookFilter(key, value) {
    const params = new URLSearchParams(location.hash.split("?")[1]);
    params.set("view", route.view);
    if (value) params.set(key, value);
    else params.delete(key);
    location.hash = `#/notebook?${params}`;
  }

  function saveSentenceNote(content) {
    const index = studyOpts.noteIndex;
    if (!chapter?.timing?.sentences?.[index]) return;
    const next = reviseSentenceNote(state, chapter, index, content);
    if (!save(next)) {
      $("sentence-note-status").textContent = "保存失败，原有批注仍保留";
      return;
    }
    noteDrafts.delete(noteKey());
    renderCurrent();
    $("sentence-note-status").textContent = content
      ? "已保存到本机"
      : "已删除批注";
  }

  bindActions({
    $,
    catalog,
    practice,
    playbackCtrl,
    wordCtrl,
    backupCtrl,
    studyOpts,
    noteDrafts,
    noteKey,
    getState: () => state,
    getRoute: () => route,
    getChapter: () => chapter,
    getListenSubMode: () => listenSubMode,
    setListenSubMode: (mode) => {
      listenSubMode = mode;
    },
    getVocabularyUndo: () => vocabularyUndo,
    save,
    recordEvent,
    notify,
    navigate,
    renderCurrent,
    refreshVocabulary,
    updateNotebookFilter,
    saveSentenceNote,
  });

  bindShortcuts({
    getRoute: () => route,
    hasChapter: () => !!chapter,
    togglePlay: () => {
      playbackCtrl.cancelMarkQueue();
      const playback = playbackCtrl.playback;
      if (
        route?.name === "study" &&
        playback?.paused &&
        playback.range &&
        !playback.rangeLoop
      )
        playbackCtrl.player.clearRange();
      playbackCtrl.player.toggle();
    },
    jumpPlayback: (delta) => {
      playbackCtrl.cancelMarkQueue();
      playbackCtrl.jumpPlayback(delta);
    },
    stepSentence: (delta) => {
      playbackCtrl.cancelMarkQueue();
      playbackCtrl.stepSentence(delta);
    },
    toggleSentenceRepeat: () => {
      playbackCtrl.cancelMarkQueue();
      if (playbackCtrl.playback?.rangeLoop) {
        playbackCtrl.player.setWholeLoop(practice.wholeLoop);
        notify(practice.wholeLoop ? "已切换为整篇循环" : "已切换为播放一遍");
      } else {
        playbackCtrl.seekListening(playbackCtrl.player.position, true);
        notify("已开启单句循环");
      }
    },
    toggleBookmark: () => {
      if (!chapter) return;
      const s = sessionFor(state, chapter.id);
      const added = toggleMark(s, chapter, playbackCtrl.player.position);
      recordEvent(added ? "mark-add" : "mark-remove");
      renderCurrent();
      notify(added ? "已留待回听" : "已移除回听书签");
    },
    cycleSubMode: () => {
      const order = ["blind", "en", "bilingual"];
      listenSubMode = order[(order.indexOf(listenSubMode) + 1) % order.length];
      practice.setSubMode(listenSubMode);
      renderCurrent();
    },
  });

  bindBlindHold($("main"));
  const wordDialog = $("word-dialog");
  wordDialog.addEventListener("click", (e) => {
    if (e.target !== wordDialog) return;
    const { left, right, top, bottom } = wordDialog.getBoundingClientRect();
    if (
      e.clientX < left ||
      e.clientX > right ||
      e.clientY < top ||
      e.clientY > bottom
    )
      wordDialog.close();
  });
  wordDialog.addEventListener("close", wordCtrl.close);
  document.addEventListener("contextmenu", (e) => {
    if (
      (e.pointerType === "touch" ||
        (!e.pointerType && matchMedia("(any-pointer: coarse)").matches)) &&
      e.target.closest("#app") &&
      !e.target.closest('input, textarea, [contenteditable="true"]')
    )
      e.preventDefault();
  });
  window.addEventListener("hashchange", navigate);
  window.addEventListener("pagehide", () => {
    playbackCtrl.player.flush();
  });

  const recovered = storage.recoveryPending && save();
  await navigate();
  if (recovered) notify(storage.notice);
}
