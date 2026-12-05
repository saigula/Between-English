import { groupedVocabulary } from "../../domain/learning.js";
import {
  action,
  esc,
  favoriteControl,
  icon,
  playControl,
  routeLink,
  sentenceStep,
  textArea,
  updatePlayControl,
} from "../../shared/ui.js";
import { vocabularyCard } from "../../shared/vocabulary.js";
import { readingPanel } from "./reader.js";

const TABS = [
  ["read", "要点"],
  ["recite", "背诵"],
  ["notes", "笔记"],
  ["words", "生词本"],
];

const RECITATION_LANGUAGES = [
  ["en", "英文"],
  ["bilingual", "中英对照"],
];

function recitationPanel(chapter, state, english, language) {
  const saved = new Set(
    (state.recitations || [])
      .filter(
        (item) => item.chapter === chapter.id && item.kind === "paragraph",
      )
      .map((item) => item.index),
  );
  const { paragraphs } = chapter.learning.guide.recitation;
  return `<section class="study-guide study-section recitation-sheet" aria-labelledby="recitation-heading">
    <header class="study-section-heading">
      <h2 id="recitation-heading">推荐背诵</h2>
      <div class="recitation-languages" role="group" aria-label="背诵语言">
        ${RECITATION_LANGUAGES.map(([key, label]) => action("recite-language", label, `data-language="${key}" aria-pressed="${key === language}"`, "pill-btn")).join("")}
      </div>
    </header>
    <ol class="recitation-list" role="list">
      ${paragraphs
        .map((paragraph, index) => {
          const active = saved.has(paragraph);
          const label = `${active ? "取消收藏" : "收藏"}第 ${index + 1} 条`;
          return `<li class="recitation-item" data-paragraph="${paragraph}">
          <div class="recitation-margin">
            <span class="mono" aria-hidden="true">${String(index + 1).padStart(2, "0")}</span>
            ${action("toggle-recitation", icon("bookmark"), `data-kind="paragraph" data-index="${paragraph}" aria-pressed="${active}" aria-label="${label}"`, "icon-btn recitation-bookmark")}
          </div>
          <div class="recitation-text">
            <p class="recitation-original en-serif" lang="en">${english(chapter.paragraphs[paragraph], { chapter, paragraph })}</p>
            <p class="recitation-translation" lang="zh-CN"${language === "en" ? " hidden" : ""}>${esc(chapter.meanings[paragraph])}</p>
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
  } = studyOpts;
  const paused = playback?.chapter?.id === c.id ? playback.paused : true;
  let panel;
  if (tab === "recite")
    panel = recitationPanel(c, state, english, reciteLanguage);
  else if (tab === "notes")
    panel = `<div class="study-guide"><form id="note-form" class="study-section">
      <label for="note"><strong>本篇笔记</strong></label>
      ${textArea("note", noteDraft ?? session.note ?? "", "写下想法、疑问或想保留的内容")}
      <div class="lesson-row">
        <span class="fine" id="note-status" role="status">${noteDraft !== undefined ? "有未保存的修改" : ""}</span>
        <button type="submit" class="pill-btn primary">保存笔记</button>
      </div>
    </form></div>`;
  else if (tab === "words") {
    const words = groupedVocabulary(state, c.id);
    panel = `<div class="study-guide"><section class="study-section">
      <div class="lesson-row"><h2 id="study-vocabulary-heading" tabindex="-1">本篇生词</h2>${routeLink("notebook?view=words", "全部生词", "pill-btn seal-outline")}</div>
      ${words.length ? `<div class="notebook-records">${words.map((word) => vocabularyCard(word, dictionary, { chapter: c.id })).join("")}</div>` : '<p class="fine muted">暂无生词</p>'}
    </section></div>`;
  } else panel = readingPanel(c, english, sourceParagraph);

  return `<div class="study-shell">
    <header class="study-header paper-panel">
      <div class="stage-title"><h1 tabindex="-1">${esc(c.titleZh)}</h1><p class="stage-subtitle en-serif" lang="en">${esc(c.title)}</p></div>
      <div class="stage-actions">
        ${routeLink(`listen/${c.id}`, `${icon("headphones")} 纯听`, "pill-btn seal-outline practice-shortcut")}
        ${favoriteControl(c, state)}
      </div>
    </header>
    <div class="study-grid">
      <nav class="study-rail paper-panel" aria-label="精学板块">
        ${TABS.map(([id, label]) => `<button type="button" class="study-tab" data-action="study-tab" data-tab="${id}" aria-current="${tab === id ? "page" : "false"}">${label}</button>`).join("")}
      </nav>
      <div class="study-body paper-panel" id="study-body" tabindex="0" role="region" aria-label="精学内容" data-study-tab="${tab}">${panel}</div>
    </div>
    <div class="study-transport paper-panel" role="group" aria-label="精学播放控制">
      <div class="transport-main">${sentenceStep("prev")}${playControl("study-play", paused, false, tab === "recite")}${sentenceStep("next")}</div>
    </div>
  </div>`;
}

export function updateStudyPlayback(root, status) {
  updatePlayControl(root.querySelector("#study-play"), status.paused);
}

export function updateRecitationLanguage(root, language) {
  for (const text of root.querySelectorAll(".recitation-translation")) {
    text.hidden = language === "en";
  }
  for (const button of root.querySelectorAll(
    '[data-action="recite-language"]',
  )) {
    button.setAttribute(
      "aria-pressed",
      String(button.dataset.language === language),
    );
  }
}
