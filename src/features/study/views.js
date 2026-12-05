import { groupedVocabulary, studyContexts } from "../../domain/learning.js";
import {
  buildDialogueScenario,
  extractTransferPatterns,
} from "../../domain/study.js";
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
import {
  patternCard,
  readingHref,
  readingNext,
  readingPanel,
} from "./reader.js";

const TABS = [
  ["read", "要点"],
  ["recite", "背诵"],
  ["transfer", "表达"],
  ["notes", "笔记"],
  ["words", "生词本"],
];

function recitationButton(state, chapter, kind, index) {
  const saved = (state.recitations || []).some(
    (entry) =>
      entry.chapter === chapter && entry.kind === kind && entry.index === index,
  );
  return action(
    "toggle-recitation",
    saved ? "已收藏" : "收藏",
    `data-kind="${kind}" data-index="${index}" aria-pressed="${saved}" aria-label="${saved ? "取消收藏" : "收藏"}${kind === "sentence" ? "本句" : "本段"}"`,
    "pill-btn",
  );
}

function recitationCard(
  chapter,
  state,
  english,
  kind,
  index,
  cue,
  saved = false,
) {
  const sentence = kind === "sentence" ? chapter.timing.sentences[index] : null;
  const paragraph = sentence?.paragraph ?? index;
  const range = sentence ?? chapter.timing.paragraphs[paragraph];
  const target =
    kind === "sentence" ? `第 ${index + 1} 句` : `第 ${paragraph + 1} 段`;
  const title = chapter.learning.passages.find(
    (p) => p.paragraph === paragraph,
  )?.title;
  const head =
    !sentence && title && !title.endsWith(target)
      ? `${target} · ${title}`
      : target;
  return `<article class="study-detail recitation-card">
    <header class="lesson-row"><h3>${esc(head)}</h3><div class="article-actions">
      ${range ? action("play-range", `${icon("play")} 听原音`, `data-start="${range.start}" data-end="${range.end}"`, "pill-btn seal-outline") : ""}
      ${recitationButton(state, chapter.id, kind, index)}
    </div></header>
    ${cue ? `<p class="recitation-cue">关键词 <span class="en-serif" lang="en">${esc(cue)}</span></p>` : ""}
    <details id="recite-${saved ? "saved-" : ""}${kind}-${index}" class="lesson-disclosure study-disclosure">
      <summary><span class="recite-show">查看英文</span><span class="recite-hide">遮住英文</span>${icon("down")}</summary>
      <p class="lesson-prose en-serif" lang="en">${english(sentence?.text ?? chapter.paragraphs[paragraph], { chapter, paragraph })}</p>
    </details>
    ${
      sentence
        ? ""
        : `<details id="recite-meaning-${saved ? "saved-" : ""}${index}" class="lesson-disclosure study-disclosure">
      <summary>中文对照 ${icon("down")}</summary><p>${esc(chapter.meanings[paragraph])}</p></details>`
    }
  </article>`;
}

function fullText(chapter, state, english) {
  const sentences = new Map();
  chapter.timing.sentences.forEach((sentence, index) => {
    if (!sentences.has(sentence.paragraph))
      sentences.set(sentence.paragraph, []);
    sentences.get(sentence.paragraph).push({ text: sentence.text, index });
  });
  return `<section class="study-section recitation-full">
    <details id="recite-full-text" class="lesson-disclosure">
      <summary><h2>全篇原文</h2>${icon("down")}</summary>
      ${chapter.paragraphs
        .map(
          (text, paragraph) => `<section class="recitation-passage">
        <header class="lesson-row"><h3>第 ${paragraph + 1} 段</h3>${recitationButton(state, chapter.id, "paragraph", paragraph)}</header>
        <p class="lesson-prose en-serif" lang="en">${english(text, { chapter, paragraph })}</p>
        ${
          sentences.has(paragraph)
            ? `<details id="recite-full-${paragraph}" class="lesson-disclosure study-disclosure">
          <summary>逐句收藏 ${icon("down")}</summary>
          ${sentences
            .get(paragraph)
            .map(
              (item) => `<div class="lesson-row source-sentence">
            <span class="en-serif" lang="en">${esc(item.text)}</span>${recitationButton(state, chapter.id, "sentence", item.index)}
          </div>`,
            )
            .join("")}
        </details>`
            : ""
        }
      </section>`,
        )
        .join("")}
    </details>
  </section>`;
}

function recitationPanel(chapter, state, english) {
  const { paragraphs, sentences, coveredWords, totalWords } =
    chapter.learning.guide.recitation;
  const coverage = Math.round((coveredWords / totalWords) * 100);
  const saved = (state.recitations || []).filter(
    (entry) => entry.chapter === chapter.id,
  );
  return `<div class="study-guide recitation-guide">
    <header class="study-section recitation-intro">
      <h2>推荐背诵</h2>
      <p>约占全文 <strong class="mono">${coverage}%</strong> · ${paragraphs.length} 段、${sentences.length} 句</p>
    </header>
    <section class="study-section" id="recommended-paragraphs"><h2>背诵段落</h2>
      ${paragraphs.map((index) => recitationCard(chapter, state, english, "paragraph", index)).join("")}
    </section>
    <section class="study-section" id="recommended-sentences"><h2>背诵句子</h2>
      ${sentences.map(({ index, cue }) => recitationCard(chapter, state, english, "sentence", index, cue)).join("")}
    </section>
    ${
      saved.length
        ? `<section class="study-section"><details id="recite-my-saves" class="lesson-disclosure">
      <summary><h2>本篇背诵收藏 <span class="fine mono">${saved.length}</span></h2>${icon("down")}</summary>
      ${saved.map((item) => recitationCard(chapter, state, english, item.kind, item.index, null, true)).join("")}
    </details></section>`
        : ""
    }
    ${fullText(chapter, state, english)}
  </div>`;
}

