import { groupedVocabulary } from "../../domain/learning.js";
import { recitationItems } from "../../domain/study-guide.js";
import {
  action,
  esc,
  favoriteControl,
  icon,
  playControl,
  routeLink,
  sentenceStep,
  updatePlayControl,
} from "../../shared/ui.js";
import { vocabularyCard } from "../../shared/vocabulary.js";
import {
  languageControl,
  originalPanel,
  paragraphTranslation,
  readingPanel,
  studyRangeControl,
} from "./reader.js";

const TABS = [
  ["read", "要点"],
  ["original", "原文"],
  ["recite", "背诵"],
  ["words", "生词本"],
];

function recitationPanel(
  chapter,
  state,
  english,
  language,
  recall = false,
  revealed = new Set(),
) {
  const saved = new Set(
    (state.recitations || [])
      .filter((item) => item.chapter === chapter.id)
      .map((item) => `${item.kind}:${item.index}`),
  );
  const items = recitationItems(chapter);
  const effectiveLanguage = recall ? "bilingual" : language;
  return `<section class="study-guide study-section recitation-sheet" aria-labelledby="recitation-heading">
    <header class="study-section-heading">
      <h2 id="recitation-heading">推荐背诵</h2>
      <div class="recitation-controls">
        ${action("toggle-recite-recall", recall ? "显示英文" : "遮住英文背诵", `aria-pressed="${recall}"`, "pill-btn")}
        ${languageControl(effectiveLanguage, "背诵语言")}
      </div>
    </header>
    <ol class="recitation-list" role="list">
      ${items
        .map(({ kind, index, paragraph, text, offset, range }, order) => {
          const itemKey = `${kind}:${index}`;
          const active = saved.has(itemKey);
          const number = `第 ${order + 1} 条`;
          const label = `${active ? "取消收藏" : "收藏"}${number}`;
          const isHidden = recall && !revealed.has(itemKey);
          const showTranslation = items[order + 1]?.paragraph !== paragraph;
          return `<li class="recitation-item" data-paragraph="${paragraph}" data-kind="${kind}" data-index="${index}">
          <div class="recitation-margin">
            <span class="mono" aria-hidden="true">${String(order + 1).padStart(2, "0")}</span>
            <div class="recitation-actions">
              ${recall ? action("toggle-recite-item", isHidden ? "核对英文" : "重新遮住", `data-item="${itemKey}" aria-pressed="${!isHidden}"`, "pill-btn recitation-reveal") : ""}
              ${studyRangeControl(kind, index, number, range)}
              ${action("toggle-recitation", icon("bookmark"), `data-kind="${kind}" data-index="${index}" aria-pressed="${active}" aria-label="${label}"`, "icon-btn recitation-bookmark")}
            </div>
          </div>
          <div class="recitation-text">
            <p class="recitation-original en-serif${isHidden ? " is-masked" : ""}" lang="en">${english(text, { chapter, paragraph, offset })}</p>
            ${showTranslation ? paragraphTranslation(chapter.meanings[paragraph], effectiveLanguage, kind === "sentence" ? "本段译文" : "") : ""}
          </div>
        </li>`;
        })
        .join("")}
    </ol>
  </section>`;
}

export function studyView({
  chapter: c,
  session,
  state,
  english,
  dictionary = {},
  studyOpts = {},
  noteDraft,
  playback = null,
}) {
  const {
    tab = "read",
    sourceParagraph = null,
    reciteLanguage = "en",
    reciteRecall = false,
    reciteRevealed = new Set(),
  } = studyOpts;
  const paused = playback?.chapter?.id === c.id ? playback.paused : true;
  let panel;
  if (tab === "recite")
    panel = recitationPanel(
      c,
      state,
      english,
      reciteLanguage,
      reciteRecall,
      reciteRevealed,
    );
  else if (tab === "original")
    panel = originalPanel(c, session, english, studyOpts, noteDraft);
  else if (tab === "words") {
    const words = groupedVocabulary(state, c.id);
    const titles = new Map([[c.id, c.titleZh]]);
    panel = `<div class="study-guide"><section class="study-section">
      <div class="lesson-row"><h2 id="study-vocabulary-heading" tabindex="-1">本篇生词</h2>${routeLink(`notebook?view=words&chapter=${c.id}`, "在札记中查看", "pill-btn seal-outline")}</div>
      ${words.length ? `<div class="notebook-records">${words.map((word) => vocabularyCard(word, dictionary, { chapter: c.id, titles })).join("")}</div>` : '<p class="fine muted">暂无生词</p>'}
    </section></div>`;
  } else panel = readingPanel(c, english, sourceParagraph);

  return `<div class="study-shell">
    <header class="study-header paper-panel">
      <div class="stage-title"><h1 tabindex="-1">${esc(c.titleZh)}</h1><p class="stage-subtitle en-serif" lang="en">${esc(c.title)}</p></div>
      <div class="stage-actions">
        ${routeLink(`listen/${c.id}`, `${icon("headphones")} 聆听`, "pill-btn seal-outline practice-shortcut")}
        ${favoriteControl(c, state)}
      </div>
    </header>
    <div class="study-grid">
      <nav class="study-rail paper-panel" aria-label="研读板块">
        ${TABS.map(([id, label]) => `<button type="button" class="study-tab" data-action="study-tab" data-tab="${id}" aria-current="${tab === id ? "page" : "false"}">${label}</button>`).join("")}
      </nav>
      <div class="study-body paper-panel" id="study-body" tabindex="0" role="region" aria-label="研读内容" data-study-tab="${tab}">${panel}</div>
    </div>
    <div class="study-transport paper-panel" role="group" aria-label="研读播放控制">
      <div class="transport-main">${sentenceStep("prev")}${playControl("study-play", paused, false, tab === "recite")}${sentenceStep("next")}</div>
    </div>
  </div>`;
}

export function updateStudyPlayback(root, status) {
  updatePlayControl(root.querySelector("#study-play"), status.paused);
  const previous = root.querySelector('.study-range[data-state="playing"]');
  const active =
    !status.paused && status.range && !status.rangeLoop
      ? root.querySelector(`.study-range[data-start="${status.range.start}"]`)
      : null;
  if (active === previous) return;
  for (const [button, playing] of [
    [previous, false],
    [active, true],
  ]) {
    if (!button) continue;
    button.dataset.state = playing ? "playing" : "paused";
    button.setAttribute(
      "aria-label",
      `${playing ? "暂停" : "播放"}${button.dataset.rangeLabel}`,
    );
  }
}

export function updateStudyLanguage(root, language) {
  for (const text of root.querySelectorAll(".study-translation")) {
    text.hidden = language === "en";
  }
  for (const button of root.querySelectorAll(
    '[data-action="study-language"]',
  )) {
    button.setAttribute(
      "aria-pressed",
      String(button.dataset.language === language),
    );
  }
}
