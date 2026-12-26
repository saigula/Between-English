import { toggleTheme } from "../shared/theme.js";
import {
  toggleMark,
  hasVocabularyWord,
  removeVocabulary,
  toggleVocabularyFavorite,
} from "../domain/learning.js";
import { SLEEP_MINUTES } from "../domain/playback.js";
import { sessionFor, toggleClip, toggleFavorite } from "../domain/session.js";
import { updateStudyLanguage } from "../features/study/views.js";

export function bindActions({
  $,
  catalog,
  practice,
  playbackCtrl,
  wordCtrl,
  backupCtrl,
  studyOpts,
  noteDrafts,
  noteKey,
  getState,
  getRoute,
  getChapter,
  getListenSubMode,
  setListenSubMode,
  getVocabularyUndo,
  save,
  recordEvent,
  notify,
  navigate,
  renderCurrent,
  refreshVocabulary,
  updateNotebookFilter,
  saveSentenceNote,
}) {
  const { player } = playbackCtrl;

  document.addEventListener("click", async (e) => {
    if (!e.target.closest("#listen-options"))
      $("listen-options")?.removeAttribute("open");
    if (e.target.closest(".skip-link")) {
      e.preventDefault();
      $("main").focus();
      return;
    }
    if (e.target.closest("#listen-playlist a")) $("listen-playlist").close();

    const wordEl = e.target.closest('[data-action="word"]');
    if (wordEl) {
      wordCtrl.openWord(wordEl);
      return;
    }

    const actEl = e.target.closest("[data-action]");
    if (!actEl) return;
    const act = actEl.dataset.action;
    const state = getState();
    const route = getRoute();
    const chapter = getChapter();
    const playback = playbackCtrl.playback;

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
      playbackCtrl.cancelMarkQueue();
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
      playbackCtrl.cancelMarkQueue();
      playbackCtrl.jumpPlayback(-10);
      return;
    }
    if (act === "forward") {
      playbackCtrl.cancelMarkQueue();
      playbackCtrl.jumpPlayback(10);
      return;
    }
    if (act === "prev-sentence") {
      playbackCtrl.cancelMarkQueue();
      playbackCtrl.stepSentence(-1);
      return;
    }
    if (act === "next-sentence") {
      playbackCtrl.cancelMarkQueue();
      playbackCtrl.stepSentence(1);
      return;
    }
    if (act === "close-player") {
      playbackCtrl.closePlayer();
      return;
    }
    if (act === "listen-submode") {
      const mode = actEl.dataset.mode || "en";
      setListenSubMode(mode);
      practice.setSubMode(mode);
      renderCurrent();
      return;
    }
    if (act === "seek-sentence" && chapter) {
      playbackCtrl.cancelMarkQueue();
      const start = Number(actEl.dataset.start);
      if (Number.isFinite(start)) {
        playbackCtrl.seekListening(start);
        if (playback?.paused !== false) player.toggle();
      }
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
      if (studyOpts.tab === "original") {
        studyOpts.originalLanguage = language;
        practice.setLanguage("originalLanguage", language);
      } else {
        studyOpts.reciteLanguage = language;
        practice.setLanguage("reciteLanguage", language);
      }
      updateStudyLanguage($("study-body"), language);
      return;
    }
    if (act === "toggle-recite-recall" && route.name === "study") {
      studyOpts.reciteRecall = !studyOpts.reciteRecall;
      studyOpts.reciteRevealed = new Set();
      renderCurrent();
      return;
    }
    if (act === "toggle-recite-item" && route.name === "study") {
      const key = actEl.dataset.item;
      if (!key) return;
      if (studyOpts.reciteRevealed.has(key))
        studyOpts.reciteRevealed.delete(key);
      else studyOpts.reciteRevealed.add(key);
      renderCurrent();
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
    if (act === "study-range") {
      await playbackCtrl.playStudyRange(actEl);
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
      const vocabularyUndo = getVocabularyUndo();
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
      await playbackCtrl.playReviewRange(actEl);
      return;
    }
    if (act === "play-marked-radio") {
      playbackCtrl.playMarkedRadio();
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
    if (e.target.id === "sentence-note-form" && getRoute()?.name === "study") {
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
      playbackCtrl.cancelMarkQueue();
      playbackCtrl.seekListening(Number(e.target.value));
      return;
    }
    if (e.target.id === "sentence-note" && getChapter()) {
      noteDrafts.set(noteKey(), e.target.value);
      $("sentence-note-status").textContent = "有未保存的修改";
    }
  });

  document.addEventListener("change", (e) => {
    if (e.target.id === "listen-repeat") {
      playbackCtrl.cancelMarkQueue();
      const { value } = e.target;
      if (value === "sentence")
        playbackCtrl.seekListening(player.position, true);
      else if (value === "chapter" || value === "once") {
        player.setWholeLoop(value === "chapter");
        practice.setWholeLoop(value === "chapter");
      }
      return;
    }
    if (e.target.id === "listen-rate") {
      const nextRate = Number(e.target.value);
      player.rate(nextRate);
      practice.setRate(nextRate);
      return;
    }
    if (e.target.id === "listen-sleep") {
      const minutes = Number(e.target.value);
      if (SLEEP_MINUTES.includes(minutes)) playbackCtrl.setSleep(minutes);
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

  return { getListenSubMode };
}
