import { readingParagraph } from "../../domain/study-reading.js";
import { esc, icon, routeLink } from "../../shared/ui.js";

export const readingHref = (chapter, paragraph) =>
  `study/${chapter.id}?tab=read&paragraph=${paragraph}`;

function sourceMarkup(chapter, paragraph, english) {
  const text = chapter.paragraphs[paragraph];
  const { notes } = readingParagraph(chapter, paragraph);
  const stops = [
    ...new Set([
      0,
      text.length,
      ...notes.flatMap((note) => [note.start, note.end]),
    ]),
  ].sort((a, b) => a - b);
  return stops
    .slice(1)
    .map((end, i) => {
      const offset = stops[i];
      const part = english(text.slice(offset, end), {
        chapter,
        paragraph,
        offset,
      });
      return notes.some((note) => note.start <= offset && note.end >= end)
        ? `<span class="hl">${part}</span>`
        : part;
    })
    .join("");
}

export function patternCard(pattern, chapter, english, allExamples = false) {
  return `<article class="study-detail">
    <h3 class="en-serif" lang="en">${esc(pattern.pattern)}</h3>
    ${pattern.sourceSentence ? `<blockquote class="study-quote en-serif" lang="en">${english(pattern.sourceSentence, { chapter, paragraph: pattern.paragraph })}</blockquote>` : ""}
    <p>${esc(pattern.meaning)}</p>
    <dl class="study-examples">${pattern.examples
      .slice(0, allExamples ? pattern.examples.length : 1)
      .map(
        (example) => `
      <div><dt class="en-serif" lang="en">${esc(example.en)}</dt><dd>${esc(example.zh)}</dd></div>`,
      )
      .join("")}</dl>
  </article>`;
}

const pointLabels = {
  close: "细读",
  phrase: "表达",
  context: "语境",
  grammar: "句式",
  paragraph: "段意",
};

function pointExample(chapter, item, english) {
  const { paragraph, example, quote } = item;
  const offset = chapter.paragraphs[paragraph].indexOf(example);
  const scope = { chapter, paragraph, offset };
  const start = example.indexOf(quote);
  const end = start + quote.length;
  return `${english(example.slice(0, start), scope)}<span class="hl">${english(quote, { ...scope, offset: offset + start })}</span>${english(example.slice(end), { ...scope, offset: offset + end })}`;
}

function studyPoints(chapter, paragraph, english) {
  const { points } = chapter.learning.guide;
  const firstPoint = points.findIndex((item) => item.paragraph === paragraph);
  return `<section class="study-section study-usage" aria-labelledby="study-points-heading">
    <header class="study-section-heading"><h2 id="study-points-heading">本篇要点</h2><span class="fine muted">${points.length} 项</span></header>
    <ol class="study-points">
      ${points
        .map((item, index) => {
          const label = item.label || item.quote;
          const translation =
            item.kind === "paragraph"
              ? chapter.meanings[item.paragraph]
              : item.meaning;
          return `<li class="study-point" data-kind="${item.kind}" data-paragraph="${item.paragraph}">
          <details id="study-point-${index}"${index === firstPoint ? " open" : ""}>
            <summary>
              <span class="study-point-number mono" aria-hidden="true">${String(index + 1).padStart(2, "0")}</span>
              <span class="study-point-label"><span class="study-point-meta">${pointLabels[item.kind]} · 第 ${item.paragraph + 1} 段</span><strong${item.kind === "grammar" ? "" : ' class="en-serif" lang="en"'}>${esc(label)}</strong></span>
              ${icon("down")}
            </summary>
            <div class="study-point-body">
              ${item.kind === "paragraph" ? "" : `<blockquote class="study-quote en-serif" lang="en">${pointExample(chapter, item, english)}</blockquote>`}
              <p>${item.partOfSpeech ? `<span class="fine muted">${esc(item.partOfSpeech)} </span>` : ""}${esc(translation)}</p>
              ${item.explanation ? `<p>${esc(item.explanation)}</p>` : ""}
              ${item.paragraph === paragraph ? "" : routeLink(readingHref(chapter, item.paragraph), `读第 ${item.paragraph + 1} 段`, "pill-btn")}
            </div>
          </details>
        </li>`;
        })
        .join("")}
    </ol>
  </section>`;
}

function sourceGuide(chapter, paragraph, passage) {
  const guide = chapter.learning.guide;
  return `<section class="study-section study-chapter-intro">
    <h2>篇章脉络</h2><p>${esc(chapter.learning.summary)}</p>
    ${
      guide.outline.length
        ? `<details id="reading-outline" class="lesson-disclosure study-disclosure">
      <summary>查看文章结构 ${icon("down")}</summary>
      <ol>${guide.outline.map((stage) => `<li>${esc(stage)}</li>`).join("")}</ol>
    </details>`
        : ""
    }
    <div class="study-guide-nav">
      <nav aria-label="重点段"><strong class="fine">重点段</strong>${guide.focus
        .map(
          (target) =>
            `<a class="pill-btn" href="#/${readingHref(chapter, target)}" aria-current="${target === paragraph ? "page" : "false"}">第 ${target + 1} 段</a>`,
        )
        .join("")}</nav>
      <label class="reading-picker"><span class="sr-only">浏览全部段落</span>
        <select id="study-paragraph" class="filter-select">${chapter.paragraphs
          .map(
            (_, index) =>
              `<option value="${index}"${index === paragraph ? " selected" : ""}>原文 · 第 ${index + 1} 段</option>`,
          )
          .join("")}</select>
      </label>
    </div>
    ${passage && !passage.title.endsWith(`第 ${paragraph + 1} 段`) ? `<p class="fine muted">${esc(passage.title)}</p>` : ""}
  </section>`;
}

export function readingPanel(chapter, paragraph, english, collectionTools) {
  const { learning } = chapter;
  const passage = learning.passages.find(
    (item) => item.paragraph === paragraph,
  );
  return `<div class="study-guide">
    ${sourceGuide(chapter, paragraph, passage)}
    <section class="study-section study-original">
      <h2>第 ${paragraph + 1} 段原文</h2>
      ${passage && passage.objective !== "按原文顺序复述这一段。" ? `<p class="fine muted">${esc(passage.objective)}</p>` : ""}
      <p class="commentary-prose en-serif" lang="en">${sourceMarkup(chapter, paragraph, english)}</p>
      <details id="reading-meaning" class="lesson-disclosure study-disclosure">
        <summary>中文对照 ${icon("down")}</summary><p>${esc(chapter.meanings[paragraph])}</p>
      </details>
      ${collectionTools}
    </section>
    ${studyPoints(chapter, paragraph, english)}
    </div>`;
}

export function readingNext(chapter, paragraph) {
  const [first, second] = chapter.learning.guide.focus;
  if (paragraph === first)
    return routeLink(
      readingHref(chapter, second),
      "下一个重点段",
      "pill-btn primary",
    );
  if (paragraph === second || paragraph === chapter.paragraphs.length - 1)
    return routeLink(
      `study/${chapter.id}?tab=recite`,
      "去背诵",
      "pill-btn primary",
    );
  return routeLink(
    readingHref(chapter, paragraph + 1),
    "读下一段",
    "pill-btn primary",
  );
}
