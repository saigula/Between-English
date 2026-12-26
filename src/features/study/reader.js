import { sourceSentences } from "../../domain/study-guide.js";
import { action, esc, icon, textArea } from "../../shared/ui.js";

const pointLabels = {
  close: "细读",
  phrase: "搭配",
  context: "语境",
  grammar: "句式",
  vocabulary: "词汇",
  paragraph: "段落大意",
};

function pointAudioTarget(chapter, item) {
  const sentences = chapter.timing?.sentences || [];
  const exact = sentences.findIndex(
    (s) =>
      s.paragraph === item.paragraph &&
      (s.text.includes(item.example) || item.example.includes(s.text)),
  );
  if (exact >= 0) {
    return { kind: "sentence", index: exact, range: sentences[exact] };
  }
  const containing = sentences.findIndex(
    (s) => s.paragraph === item.paragraph && s.text.includes(item.quote),
  );
  if (containing >= 0) {
    return {
      kind: "sentence",
      index: containing,
      range: sentences[containing],
    };
  }
  const paraRange = chapter.timing?.paragraphs?.[item.paragraph];
  return paraRange
    ? { kind: "paragraph", index: item.paragraph, range: paraRange }
    : null;
}

function pointExample(chapter, item, english) {
  const { paragraph, example, quote } = item;
  const offset = chapter.paragraphs[paragraph].indexOf(example);
  const start = example.indexOf(quote);
  const end = start + quote.length;
  const render = (text, startAt) =>
    english(text, { chapter, paragraph, offset: offset + startAt });
  const target = pointAudioTarget(chapter, item);
  const audioBtn = target
    ? studyRangeControl(target.kind, target.index, "例句原音", target.range)
    : "";
  return `<div class="study-quote-row">
    <blockquote class="study-quote en-serif" lang="en">${render(example.slice(0, start), 0)}<span class="hl">${render(quote, start)}</span>${render(example.slice(end), end)}</blockquote>
    ${audioBtn}
  </div>`;
}

function pointNote(chapter, item, english) {
  if (item.kind === "paragraph") {
    const paraRange = chapter.timing?.paragraphs?.[item.paragraph];
    return `<div class="study-quote-row">
      <p>${esc(chapter.meanings[item.paragraph])}</p>
      ${paraRange ? studyRangeControl("paragraph", item.paragraph, "本段原音", paraRange) : ""}
    </div>`;
  }
  const pronunciation = item.phonetic
    ? `<span class="fine muted mono" lang="en">[${esc(item.phonetic)}]</span> `
    : "";
  const partOfSpeech = item.partOfSpeech
    ? `<span class="fine muted">${esc(item.partOfSpeech)}</span> `
    : "";
  return `${pointExample(chapter, item, english)}
    <p>${pronunciation}${partOfSpeech}${esc(item.meaning)}</p>
    ${item.explanation ? `<p>${esc(item.explanation)}</p>` : ""}
    ${
      item.transfer
        ? `<div class="point-transfer">
      <strong class="fine">迁移例句</strong>
      <p class="en-serif" lang="en">${esc(item.transfer.en)}</p>
      <p>${esc(item.transfer.zh)}</p>
    </div>`
        : ""
    }`;
}

export function readingPanel(chapter, english, sourceParagraph) {
  const { points } = chapter.learning.guide;
  const target = points.findIndex((item) => item.paragraph === sourceParagraph);
  return `<section class="study-guide study-section point-sheet" aria-labelledby="study-points-heading">
    <header class="study-section-heading">
      <h2 id="study-points-heading">本篇要点</h2><span class="fine muted">${points.length} 条</span>
    </header>
    <ol class="study-points" role="list">
      ${points
        .map(
          (
            item,
            index,
          ) => `<li class="study-point" data-kind="${item.kind}" data-paragraph="${item.paragraph}">
        <details id="study-point-${index}"${index === target ? " data-target" : ""}${index === Math.max(0, target) ? " open" : ""}>
          <summary>
            <span class="study-point-number mono" aria-hidden="true">${String(index + 1).padStart(2, "0")}</span>
            <span class="study-point-label">
              <strong${item.kind === "grammar" ? "" : ' class="en-serif" lang="en"'}>${esc(item.label || item.quote)}</strong>
              <span class="study-point-meta">${pointLabels[item.kind]} · 第 ${item.paragraph + 1} 段</span>
            </span>
            ${icon("down")}
          </summary>
          <div class="study-point-body">${pointNote(chapter, item, english)}</div>
        </details>
      </li>`,
        )
        .join("")}
    </ol>
  </section>`;
}

