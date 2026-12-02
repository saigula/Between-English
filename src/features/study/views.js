import {
  action,
  esc,
  icon,
  playControl,
  routeLink,
  sentenceStep,
  textArea,
  time,
  updatePlayControl,
} from "../../shared/ui.js";
import { vocabularyDefinition } from "../../shared/vocabulary.js";
import {
  buildDialogueScenario,
  extractTransferPatterns,
  selectGoldenSentences,
} from "../../domain/study.js";
import { readingNext, readingPanel } from "./reader.js";

const TABS = [
  ["read", "要点"],
  ["recite", "背诵"],
  ["transfer", "应用"],
  ["notes", "笔记"],
  ["words", "生词本"],
];

const playRange = (range, label = "听原音") =>
  Number.isFinite(range?.start) && range.end > range.start
    ? action(
        "play-range",
        `${icon("play")} ${label}`,
        `data-start="${range.start}" data-end="${range.end}"`,
        "pill-btn seal-outline",
      )
    : "";

function recitationButton(state, chapter, kind, index) {
  const saved = state.recitations?.some(
    (entry) =>
      entry.chapter === chapter && entry.kind === kind && entry.index === index,
  );
  return action(
    "toggle-recitation",
    saved ? "已加入背诵" : "加入背诵",
    `data-kind="${kind}" data-index="${index}" aria-pressed="${!!saved}"`,
    "pill-btn",
  );
}

function recitationCard(
  chapter,
  state,
  english,
  kind,
  index,
  heading = "",
  personal = false,
) {
  const sentence =
    kind === "sentence" ? chapter.timing?.sentences?.[index] : null;
  const paragraph = sentence?.paragraph ?? index;
  const text = sentence?.text ?? chapter.paragraphs[paragraph];
  const range = sentence ?? chapter.timing?.paragraphs?.[paragraph];
  return `<article class="lesson-card">
    <header class="lesson-row">
      <strong>${esc(heading || (sentence ? `第 ${index + 1} 句` : `第 ${paragraph + 1} 段`))}</strong>
      ${playRange(range)}
    </header>
    <details id="recite-${personal ? "saved-" : ""}${kind}-${index}" class="lesson-disclosure">
      <summary><span class="recite-show">显示英文</span><span class="recite-hide">遮住英文</span> ${icon("down")}</summary>
      <p class="lesson-prose en-serif" lang="en">${english(text, { chapter, paragraph })}</p>
    </details>
    ${sentence || !chapter.meanings?.[paragraph] ? "" : `<details class="lesson-disclosure"><summary>中文对照 ${icon("down")}</summary><p class="lesson-translation">${esc(chapter.meanings[paragraph])}</p></details>`}
    ${recitationButton(state, chapter.id, kind, index)}
  </article>`;
}

function sourcePicker(chapter, state, english, paragraph, open) {
  const range = chapter.timing?.paragraphs?.[paragraph];
  const sentences = chapter.timing?.sentences || [];
  return `<details id="study-source" class="lesson-disclosure source-picker" ${open ? "open" : ""}>
    <summary>原文选句与查词 ${icon("down")}</summary>
    <div class="lesson-row">
      <label for="study-paragraph">原文段落</label>
      <select id="study-paragraph" class="filter-select">
        ${chapter.paragraphs.map((_, i) => `<option value="${i}" ${i === paragraph ? "selected" : ""}>第 ${i + 1} 段</option>`).join("")}
      </select>
    </div>
    <div class="article-actions">
      ${playRange(range, "听这一段")}
      ${recitationButton(state, chapter.id, "paragraph", paragraph)}
    </div>
    ${sentences
      .map((sentence, index) =>
        sentence.paragraph === paragraph
          ? `
      <div class="source-sentence">
        <p class="lesson-prose en-serif" lang="en">${english(sentence.text, { chapter, paragraph })}</p>
        ${recitationButton(state, chapter.id, "sentence", index)}
      </div>`
          : "",
      )
      .join("")}
    <p class="lesson-translation">${esc(chapter.meanings?.[paragraph] || "")}</p>
  </details>`;
}

