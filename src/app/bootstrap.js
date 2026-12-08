import {
  applyTheme,
  currentTheme,
  desktopScene,
  toggleTheme,
} from "../shared/theme.js";
import { english as englishMarkup } from "../shared/english.js";
import { action, time, esc, updatePlayControl } from "../shared/ui.js";
import {
  wordKey,
  toggleMark,
  activeSentence,
  groupedVocabulary,
  hasVocabularyWord,
  removeVocabulary,
  toggleVocabularyFavorite,
} from "../domain/learning.js";
import { SLEEP_MINUTES } from "../domain/playback.js";
import {
  sessionFor,
  toggleClip,
  mergeListeningRange,
  toggleFavorite,
  reviseSentenceNote,
} from "../domain/session.js";
import {
  catalog,
  legacyCatalog,
  collections,
  desktopBackdrops,
  dictionary,
  loadChapter,
  loadDictionary,
} from "../infrastructure/catalog.js";
import {
  createStorage,
  storedSourceChapters,
} from "../infrastructure/storage.js";
import { createPracticeStore } from "../infrastructure/practice-store.js";
import { createPlayer } from "../infrastructure/player.js";
import { library } from "../features/library/views.js";
import { listenView, updateListenPlayback } from "../features/listen/views.js";
import {
  alignCurrentSubtitle,
  createSubtitlePlayback,
} from "../features/listen/subtitles.js";
import { bindBlindHold } from "../features/listen/hold-to-reveal.js";
import {
  studyView,
  updateStudyLanguage,
  updateStudyPlayback,
} from "../features/study/views.js";
import { notebookView } from "../features/notebook/views.js";
import { aboutView } from "../features/about/views.js";
import { shell } from "./shell.js";
import { parseRoute } from "./router.js";
import { createWordController } from "./word-controller.js";
import { createBackupController } from "./backup-controller.js";
import { bindMobileViewport } from "./mobile-viewport.js";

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

  await Promise.allSettled(
    storedSourceChapters(local, catalog).map(loadChapter),
  );
  const storage = createStorage(catalog, local, legacyCatalog);
  const practice = createPracticeStore(local);
  let state = storage.state;
  let route = null;
  let chapter = null;
  let playback = null;
  let navId = 0;
  let studyRangeId = 0;
  let toastTimer = null;
  let vocabularyUndo = null;
  let sleepTimer = null;
  let sleepMinutes = practice.sleepMinutes;
  const noteDrafts = new Map();

  // Listen & Study ephemeral UI state
  let listenSubMode = "en";
  const studyOpts = {
    tab: "read",
    sourceParagraph: null,
    sourceSentence: null,
    chapterId: null,
    noteIndex: null,
    originalLanguage: "en",
    reciteLanguage: "en",
  };
  const noteKey = () => `${chapter.id}:${studyOpts.noteIndex}`;

  const backdropPaths = {
    light: desktopBackdrops.light.path,
    dark: desktopBackdrops.dark.path,
  };
  const headingScene = () =>
    desktopScene(
      backdropPaths,
      document.documentElement.dataset.theme || currentTheme(),
      "heading-scene",
    );
  document.getElementById("app").innerHTML = shell(
    backdropPaths,
    currentTheme(),
  );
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
        records: (state.wordContexts || []).filter(
          (w) =>
            w.chapter === source.chapter?.id &&
            w.paragraph === source.paragraph,
        ),
      },
    );
  };

  const subtitles = createSubtitlePlayback(() => player.position);
  const player = createPlayer(
    (status) => {
      playback = status;
      if (route?.name === "listen" && chapter?.id === status.chapter?.id) {
        updateListenPlayback(
          $("main"),
          chapter,
          sessionFor(state, chapter.id),
          status,
        );
        subtitles.sync(status);
      }
      if (route?.name === "study" && chapter?.id === status.chapter?.id) {
        updateStudyPlayback($("main"), status);
      }
      updateMiniPlayer(status);
    },
    (id, pos) => {
      sessionFor(state, id).position = pos;
      save();
    },
    (id, start, end) =>
      mergeListeningRange(
        sessionFor(state, id),
        start,
        end,
        catalog.find((c) => c.id === id)?.duration || 0,
      ),
  );

  function setSleep(minutes) {
    clearTimeout(sleepTimer);
    sleepMinutes = minutes;
    const select = $("listen-sleep");
    if (select) select.value = String(minutes);
    if (minutes > 0) {
      sleepTimer = setTimeout(() => {
        player.pause();
        setSleep(0);
        notify("睡眠定时已到，已自动暂停");
      }, minutes * 60_000);
    }
    if (practice.sleepMinutes !== minutes) practice.setSleepMinutes(minutes);
  }
  if (sleepMinutes) setSleep(sleepMinutes);

  function updateMiniPlayer(status) {
    const show =
      status?.chapter && route && !["listen", "study"].includes(route.name);
    $("mini-player").hidden = !show;
    document.body.classList.toggle("has-mini-player", !!show);
    if (!show) return;
    const c = status.chapter;
    $("mini-chapter").textContent = c.titleZh;
    $("mini-title").href = `#/listen/${c.id}`;
    $("mini-sub").textContent =
      `${time(status.position)} / ${time(status.duration)}`;
    updatePlayControl($("mini-play"), status.paused);
  }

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
        sleepMinutes,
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
        scene: headingScene(),
      });
    } else if (route.name === "about") {
      main.innerHTML = aboutView({ catalog, scene: headingScene() });
    } else {
      main.innerHTML = `<section class="catalog-panel paper-panel route-message">
        <h1>没有找到这个页面</h1>
        <p class="muted">链接可能已变更，回到全部篇目继续听读。</p>
        <a class="pill-btn primary" href="#/library">回到全部篇目</a>
      </section>`;
    }
    const listenStream = $("listen-stream");
    subtitles.attach(listenStream, chapter);
    if (listenStream && playback) subtitles.sync(playback, false);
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
    updateMiniPlayer(playback);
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
    subtitles.attach(null);
    route = parseRoute(location.hash, catalog);
    const main = $("main");
    main.setAttribute("aria-busy", "true");
    updateNavLinks();

    if (["listen", "study"].includes(route.name) && route.id) {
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
        if (playback?.chapter?.id !== chapter.id) {
          player.load(chapter, s.position || 0);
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

  function seekListening(position, repeat = playback?.rangeLoop) {
    const sentences = chapter?.timing?.sentences;
    const sentence = repeat
      ? (sentences?.find((item) => position < item.end) ?? sentences?.at(-1))
      : null;
    player.seek(position, sentence);
  }

  function jumpPlayback(delta) {
    if (route.name === "listen") seekListening(player.position + delta);
    else player.jump(delta);
  }

  function stepSentence(delta) {
    if (!chapter?.timing?.sentences?.length) {
      player.jump(delta * 8);
      return;
    }
    const list = chapter.timing.sentences;
    const cur = activeSentence(chapter, player.position);
    const nextIdx =
      cur < 0
        ? delta > 0
          ? 0
          : list.length - 1
        : (cur + delta + list.length) % list.length;
    if (route.name === "listen") seekListening(list[nextIdx].start);
    else player.seek(list[nextIdx].start);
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

  document.addEventListener("click", async (e) => {
    if (!e.target.closest("#listen-options"))
      $("listen-options")?.removeAttribute("open");
    if (e.target.closest(".skip-link")) {
      e.preventDefault();
      $("main").focus();
      return;
    }
    if (e.target.closest("#listen-playlist a")) $("listen-playlist").close();

    // Word tap inside prose
    const wordEl = e.target.closest('[data-action="word"]');
    if (wordEl) {
      wordCtrl.openWord(wordEl);
      return;
    }

    const actEl = e.target.closest("[data-action]");
    if (!actEl) return;
    const act = actEl.dataset.action;

    if (act === "toggle-theme") {
      toggleTheme();
      return;
    }
    if (act === "retry-load") {
      navigate();
      return;
    }
    if (act === "open-playlist") {
      $("listen-playlist").showModal();
      return;
    }
    if (act === "toggle-filters") {
      const fields = $("catalog-filter-fields");
      fields.hidden = !fields.hidden;
      actEl.setAttribute("aria-expanded", String(!fields.hidden));
      return;
    }
    if (act === "play") {
      if (
        actEl.id === "study-play" &&
        playback?.paused &&
        playback.range &&
        !playback.rangeLoop
      )
        player.clearRange();
      player.toggle();
      return;
    }
    if (act === "back") {
      jumpPlayback(-10);
      return;
    }
    if (act === "forward") {
      jumpPlayback(10);
      return;
    }
    if (act === "prev-sentence") {
      stepSentence(-1);
      return;
    }
    if (act === "next-sentence") {
      stepSentence(1);
      return;
    }
    if (act === "close-player") {
      player.reset();
      playback = null;
      updateMiniPlayer(null);
      return;
    }
    if (act === "listen-submode") {
      listenSubMode = actEl.dataset.mode || "en";
      renderCurrent();
      return;
    }
    if (act === "mark-current" && chapter) {
      const s = sessionFor(state, chapter.id);
      const added = toggleMark(s, chapter, player.position);
      recordEvent(added ? "mark-add" : "mark-remove");
      renderCurrent();
      return;
    }
    if (act === "toggle-sent-mark" && chapter) {
      const s = sessionFor(state, chapter.id);
      const start = Number(actEl.dataset.start);
      const added = toggleMark(s, chapter, start + 0.05);
      recordEvent(added ? "mark-add" : "mark-remove");
      renderCurrent();
      return;
    }
    if (act === "remove-mark" && chapter) {
      const s = sessionFor(state, chapter.id);
      s.marks.splice(Number(actEl.dataset.index), 1);
      recordEvent("mark-remove");
      renderCurrent();
      return;
    }
    if (act === "remove-mark-global") {
      const c = catalog.find((x) => x.id === actEl.dataset.chapter);
      if (c && state.sessions[c.id]?.marks) {
        state.sessions[c.id].marks.splice(Number(actEl.dataset.index), 1);
        save();
        renderCurrent();
      }
      return;
    }
    if (act === "study-tab") {
      studyOpts.tab = actEl.dataset.tab || "read";
      renderCurrent();
      refreshVocabulary();
      return;
    }
    if (act === "study-language") {
      const language =
        actEl.dataset.language === "bilingual" ? "bilingual" : "en";
      if (studyOpts.tab === "original") studyOpts.originalLanguage = language;
      else studyOpts.reciteLanguage = language;
      updateStudyLanguage($("study-body"), language);
      return;
    }
    if (act === "open-sentence-note" && route.name === "study") {
      const index = Number(actEl.dataset.index);
      studyOpts.noteIndex = studyOpts.noteIndex === index ? null : index;
      renderCurrent();
      $("sentence-note-form")?.scrollIntoView({ block: "nearest" });
      return;
    }
    if (act === "delete-sentence-note" && route.name === "study") {
      saveSentenceNote("");
      $("sentence-note")?.focus({ preventScroll: true });
      return;
    }
    if (act === "study-range" && chapter && route.name === "study") {
      const index = Number(actEl.dataset.index);
      const span =
        actEl.dataset.kind === "sentence"
          ? chapter.timing.sentences?.[index]
          : chapter.timing.paragraphs?.[index];
      if (!span) return;
      const request = ++studyRangeId;
      const view = navId;
      if (actEl.dataset.state === "playing") {
        player.pause();
        return;
      }
      player.load(chapter, span.start);
      const played = await player.playRange(span.start, span.end);
      if (played === false && request === studyRangeId && view === navId)
        notify("暂时无法播放这个片段，请重试");
      return;
    }
    if (act === "toggle-favorite") {
      const id = actEl.dataset.chapter;
      if (!catalog.some((entry) => entry.id === id)) return;
      const favorites = toggleFavorite(state, id);
      if (save({ ...state, favorites })) {
        notify(favorites.includes(id) ? "已收藏篇目" : "已取消收藏");
        renderCurrent();
      } else notify("篇目收藏保存失败");
      return;
    }
    if (act === "remove-vocabulary") {
      const previous = state;
      const next = removeVocabulary(
        state,
        actEl.dataset.word,
        actEl.dataset.chapter,
        route.name === "notebook",
      );
      if (next === previous) return;
      if (save(next)) {
        notify(`已移除 ${actEl.dataset.word}`, { previous, next });
        renderCurrent();
        ($("notebook-heading") || $("study-vocabulary-heading"))?.focus({
          preventScroll: true,
        });
      } else notify("移除失败，生词仍保留");
      return;
    }
    if (act === "toggle-word-favorite") {
      if (actEl.closest("#word-dialog")) {
        wordCtrl.toggleFavorite();
        return;
      }
      const word = actEl.dataset.word;
      if (!hasVocabularyWord(state, word)) return;
      if (save(toggleVocabularyFavorite(state, word))) {
        renderCurrent();
        if (!document.activeElement?.closest(".vocabulary-card"))
          ($("notebook-heading") || $("study-vocabulary-heading"))?.focus({
            preventScroll: true,
          });
      } else notify("生词收藏保存失败");
      return;
    }
    if (act === "undo-word-removal") {
      if (vocabularyUndo?.next === state && save(vocabularyUndo.previous)) {
        notify("已恢复生词");
        renderCurrent();
      } else notify("暂时无法恢复，请刷新后查看生词本");
      return;
    }
    if (act === "toggle-recitation") {
      const target = actEl.dataset.chapter
        ? catalog.find((item) => item.id === actEl.dataset.chapter)
        : chapter;
      const kind = actEl.dataset.kind;
      const index = Number(actEl.dataset.index);
      if (
        !target ||
        !["sentence", "paragraph"].includes(kind) ||
        !Number.isInteger(index) ||
        index < 0
      )
        return;
      const saved = state.recitations || [];
      const existing = saved.find(
        (entry) =>
          entry.chapter === target.id &&
          entry.kind === kind &&
          entry.index === index,
      );
      const quote =
        existing?.quote ||
        (kind === "sentence"
          ? target.timing?.sentences?.[index]?.text
          : target.paragraphs?.[index]);
      if (!quote) return;
      const recitations = existing
        ? saved.filter((entry) => entry !== existing)
        : [...saved, { chapter: target.id, kind, index, quote }];
      if (save({ ...state, recitations })) {
        notify(existing ? "已移出背诵收藏" : "已加入背诵");
        renderCurrent();
      } else notify("背诵收藏保存失败");
      return;
    }
    if (act === "review-range") {
      const cid = actEl.dataset.chapter;
      const request = navId;
      const loaded = await loadChapter(cid).catch(() => null);
      if (!loaded || request !== navId) return;
      chapter = loaded;
      player.load(loaded, 0);
      await player.whenReady().catch(() => {});
      if (request !== navId) return;
      const range =
        actEl.dataset.kind === "sentence"
          ? loaded.timing?.sentences?.[Number(actEl.dataset.index)]
          : loaded.timing?.paragraphs?.[
              Number(actEl.dataset.index ?? actEl.dataset.paragraph)
            ];
      const start =
        actEl.dataset.start !== undefined
          ? Number(actEl.dataset.start)
          : range?.start;
      const end =
        actEl.dataset.end !== undefined
          ? Number(actEl.dataset.end)
          : range?.end;
      if (Number.isFinite(start) && Number.isFinite(end)) {
        player.playRange(start, end);
      }
      return;
    }
    if (act === "play-marked-radio") {
      const firstMarked = catalog.flatMap((c) =>
        (state.sessions[c.id]?.marks || []).map((m) => ({ c, m })),
      )[0];
      if (!firstMarked) return;
      const loaded = await loadChapter(firstMarked.c.id).catch(() => null);
      if (!loaded) return;
      chapter = loaded;
      player.load(loaded, firstMarked.m.start);
      await player.whenReady().catch(() => {});
      player.playRange(firstMarked.m.start, firstMarked.m.end);
      return;
    }
    if (act === "remove-clip") {
      toggleClip(state, actEl.dataset.chapter, Number(actEl.dataset.paragraph));
      save();
      renderCurrent();
      return;
    }
    if (act === "remove-custom-sentence") {
      if (practice.removeSentence(actEl.dataset.id)) renderCurrent();
      else notify("移除失败，原句仍保留");
      return;
    }
    if (act === "toggle-context-word") {
      wordCtrl.toggleSense(actEl);
      return;
    }
    if (act === "export" || act === "export-notes") {
      backupCtrl.exportJson();
      return;
    }
    if (act === "export-raw") {
      backupCtrl.exportRaw();
      return;
    }
    if (act === "import") {
      $("import-file").value = "";
      $("import-file").click();
      return;
    }
    if (act === "confirm-import") {
      backupCtrl.confirmImport();
      return;
    }
    if (act === "cancel-import") {
      backupCtrl.cancelImport();
      return;
    }
  });

  document.addEventListener("submit", (e) => {
    if (e.target.id === "library-filter") {
      e.preventDefault();
      const fd = new FormData(e.target);
      const params = new URLSearchParams();
      for (const [k, v] of fd.entries()) {
        if (k === "started") {
          params.set("started", "yes");
        } else if (v && !["all", "default"].includes(String(v))) {
          params.set(k, String(v));
        }
      }
      location.hash = `#/library${params.size ? `?${params}` : ""}`;
      return;
    }
    if (e.target.id === "sentence-note-form" && route.name === "study") {
      e.preventDefault();
      const content = $("sentence-note").value.trim();
      if (content) saveSentenceNote(content);
      else $("sentence-note-status").textContent = "请输入批注内容";
      return;
    }
    if (e.target.id === "notebook-word-search") {
      e.preventDefault();
      updateNotebookFilter("q", $("vocabulary-query").value.trim());
    }
  });

  document.addEventListener("input", (e) => {
    if (e.target.id === "listen-seek") {
      seekListening(Number(e.target.value));
      return;
    }
    if (e.target.id === "sentence-note" && chapter) {
      noteDrafts.set(noteKey(), e.target.value);
      $("sentence-note-status").textContent = "有未保存的修改";
    }
  });

  document.addEventListener("change", (e) => {
    if (e.target.id === "listen-repeat") {
      const { value } = e.target;
      if (value === "sentence") seekListening(player.position, true);
      else if (value === "chapter" || value === "once")
        player.setWholeLoop(value === "chapter");
      return;
    }
    if (e.target.id === "listen-rate") {
      player.rate(Number(e.target.value));
      return;
    }
    if (e.target.id === "listen-sleep") {
      const minutes = Number(e.target.value);
      if (SLEEP_MINUTES.includes(minutes)) setSleep(minutes);
      return;
    }
    if (e.target.id === "library-page") {
      location.hash = e.target.value;
      return;
    }
    if (e.target.id === "notebook-chapter") {
      updateNotebookFilter("chapter", e.target.value);
      return;
    }
    if (e.target.id === "import-file") {
      backupCtrl.handleFileSelect(e.target.files?.[0]);
      return;
    }
    if (
      e.target.closest("#library-filter") &&
      (e.target.tagName === "SELECT" || e.target.name === "started")
    ) {
      e.target.closest("form").requestSubmit();
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    const options = e.target.closest("#listen-options[open]");
    if (!options || e.defaultPrevented) return;
    e.preventDefault();
    options.open = false;
    options.querySelector("summary").focus();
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
    player.flush();
  });

  const recovered = storage.recoveryPending && save();
  await navigate();
  if (recovered) notify(storage.notice);
}
