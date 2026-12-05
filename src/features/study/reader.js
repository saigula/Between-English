import { esc, icon } from "../../shared/ui.js";

const pointLabels = {
  close: "细读",
  phrase: "搭配",
  context: "语境",
  grammar: "句式",
  vocabulary: "词汇",
  paragraph: "段落大意",
};

function pointExample(chapter, item, english) {
  const { paragraph, example, quote } = item;
  const offset = chapter.paragraphs[paragraph].indexOf(example);
  const start = example.indexOf(quote);
  const end = start + quote.length;
  const render = (text, startAt) =>
    english(text, { chapter, paragraph, offset: offset + startAt });
  return `<blockquote class="study-quote en-serif" lang="en">${render(example.slice(0, start), 0)}<span class="hl">${render(quote, start)}</span>${render(example.slice(end), end)}</blockquote>`;
}

function pointNote(chapter, item, english) {
  if (item.kind === "paragraph") {
    return `<p>${esc(chapter.meanings[item.paragraph])}</p>`;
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