function recorderPanel(chapter, paragraph, recording) {
  const status = recording.status || "idle";
  const busy = ["requesting", "recording", "saving"].includes(status);
  const range = chapter.timing?.paragraphs?.[paragraph];
  const isArchived = (take) =>
    take.audioSha256 && take.audioSha256 !== chapter.timing?.audioSha256;
  const records = (recording.records || []).filter(
    (take) => take.chapter === chapter.id,
  );
  return `<details id="recite-recordings" class="lesson-disclosure" ${busy ? "open" : ""}>
    <summary>我的录音 ${icon("down")}</summary>
    <div class="article-actions">
      ${
        status === "recording"
          ? `${action("record-stop", "停止并保存", "", "pill-btn seal-outline")}<span class="mono fine" id="record-elapsed">${time(recording.elapsed || 0)}</span>`
          : action(
              "record-start",
              status === "requesting"
                ? "等待麦克风授权"
                : status === "saving"
                  ? "正在保存"
                  : records.some(
                        (r) => !isArchived(r) && r.paragraph === paragraph,
                      )
                    ? "再录一次"
                    : "开始录音",
              `data-paragraph="${paragraph}" ${busy || !range ? "disabled" : ""}`,
              "pill-btn seal-outline",
            )
      }
      ${playRange(range)}
    </div>
    ${recording.error ? `<p class="fine" role="status">${esc(recording.error)}</p>` : ""}
    ${records
      .map(
        (take) => `<div class="recording-row">
      <span>${isArchived(take) ? "旧版录音 · " : ""}${take.isFirst ? "首次录音" : "后续录音"} · 第 ${take.paragraph + 1} 段 · ${time(take.duration)}${take.saved === false ? " · 请下载保存" : ""}</span>
      <div class="article-actions">
        ${action("record-play", recording.activeId === take.id ? "暂停回放" : "回放", `data-id="${esc(take.id)}"`, "pill-btn seal-outline")}
        ${action("record-download", "下载", `data-id="${esc(take.id)}"`, "pill-btn")}
      </div>
    </div>`,
      )
      .join("")}
  </details>`;
}

function readingCollectionTools(chapter, paragraph, state) {
  return `<details id="reading-tools" class="lesson-disclosure">
    <summary>加入背诵 ${icon("down")}</summary>
    <div class="lesson-row"><span>本段原文</span>${recitationButton(state, chapter.id, "paragraph", paragraph)}</div>
    ${(chapter.timing?.sentences || [])
      .map((sentence, index) =>
        sentence.paragraph === paragraph
          ? `<div class="source-sentence lesson-row"><span class="en-serif" lang="en">${esc(sentence.text)}</span>${recitationButton(state, chapter.id, "sentence", index)}</div>`
          : "",
      )
      .join("")}
  </details>`;
}