export function studyRangeControl(kind, index, label, range) {
  if (!range) return "";
  return action(
    "study-range",
    `${icon("play")}${icon("pause")}`,
    `data-kind="${kind}" data-index="${index}" data-start="${range.start}" data-range-label="${label}" data-state="paused" aria-label="播放${label}"`,
    "icon-btn play-control study-range",
  );
}

export function languageControl(language, label) {
  return `<div class="study-languages" role="group" aria-label="${label}">
    ${[
      ["en", "英文"],
      ["bilingual", "中英对照"],
    ]
      .map(([key, text]) =>
        action(
          "study-language",
          text,
          `data-language="${key}" aria-pressed="${key === language}"`,
          "pill-btn",
        ),
      )
      .join("")}
  </div>`;
}

export function paragraphTranslation(text, language, label = "") {
  return `<div class="study-translation"${language === "en" ? " hidden" : ""}>
    ${label ? `<span class="fine muted">${label}</span>` : ""}
    <p lang="zh-CN">${esc(text)}</p>
  </div>`;
}

function sentenceEditor(index, note, draft) {
  return `<form id="sentence-note-form" data-index="${index}">
    <label for="sentence-note">第 ${index + 1} 句批注</label>
    ${textArea("sentence-note", draft ?? note?.text ?? "", "写下你的批注", 'name="annotation" required')}
    <div class="lesson-row">
      <span id="sentence-note-status" class="fine muted" role="status">${draft !== undefined ? "有未保存的修改" : ""}</span>
      <div class="article-actions">
        ${note ? action("delete-sentence-note", "删除批注", "", "pill-btn") : ""}
        <button type="submit" class="pill-btn seal-outline">保存批注</button>
      </div>
    </div>
  </form>`;
}

export function originalPanel(chapter, session, english, opts, draft) {
  const { originalLanguage: language = "en", noteIndex, sourceSentence } = opts;
  const notes = new Map(
    (session?.sentenceNotes || []).map((note) => [note.index, note]),
  );
  const groups = sourceSentences(chapter);
  return `<section class="study-guide study-section original-sheet" aria-labelledby="original-heading">
    <header class="study-section-heading">
      <h2 id="original-heading">原文</h2>
      ${languageControl(language, "原文语言")}
    </header>
    ${groups
      .map(
        (
          group,
          paragraph,
        ) => `<section class="original-paragraph" data-paragraph="${paragraph}" aria-label="第 ${paragraph + 1} 段">
      ${
        group.length
          ? `<ol class="original-sentences" role="list">
        ${group
          .map((sentence) => {
            const { text, offset, index } = sentence;
            const note = notes.get(index);
            const open = index === noteIndex;
            const label = `第 ${index + 1} 句`;
            return `<li class="original-sentence" id="original-sentence-${index}" data-index="${index}" tabindex="-1"${index === sourceSentence ? " data-target" : ""}>
            <p class="original-text en-serif" lang="en">${english(text, { chapter, paragraph, offset })}</p>
            <div class="original-tools">
              ${studyRangeControl("sentence", index, label, sentence)}
              ${action("open-sentence-note", icon("pen"), `id="annotation-toggle-${index}" data-index="${index}" aria-expanded="${open}" aria-controls="annotation-${index}" aria-label="${note ? "查看" : "添加"}${label}批注" title="${note ? "查看批注" : "添加批注"}"`, `icon-btn sentence-note-toggle${note ? " is-noted" : ""}`)}
            </div>
            <div class="sentence-note-region" id="annotation-${index}"${open ? "" : " hidden"}>
              ${open ? sentenceEditor(index, note, draft) : ""}
            </div>
          </li>`;
          })
          .join("")}
      </ol>`
          : `<p class="original-text en-serif" lang="en">${english(chapter.paragraphs[paragraph], { chapter, paragraph })}</p>`
      }
      ${paragraphTranslation(chapter.meanings[paragraph], language, "本段译文")}
    </section>`,
      )
      .join("")}
  </section>`;
}
