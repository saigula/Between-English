import {
  action,
  esc,
  icon,
  playControl,
  routeLink,
  textArea,
  time,
  updatePlayControl,
} from "../../shared/ui.js";
import {
  analyzeSentence,
  buildDialogueScenario,
  extractTransferPatterns,
  selectGoldenSentences,
} from "../../domain/study.js";

const TABS = [
  ["read", "要点"],
  ["recite", "背诵"],
  ["transfer", "应用"],
  ["notes", "笔记"],
  ["words", "生词本"],
];

const playRange = (range, label = "听原音", style = "pill-btn soft") =>
  Number.isFinite(range?.start) && range.end > range.start
    ? action(
        "play-range",
        `${icon("play")} ${label}`,
        `data-start="${range.start}" data-end="${range.end}"`,
        style,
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
    "pill-btn quiet",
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
    <details id="recite-${personal ? "saved-" : ""}${kind}-${index}" class="lesson-disclosure" open>
      <summary><span class="recite-show">显示英文</span><span class="recite-hide">遮住英文</span> ${icon("down")}</summary>
      <p class="lesson-prose en-serif" lang="en">${english(text, { chapter, paragraph })}</p>
    </details>
    ${sentence ? "" : `<p class="lesson-translation">${esc(chapter.meanings?.[paragraph] || "")}</p>`}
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
    <p class="fine">录音保存在本机。每次录音会单独保存。</p>
    <div class="article-actions">
      ${
        status === "recording"
          ? `${action("record-stop", "停止并保存", "", "pill-btn primary")}<span class="mono fine" id="record-elapsed">${time(recording.elapsed || 0)}</span>`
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
              "pill-btn primary",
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
        ${action("record-play", recording.activeId === take.id ? "暂停回放" : "回放", `data-id="${esc(take.id)}"`, "pill-btn soft")}
        ${action("record-download", "下载", `data-id="${esc(take.id)}"`, "pill-btn quiet")}
      </div>
    </div>`,
      )
      .join("")}
  </details>`;
}

function highlights(chapter, state, english, picks, patterns) {
  const passage = chapter.learning.passages[0];
  const phrases = [
    ...(passage.phrases || []).map((phrase) => ({
      ...phrase,
      paragraph: passage.paragraph,
    })),
    ...chapter.learning.contexts,
    ...patterns
      .filter((pattern) => pattern.sourceExcerpt)
      .map((pattern) => ({
        quote: pattern.sourceExcerpt,
        meaning: pattern.meaning,
        paragraph: pattern.paragraph,
      })),
  ];
  const seen = new Set();
  const useful = phrases
    .filter((phrase) => {
      if (seen.has(phrase.quote) || phrase.meaning === "开篇核心表达")
        return false;
      seen.add(phrase.quote);
      return true;
    })
    .slice(0, 8);
  return `<section class="lesson-intro">
    <h2>文章要点</h2>
    <p>${esc(chapter.learning.summary)}</p>
    <p class="fine">点英文词可查词或加入生词本。</p>
  </section>
  <section class="lesson-section">
    <h2>重点句</h2>
    ${picks
      .map((item) => {
        const analysis = analyzeSentence(item.text, passage.phrases);
        const pattern = patterns.find(
          (entry) =>
            entry.sourceSentence === item.text &&
            entry.id !== "curated-phrases",
        );
        const features = analysis.parts
          .filter((part) => part.role !== "核心主干")
          .slice(0, 2);
        return `<article class="lesson-card">
        <details id="highlight-${item.sentenceIndex}" class="lesson-disclosure" open>
          <summary>第 ${item.sentenceIndex + 1} 句 <span class="fine">${esc(pattern?.pattern || item.tags[0])}</span> ${icon("down")}</summary>
          <p class="lesson-prose en-serif" lang="en">${english(item.text, { chapter, paragraph: item.paragraph })}</p>
          ${
            pattern
              ? `<p class="lesson-translation">${esc(pattern.meaning)}</p>`
              : features.length
                ? `<ul class="lesson-points">${features.map((part) => `<li><strong>${esc(part.role)}</strong> ${esc(part.text)} · ${esc(part.note)}</li>`).join("")}</ul>`
                : `<p class="lesson-translation">${esc(item.reason)}</p>`
          }
          <div class="article-actions">${playRange(item, "听这句")}${recitationButton(state, chapter.id, "sentence", item.sentenceIndex)}</div>
        </details>
      </article>`;
      })
      .join("")}
  </section>
  ${
    useful.length
      ? `<section class="lesson-section">
    <h2>固定用法与词组</h2>
    <dl class="expression-list">
      ${useful.map((phrase) => `<div><dt class="en-serif" lang="en">${english(phrase.quote, { chapter, paragraph: phrase.paragraph })}</dt><dd>${esc(phrase.meaning)}</dd></div>`).join("")}
    </dl>
  </section>`
      : ""
  }`;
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
    ${saved.map((item) => `<div class="recording-row"><span class="en-serif">${esc(item.text)}</span>${action("remove-custom-sentence", "移除", `data-id="${esc(item.id)}"`, "pill-btn quiet")}</div>`).join("")}
  </section>`;
}

export function studyView({
  chapter: c,
  session,
  state,
  english,
  recording = {},
  practice = [],
  studyOpts = {},
  noteDraft,
  playback = null,
}) {
  const {
    tab = "read",
    sourceParagraph = null,
    sourceOpen = false,
  } = studyOpts;
  const passage = c.learning.passages[0];
  const paragraph = sourceParagraph ?? passage.paragraph;
  const title = c.titleZh;
  const picks =
    tab === "read" || tab === "recite" ? selectGoldenSentences(c, 3) : [];
  const patterns =
    tab === "read" || tab === "transfer" ? extractTransferPatterns(c) : [];
  const paused = playback?.chapter?.id === c.id ? playback.paused : true;
  let panel;

  if (tab === "recite") {
    const saved = (state.recitations || []).filter(
      (entry) => entry.chapter === c.id,
    );
    panel = `<section class="lesson-section">
      <h2>精选背诵</h2>
      ${recitationCard(c, state, english, "paragraph", passage.paragraph, passage.title)}
      ${picks
        .filter((item) => item.paragraph !== passage.paragraph)
        .slice(0, 2)
        .map((item) =>
          recitationCard(c, state, english, "sentence", item.sentenceIndex),
        )
        .join("")}
    </section>
    <section class="lesson-section"><h2>我收藏的</h2>
      ${saved.length ? saved.map((item) => recitationCard(c, state, english, item.kind, item.index, "", true)).join("") : '<p class="fine">在要点或原文里点「加入背诵」，就能在这里练习。</p>'}
    </section>
    ${sourcePicker(c, state, english, paragraph)}
    ${recorderPanel(c, passage.paragraph, recording)}`;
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
      <div class="lesson-row"><h2>本篇生词本</h2>${routeLink("notebook?view=words", "全部生词", "pill-btn soft")}</div>
      ${
        words.length
          ? `<dl class="expression-list">${words
              .map(
                (word) => `<div>
        <dt class="en-serif" lang="en">${esc(word.word)}</dt>
        <dd>${esc(word.meaning || "待选词义")}</dd>
        <dd class="en-serif" lang="en">${esc(word.sourceQuote)}</dd>
      </div>`,
              )
              .join("")}</dl>`
          : '<p class="fine">轻点原文里的英文单词，再点「加入生词本」。</p>'
      }
    </section>
    ${sourcePicker(c, state, english, paragraph)}`;
  } else {
    panel =
      highlights(c, state, english, picks, patterns) +
      sourcePicker(c, state, english, paragraph, sourceOpen);
  }

  return `<div class="study-shell">
    <header class="study-header glass">
      <div class="stage-title">
        <h1 tabindex="-1">${esc(title)}</h1>
        <p class="stage-subtitle en-serif" lang="en">${esc(c.title)}</p>
      </div>
      ${routeLink(`listen/${c.id}`, `${icon("headphones")} 纯听`, "pill-btn soft practice-shortcut")}
    </header>
    <div class="study-grid">
      <nav class="study-rail glass" aria-label="精学板块">
        <strong class="study-nav-title">本篇精学</strong>
        ${TABS.map(([id, label]) => `<button type="button" class="study-tab" data-action="study-tab" data-tab="${id}" aria-current="${tab === id ? "page" : "false"}">${label}</button>`).join("")}
      </nav>
      <div class="study-body glass" id="study-body" role="region" aria-label="精学内容" data-study-tab="${tab}">${panel}</div>
    </div>
    <div class="study-transport glass" role="group" aria-label="精学播放控制">
      ${action("prev-sentence", `${icon("previous")} 上一句`, "", "pill-btn quiet")}
      ${playControl("study-play", paused, true)}
      ${action("next-sentence", `下一句 ${icon("next")}`, "", "pill-btn quiet")}
    </div>
  </div>`;
}

export function updateStudyPlayback(root, status) {
  updatePlayControl(root.querySelector("#study-play"), status.paused);
}