function paragraphTransport(chapter, paragraph, passage, playback) {
  const range = chapter.timing?.paragraphs?.[paragraph];
  const playing = range && paragraphPlaying(range, playback);
  const play = range
    ? action(
        "play-study-paragraph",
        `${icon("play")}${icon("pause")}<span>${playing ? "暂停本段" : "播放本段"}</span>`,
        `id="study-paragraph-play" data-start="${range.start}" data-end="${range.end}" data-state="${playing ? "playing" : "paused"}" aria-pressed="${playing}"`,
        "pill-btn seal-outline play-control",
      )
    : "";
  const output = passage?.output;
  return `<div class="study-transport reading-transport paper-panel" role="group" aria-label="本段操作">
    ${play}
    ${output ? `<div class="reading-output"><p>${esc(output.prompt)}</p><p class="fine">${esc(output.purpose)}</p></div>` : ""}
    ${readingNext(chapter, paragraph, passage)}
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

function application(chapter, practice, patterns) {
  const dialogue = buildDialogueScenario(chapter);
  const saved = practice.filter((item) => item.chapter === chapter.id);
  return `<section class="lesson-section">
    <h2>句式和例句</h2>
    ${patterns
      .map(
        (pattern) => `<article class="lesson-card">
      <h3 class="en-serif" lang="en">${esc(pattern.pattern)}</h3>
      <p class="lesson-translation">${esc(pattern.meaning)}</p>
      ${pattern.id !== "curated-phrases" && pattern.sourceSentence ? `<blockquote lang="en" class="lesson-prose en-serif">${esc(pattern.sourceSentence)}</blockquote>` : ""}
      <dl class="expression-list">${pattern.examples.map((example) => `<div><dt class="en-serif" lang="en">${esc(example.en)}</dt><dd>${esc(example.zh)}</dd></div>`).join("")}</dl>
    </article>`,
      )
      .join("")}
  </section>
  <details id="study-dialogue" class="lesson-disclosure lesson-card">
    <summary>情景对话 ${icon("down")}</summary>
    <h3>${esc(dialogue.title)}</h3>
    <dl class="expression-list">${dialogue.turns.map((turn) => `<div><dt><span class="fine">${esc(turn.speaker)}</span> <span class="en-serif" lang="en">${esc(turn.en)}</span></dt><dd>${esc(turn.zh)}</dd></div>`).join("")}</dl>
  </details>
  <section class="lesson-card">
    <form id="transfer-form" data-pattern="${esc(patterns[0]?.pattern || "")}">
      <label for="transfer-input">用这个表达写一句话</label>
      <div class="transfer-form">
        <input id="transfer-input" name="sentence" type="text" maxlength="300" />
        <button type="submit" class="pill-btn primary">保存造句</button>
      </div>
    </form>
    ${saved.map((item) => `<div class="recording-row"><span class="en-serif">${esc(item.text)}</span>${action("remove-custom-sentence", "移除", `data-id="${esc(item.id)}"`, "pill-btn")}</div>`).join("")}
  </section>`;
}

export function studyView({
  chapter: c,
  session,
  state,
  english,
  dictionary = {},
  recording = {},
  practice = [],
  studyOpts = {},
  noteDraft,
  playback = null,
}) {
  const { tab = "read", sourceParagraph = null } = studyOpts;
  const firstPassage = c.learning.passages[0];
  const paragraph = sourceParagraph ?? firstPassage?.paragraph ?? 0;
  const passage = c.learning.passages.find((p) => p.paragraph === paragraph);
  const title = c.titleZh;
  const picks = tab === "recite" ? selectGoldenSentences(c, 3) : [];
  const patterns = tab === "transfer" ? extractTransferPatterns(c) : [];
  const paused = playback?.chapter?.id === c.id ? playback.paused : true;
  let panel;

  if (tab === "recite") {
    const selection = passage ?? firstPassage;
    const saved = (state.recitations || []).filter(
      (entry) => entry.chapter === c.id,
    );
    panel = `<section class="lesson-section">
      <h2>精选背诵</h2>
      ${selection ? recitationCard(c, state, english, "paragraph", selection.paragraph, selection.title) : ""}
      ${picks
        .filter((item) => item.paragraph !== selection?.paragraph)
        .slice(0, 2)
        .map((item) =>
          recitationCard(c, state, english, "sentence", item.sentenceIndex),
        )
        .join("")}
    </section>
    <section class="lesson-section"><h2>我收藏的</h2>
      ${saved.length ? saved.map((item) => recitationCard(c, state, english, item.kind, item.index, "", true)).join("") : '<p class="fine">暂无背诵收藏</p>'}
    </section>
    ${sourcePicker(c, state, english, paragraph)}
    ${recorderPanel(c, selection?.paragraph ?? paragraph, recording)}`;
  } else if (tab === "transfer") {
    panel = application(c, practice, patterns);
  } else if (tab === "notes") {
    panel = `<form id="note-form" class="lesson-card">
      <label for="note"><strong>本篇笔记</strong></label>
      ${textArea("note", noteDraft ?? session.note ?? "", "写下想法、疑问或想保留的内容")}
      <div class="lesson-row">
        <span class="fine" id="note-status" role="status">${noteDraft !== undefined ? "有未保存的修改" : ""}</span>
        <button type="submit" class="pill-btn primary">保存笔记</button>
      </div>
    </form>`;
  } else if (tab === "words") {
    const words = (state.wordContexts || []).filter(
      (item) => item.chapter === c.id,
    );
    panel = `<section class="lesson-section">
      <div class="lesson-row"><h2>本篇生词本</h2>${routeLink("notebook?view=words", "全部生词", "pill-btn seal-outline")}</div>
      ${
        words.length
          ? `<div class="notebook-grid">${words
              .map(
                (word) => `<article class="note-card glass-soft">
        ${vocabularyDefinition(word, dictionary)}
        <p class="article-meta">原文 · 第 ${word.paragraph + 1} 段</p>
        <blockquote class="en-serif notebook-quote" lang="en">${esc(word.sourceQuote)}</blockquote>
      </article>`,
              )
              .join("")}</div>`
          : '<p class="fine">暂无生词</p>'
      }
    </section>
    ${sourcePicker(c, state, english, paragraph)}`;
  } else {
    panel = readingPanel(
      c,
      paragraph,
      english,
      passage ? readingCollectionTools(c, paragraph, state) : "",
    );
  }

  return `<div class="study-shell">
    <header class="study-header paper-panel">
      <div class="stage-title">
        <h1 tabindex="-1">${esc(title)}</h1>
        <p class="stage-subtitle en-serif" lang="en">${esc(c.title)}</p>
      </div>
      ${routeLink(`listen/${c.id}`, `${icon("headphones")} 纯听`, "pill-btn seal-outline practice-shortcut")}
    </header>
    <div class="study-grid">
      <nav class="study-rail paper-panel" aria-label="精学板块">
        ${TABS.map(([id, label]) => `<button type="button" class="study-tab" data-action="study-tab" data-tab="${id}" aria-current="${tab === id ? "page" : "false"}">${label}</button>`).join("")}
      </nav>
      <div class="study-body paper-panel" id="study-body" tabindex="0" role="region" aria-label="精学内容" data-study-tab="${tab}">${panel}</div>
    </div>
    ${
      tab === "read"
        ? paragraphTransport(c, paragraph, passage, playback)
        : `<div class="study-transport paper-panel" role="group" aria-label="精学播放控制">
      <div class="transport-main">
        ${sentenceStep("prev")}
        ${playControl("study-play", paused, false, tab === "recite")}
        ${sentenceStep("next")}
      </div>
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
