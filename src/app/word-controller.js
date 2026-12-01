import { esc, action } from "../shared/ui.js";
import {
  wordKey,
  contextFor,
  sourceQuoteFor,
  toggleWordContext,
  wordContextKey,
} from "../domain/learning.js";

export function createWordController({
  $,
  getState,
  getChapter,
  dictionary,
  loadDictionary,
  notify,
  recordEvent,
  onWordsChanged,
}) {
  let selectedWord = null;
  let selectedContext = null;
  let wordOpener = null;
  let wordLocation = "";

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

  function renderDialog() {
    if (!selectedWord) return;
    const chapter = getChapter();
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
    const quickSense = saved || {
      senseId: editorialSenseId,
      meaning: annotation?.meaning,
      partOfSpeech: annotation?.partOfSpeech,
    };

    $("word-content").innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px;">
        <h2 id="word-title" class="en-serif" lang="en" style="margin:0;font-size:22px;">${esc(selectedWord)}</h2>
        ${entry?.phonetic ? `<span class="mono fine">[${esc(entry.phonetic)}]</span>` : ""}
      </div>
      ${
        selectedContext?.sourceQuote
          ? `<blockquote class="en-serif" lang="en" style="margin:8px 0;padding:8px 12px;border-left:3px solid var(--accent);background:var(--glass-soft);border-radius:8px;font-size:14px;">${esc(selectedContext.sourceQuote)}</blockquote>`
          : ""
      }
      ${
        annotation
          ? `<div style="margin:8px 0;padding:10px 12px;border-radius:12px;background:var(--accent-soft);">
              <strong style="font-size:12px;color:var(--accent);">本句语境释义 · ${esc(annotation.partOfSpeech)}</strong>
              <p style="margin:4px 0 8px;font-size:14px;">${esc(annotation.meaning)}</p>
            </div>`
          : ""
      }
      ${saved?.meaning ? `<p class="fine">已保存词义 · ${esc(saved.meaning)}</p>` : ""}
      ${action(
        "toggle-context-word",
        saved ? "移出生词本" : "加入生词本",
        `data-sense-id="${esc(quickSense.senseId || "")}" data-meaning="${esc(quickSense.meaning || "")}" data-pos="${esc(quickSense.partOfSpeech || "")}"`,
        saved ? "pill-btn soft" : "pill-btn primary",
      )}
      ${
        senses.length
          ? `<details class="lesson-disclosure"><summary>选择词义</summary><div class="word-senses">
              ${senses
                .slice(0, 6)
                .map((sense, i) => {
                  const sid = `dict:${i}`;
                  const active = saved?.senseId === sid;
                  return `<button type="button" class="sense-choice" data-action="toggle-context-word" data-sense-id="${sid}" data-meaning="${esc(sense)}" data-pos="" aria-pressed="${active}">${active ? "✓ " : ""}${esc(sense)}</button>`;
                })
                .join("")}
            </div></details>`
          : `<p class="fine">也可以先保存这个词，稍后再补释义。</p>`
      }
    `;
  }

  async function openWord(target) {
    const word = target.dataset.word;
    const chapterId = target.dataset.chapter;
    const paragraph = Number(target.dataset.paragraph);
    const offset = Number(target.dataset.offset);
    const chapter = getChapter();
    if (!word || !chapter || chapter.id !== chapterId) return;

    wordOpener = target;
    wordLocation = location.hash;
    selectedWord = wordKey(word, dictionary);
    const sourceText = chapter.paragraphs?.[paragraph] || "";
    const sourceQuote =
      sourceQuoteFor(sourceText, offset) || sourceText.slice(0, 140);
    selectedContext = {
      chapter: chapter.id,
      paragraph,
      offset,
      sourceQuote,
      sourceSentence: sourceQuote,
    };

    renderDialog();
    const dlg = $("word-dialog");
    if (!dlg.open) dlg.showModal();
    recordEvent?.("word-open");

    if (!Object.hasOwn(dictionary, selectedWord)) {
      const selection = selectedContext;
      try {
        await loadDictionary(word);
        if (selectedContext !== selection || !dlg.open) return;
        selectedWord = wordKey(word, dictionary);
        renderDialog();
      } catch {
        notify("离线词典读取失败");
      }
    }
  }

  function toggleSense(button) {
    const chapter = getChapter();
    if (!selectedWord || !selectedContext || !chapter) return;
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
    if (!recordEvent(removing ? "word-remove" : "word-add", state)) {
      notify("保存失败，生词本未改变");
      return;
    }
    notify(
      removing ? `已移除 ${selectedWord}` : `已加入生词本 · ${selectedWord}`,
    );
    renderDialog();
    onWordsChanged?.();
  }

  function close() {
    const dlg = $("word-dialog");
    if (dlg.open) dlg.close();
    if (wordOpener && location.hash === wordLocation) {
      wordOpener.focus?.();
    }
    selectedWord = null;
  }

  return { openWord, toggleSense, close };
}