function expressionPanel(chapter, english) {
  const dialogue = buildDialogueScenario(chapter);
  const patterns = extractTransferPatterns(chapter).filter(
    (item) => item.id !== "curated-phrases",
  );
  const contexts = studyContexts(chapter);
  return `<div class="study-guide">
    <section class="study-section"><h2>可迁移表达</h2>
      ${patterns.length ? patterns.map((pattern) => patternCard(pattern, chapter, english, true)).join("") : ""}
      <dl class="study-examples">
        ${chapter.learning.guide.expressions.map((item) => `<div><dt class="en-serif" lang="en">${esc(item.quote)}</dt><dd>${esc(item.meaning)}</dd></div>`).join("")}
      </dl>
    </section>
    ${
      contexts.length
        ? `<section class="study-section">
      <h2>文中词义</h2>
      <dl class="study-examples">${contexts
        .map(
          (item) => `<div>
        <dt class="en-serif" lang="en">${esc(item.word)}</dt>
        <dd>${esc(item.partOfSpeech)} · ${esc(item.meaning)}</dd>
        <dd>${routeLink(readingHref(chapter, item.paragraph), `查看第 ${item.paragraph + 1} 段`, "pill-btn")}</dd>
      </div>`,
        )
        .join("")}</dl>
    </section>`
        : ""
    }
    ${
      dialogue.turns.length
        ? `<section class="study-section"><details id="study-dialogue" class="lesson-disclosure">
      <summary>情景对话 ${icon("down")}</summary>
      <h3>${esc(dialogue.title)}</h3>
      <dl class="study-examples">${dialogue.turns.map((turn) => `<div><dt><span class="fine">${esc(turn.speaker)}</span> <span class="en-serif" lang="en">${esc(turn.en)}</span></dt><dd>${esc(turn.zh)}</dd></div>`).join("")}</dl>
    </details></section>`
        : ""
    }
  </div>`;
}

function readingTools(chapter, paragraph, state) {
  const copied = state.clips.some(
    (item) => item.chapter === chapter.id && item.paragraph === paragraph,
  );
  return `<div class="article-actions">
    ${recitationButton(state, chapter.id, "paragraph", paragraph)}
    ${action("collect", copied ? "取消摘录" : "摘录", `data-paragraph="${paragraph}" aria-pressed="${copied}"`, "pill-btn")}
  </div>`;
}

function paragraphPlaying(range, status) {
  return (
    !!status?.range &&
    !status.paused &&
    status.range.start === range.start &&
    status.range.end === range.end
  );
}

function paragraphTransport(chapter, paragraph, playback) {
  const range = chapter.timing.paragraphs[paragraph];
  const playing = range && paragraphPlaying(range, playback);
  return `<div class="study-transport reading-transport paper-panel" role="group" aria-label="本段操作">
    ${
      range
        ? action(
            "play-study-paragraph",
            `${icon("play")}${icon("pause")}<span>${playing ? "暂停本段" : "播放本段"}</span>`,
            `id="study-paragraph-play" data-start="${range.start}" data-end="${range.end}" data-state="${playing ? "playing" : "paused"}" aria-pressed="${playing}"`,
            "pill-btn seal-outline play-control",
          )
        : ""
    }
    ${readingNext(chapter, paragraph)}
  </div>`;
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
  const { tab = "read", sourceParagraph = null } = studyOpts;
  const paragraph = sourceParagraph ?? c.learning.guide.focus[0];
  const paused = playback?.chapter?.id === c.id ? playback.paused : true;
  let panel;
  if (tab === "recite") panel = recitationPanel(c, state, english);
  else if (tab === "transfer") panel = expressionPanel(c, english);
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
  } else
    panel = readingPanel(
      c,
      paragraph,
      english,
      readingTools(c, paragraph, state),
    );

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
    ${
      tab === "read"
        ? paragraphTransport(c, paragraph, playback)
        : `<div class="study-transport paper-panel" role="group" aria-label="精学播放控制">
        <div class="transport-main">${sentenceStep("prev")}${playControl("study-play", paused, false, tab === "recite")}${sentenceStep("next")}</div>
      </div>`
    }
  </div>`;
}

export function updateStudyPlayback(root, status) {
  updatePlayControl(root.querySelector("#study-play"), status.paused);
  const paragraph = root.querySelector("#study-paragraph-play");
  if (!paragraph) return;
  const playing = paragraphPlaying(
    {
      start: Number(paragraph.dataset.start),
      end: Number(paragraph.dataset.end),
    },
    status,
  );
  paragraph.dataset.state = playing ? "playing" : "paused";
  paragraph.setAttribute("aria-pressed", String(playing));
  paragraph.querySelector("span").textContent = playing
    ? "暂停本段"
    : "播放本段";
}
