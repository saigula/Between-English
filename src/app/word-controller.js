import { esc, action, icon } from "../shared/ui.js";
import { vocabularyFavoriteControl } from "../shared/vocabulary.js";
import {
  wordKey,
  contextFor,
  isVocabularyWord,
  sourceQuoteFor,
  toggleWordContext,
  wordContextKey,
  clearUnlistedVocabularyFavorite,
  toggleVocabularyFavorite,
} from "../domain/learning.js";

export function createWordController({
  $,
  getState,
  getChapter,
  dictionary,
  loadDictionary,
  notify,
  save,
  recordEvent,
  onWordsChanged,
}) {
  let selectedWord = null;
  let selectedContext = null;
  let wordOpener = null;
  let wordLocation = "";
  let loading = false;

  function findContext(key, chapter, paragraph, offset) {
    return (
      (getState().wordContexts || []).find(
        (entry) =>
          entry.chapter === chapter.id &&
          entry.paragraph === paragraph &&
          entry.word === key &&
          (entry.offset === undefined || entry.offset === offset),
      ) || null
    );
  }

  function renderDialog(keepFocus = false) {
    if (!selectedWord || !selectedContext) return;
    const chapter = getChapter(selectedContext.chapter);
    const entry = Object.hasOwn(dictionary, selectedWord)
      ? dictionary[selectedWord]
      : null;
    const annotation =
      selectedContext && chapter
        ? contextFor(
            chapter,
            selectedContext.paragraph,
            selectedWord,
            selectedContext.offset,
          )
        : null;
    const saved =
      selectedContext && chapter
        ? findContext(
            selectedWord,
            chapter,
            selectedContext.paragraph,
            selectedContext.offset,
          )
        : null;

    const editorialSenseId = annotation ? `editorial:${annotation.id}` : null;
    const senses = entry?.senses || [];
    const definition =
      entry?.definition?.trim().split(/\n+/).filter(Boolean) || [];
    const quickSense = saved || {
      senseId: editorialSenseId,
      meaning: annotation?.meaning,
      partOfSpeech: annotation?.partOfSpeech,
    };

    const content = $("word-content");
    const active = document.activeElement;
    const focusAction =
      keepFocus && content.contains(active) && active.matches("button");
    const chosen =
      focusAction && active.matches(".sense-choice")
        ? active.dataset.senseId
        : null;
    const focusFavorite =
      focusAction && active.dataset.action === "toggle-word-favorite";
    const keepMoreOpen = keepFocus && content.querySelector(".word-more")?.open;
    const senseList = (items, offset = 0) => `<ul class="word-senses">
      ${items
        .map((sense, index) => {
          const sid = `dict:${index + offset}`;
          const checked = saved?.senseId === sid;
          return `<li><button type="button" class="sense-choice" data-action="toggle-context-word" data-sense-id="${sid}" data-meaning="${esc(sense)}" data-pos="" aria-pressed="${checked}"><span>${esc(sense)}</span></button></li>`;
        })
        .join("")}
    </ul>`;

    content.innerHTML = `
      <div class="word-dialog-header">
        <h2 id="word-title" class="en-serif" lang="en">${esc(selectedWord)}</h2>
        ${entry?.phonetic ? `<span class="word-phonetic mono">${esc(entry.phonetic)}</span>` : ""}
      </div>
      ${
        annotation
          ? `<div class="word-context">
              <strong class="word-context-label">文中用法 · ${esc(annotation.partOfSpeech)}</strong>
              <p>${esc(annotation.meaning)}</p>
            </div>`
          : ""
      }
      ${
        senses.length
          ? `<section class="word-dictionary" aria-label="词典释义"><h3>词典释义</h3>${senseList(senses.slice(0, 3))}</section>`
          : !annotation
            ? `<p class="word-availability" role="status">${loading ? "正在载入释义…" : "暂无离线释义"}</p>`
            : ""
      }
      ${
        senses.length > 3 || definition.length
          ? `<details class="lesson-disclosure word-more"${keepMoreOpen ? " open" : ""}>
              <summary>${senses.length > 3 ? "更多义项" : "英文释义"}${icon("down")}</summary>
              ${senses.length > 3 ? senseList(senses.slice(3), 3) : ""}
              ${definition.length ? `${senses.length > 3 ? "<h3>英文释义</h3>" : ""}<ol class="word-explanations" lang="en">${definition.map((line) => `<li>${esc(line)}</li>`).join("")}</ol>` : ""}
            </details>`
          : ""
      }
      ${
        isVocabularyWord(selectedWord)
          ? `<div class="word-actions">
        ${vocabularyFavoriteControl(selectedWord, getState().wordFavorites?.includes(selectedWord) || false)}
        ${action(
          "toggle-context-word",
          saved ? "移出生词本" : "加入生词本",
          `data-sense-id="${esc(quickSense.senseId || "")}" data-meaning="${esc(quickSense.meaning || "")}" data-pos="${esc(quickSense.partOfSpeech || "")}"`,
          saved ? "pill-btn seal-outline" : "pill-btn primary",
        )}
      </div>`
          : ""
      }
    `;
    if (focusAction)
      content
        .querySelector(
          chosen
            ? `.sense-choice[data-sense-id="${chosen}"]`
            : `.word-actions [data-action="${focusFavorite ? "toggle-word-favorite" : "toggle-context-word"}"]`,
        )
        ?.focus({ preventScroll: true });
  }

  async function openWord(target) {
    const word = target.dataset.word;
    const chapterId = target.dataset.chapter;
    const paragraph = Number(target.dataset.paragraph);
    const offset = Number(target.dataset.offset);
    const chapter = getChapter(chapterId);
    const sourceText = chapter?.paragraphs?.[paragraph];
    if (
      !word ||
      !sourceText ||
      !Number.isInteger(offset) ||
      offset < 0 ||
      offset >= sourceText.length
    )
      return;

    wordOpener = target;
    wordLocation = location.hash;
    selectedWord = wordKey(word, dictionary);
    const sourceQuote = sourceQuoteFor(sourceText, offset);
    selectedContext = {
      chapter: chapter.id,
      paragraph,
      offset,
      sourceQuote,
      sourceSentence: sourceQuote,
    };

    loading = !Object.hasOwn(dictionary, selectedWord);
    renderDialog();
    const dlg = $("word-dialog");
    if (!dlg.open) dlg.showModal();
    recordEvent?.("word-open", undefined, chapter);

    if (loading) {
      const selection = selectedContext;
      try {
        await loadDictionary(word);
        if (selectedContext !== selection || !dlg.open) return;
        selectedWord = wordKey(word, dictionary);
        loading = false;
        renderDialog(true);
      } catch {
        if (selectedContext !== selection || !dlg.open) return;
        loading = false;
        renderDialog(true);
        notify("离线词典读取失败");
      }
    }
  }

  function toggleSense(button) {
    const chapter = getChapter(selectedContext?.chapter);
    if (
      !selectedWord ||
      !isVocabularyWord(selectedWord) ||
      !selectedContext ||
      !chapter
    )
      return;
    const senseId = button.dataset.senseId || null;
    const meaning = button.dataset.meaning || null;
    const partOfSpeech = button.dataset.pos || null;
    const state = JSON.parse(JSON.stringify(getState()));
    const existing = findContext(
      selectedWord,
      chapter,
      selectedContext.paragraph,
      selectedContext.offset,
    );
    const removing = existing && existing.senseId === senseId;
    if (existing) {
      state.wordContexts = (state.wordContexts || []).filter(
        (entry) => wordContextKey(entry) !== wordContextKey(existing),
      );
    }
    if (!removing) {
      toggleWordContext(state, {
        ...selectedContext,
        word: selectedWord,
        meaning,
        partOfSpeech,
        senseId,
        addedAt: Date.now(),
      });
    }
    const next = removing
      ? clearUnlistedVocabularyFavorite(state, selectedWord)
      : state;
    if (!recordEvent(removing ? "word-remove" : "word-add", next, chapter)) {
      notify("保存失败，生词本未改变");
      return;
    }
    notify(
      removing ? `已移除 ${selectedWord}` : `已加入生词本 · ${selectedWord}`,
    );
    renderDialog(true);
    onWordsChanged?.();
  }

  function toggleFavorite() {
    const chapter = getChapter(selectedContext?.chapter);
    if (!isVocabularyWord(selectedWord) || !chapter) return;
    const current = getState();
    const favorite = current.wordFavorites?.includes(selectedWord);
    const { paragraph, offset } = selectedContext;
    const attach =
      !favorite && !findContext(selectedWord, chapter, paragraph, offset);
    const state = attach ? JSON.parse(JSON.stringify(current)) : current;
    if (attach) {
      const annotation = contextFor(chapter, paragraph, selectedWord, offset);
      toggleWordContext(state, {
        ...selectedContext,
        word: selectedWord,
        meaning: annotation?.meaning ?? null,
        partOfSpeech: annotation?.partOfSpeech ?? null,
        senseId: annotation ? `editorial:${annotation.id}` : null,
        addedAt: Date.now(),
      });
    }
    const next = toggleVocabularyFavorite(state, selectedWord);
    if (!(attach ? recordEvent("word-add", next, chapter) : save(next))) {
      notify("生词收藏保存失败");
      return;
    }
    notify(favorite ? "已取消收藏生词" : "已收藏生词");
    renderDialog(true);
    onWordsChanged?.();
  }

  function close() {
    const dlg = $("word-dialog");
    if (dlg.open) return;
    if (wordOpener?.isConnected && location.hash === wordLocation) {
      (wordOpener.closest("[tabindex]") || wordOpener).focus({
        preventScroll: true,
      });
    }
    selectedWord = null;
    selectedContext = null;
    wordOpener = null;
  }

  return { openWord, toggleSense, toggleFavorite, close };
}
