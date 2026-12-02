import { readingParagraph } from "../../domain/study-reading.js";
import { esc, icon, routeLink } from "../../shared/ui.js";

const NOTE_LABELS = {
  context: "词语语境",
  phrase: "短语",
  listen: "听",
};

export const readingHref = (chapter, paragraph) =>
  `study/${chapter.id}?tab=read&paragraph=${paragraph}`;

function paragraphNav(chapter, paragraph) {
  const total = chapter.paragraphs.length;
  const contextParagraphs = new Set(
    chapter.learning.contexts.map((entry) => entry.paragraph),
  );
  const cells = 20;
  const first = Math.max(
    0,
    Math.min(paragraph - Math.floor(cells / 2), total - cells),
  );
  return `<nav class="paragraph-nav" aria-label="跳到原文段落">
    ${Array.from({ length: cells }, (_, index) => {
      const target = first + index;
      if (target >= total)
        return '<span class="paragraph-empty" aria-hidden="true"></span>';
      const context = contextParagraphs.has(target);
      return `<a class="paragraph-cell${context ? " has-context" : ""}"
        href="#/${readingHref(chapter, target)}"
        aria-label="第 ${target + 1} 段${context ? "，有词语语境" : ""}"
        ${target === paragraph ? 'aria-current="page"' : ""}>${target + 1}</a>`;
    }).join("")}
  </nav>`;
}

function sourceText(row, notes, chapter, paragraph, english) {
  const points = new Set([row.start, row.end]);
  const covering = notes.filter(
    (note) => note.start < row.end && note.end > row.start,
  );
  for (const note of covering) {
    points.add(Math.max(row.start, note.start));
    points.add(Math.min(row.end, note.end));
  }
  const stops = [...points].sort((a, b) => a - b);
  return stops
    .slice(1)
    .map((end, index) => {
      const offset = stops[index];
      const text = english(chapter.paragraphs[paragraph].slice(offset, end), {
        chapter,
        paragraph,
        offset,
      });
      const highlight = covering.some(
        (note) => note.start <= offset && note.end >= end,
      );
      const markers = row.notes
        .filter((note) => note.end === end)
        .map(
          (note) =>
            `<sup class="annotation-number" aria-hidden="true">${note.number}</sup>`,
        )
        .join("");
      return `${highlight ? `<span class="hl">${text}</span>` : text}${markers}`;
    })
    .join("");
}

function marginNotes(notes) {
  return notes.length
    ? `<aside class="commentary-notes" aria-label="本句旁批">
      ${notes
        .map(
          (note) => `<div class="margin-note">
        <p class="margin-note-heading">${note.number ? `<span class="annotation-number">${note.number}</span>` : ""}<strong>${NOTE_LABELS[note.type]}</strong></p>
        ${note.quote ? `<p class="margin-note-quote"><span lang="en" class="en-serif">${esc(note.quote)}</span>${note.detail ? ` <span class="fine">${esc(note.detail)}</span>` : ""}</p>` : ""}
        <p>${esc(note.meaning)}</p>
      </div>`,
        )
        .join("")}
    </aside>`
    : "";
}

function previews(chapter, paragraph) {
  return `<nav class="paragraph-previews" aria-label="相邻段落">
    ${[-1, 1]
      .map((step) => {
        const target = paragraph + step;
        const text = chapter.paragraphs[target];
        if (!text) return "";
        const label = step === -1 ? "上一段" : "下一段";
        return routeLink(
          readingHref(chapter, target),
          `<strong>${label} · 第 ${target + 1} 段</strong><span class="preview-copy en-serif" lang="en" aria-hidden="true">${esc(text)}</span>`,
          `study-preview ${step === 1 ? "preview-next" : ""}`,
        );
      })
      .join("")}
  </nav>`;
}

export function readingPanel(chapter, paragraph, english, collectionTools) {
  const { passage, rows, notes } = readingParagraph(chapter, paragraph);
  const question = passage?.question;
  const meaning = chapter.meanings?.[paragraph];
  return `${paragraphNav(chapter, paragraph)}
    <article class="commentary-edition${passage ? " has-passage" : ""}" aria-label="第 ${paragraph + 1} 段原文与评点">
      ${
        passage
          ? `<aside class="passage-overview" aria-label="本段概览">
        <h2>${esc(passage.title)}</h2>
        <p>${esc(passage.objective)}</p>
        <p class="muted">${esc(passage.rationale)}</p>
        <ol>${passage.structure
          .split("→")
          .map((step) => `<li>${esc(step.trim())}</li>`)
          .join("")}</ol>
      </aside>`
          : ""
      }
      <div class="commentary-text">
        ${rows
          .map(
            (row) => `<div class="commentary-row">
          <p class="commentary-prose en-serif" lang="en">${sourceText(row, notes, chapter, paragraph, english)}</p>
          ${marginNotes(row.notes)}
        </div>`,
          )
          .join("")}
        <div class="reading-disclosures">
          ${
            question
              ? `<section class="reading-question">
            <h3>${esc(question.prompt)}</h3>
            <details id="reading-answer" class="lesson-disclosure">
              <summary>答案与原文依据 ${icon("down")}</summary>
              <p>${esc(question.answer)}</p>
              <ul class="en-serif" lang="en">${question.evidence.map((line) => `<li>${esc(line)}</li>`).join("")}</ul>
            </details>
          </section>`
              : ""
          }
          ${
            meaning
              ? `<details id="reading-meaning" class="lesson-disclosure">
            <summary>中文对照 ${icon("down")}</summary>
            <p>${esc(meaning)}</p>
          </details>`
              : ""
          }
          ${collectionTools}
        </div>
      </div>
    </article>
    ${previews(chapter, paragraph)}`;
}

export function readingNext(chapter, paragraph, passage) {
  if (passage?.output.kind === "transfer")
    return routeLink(
      `study/${chapter.id}?tab=transfer&paragraph=${paragraph}`,
      "去应用",
      "pill-btn primary",
    );
  if (passage || paragraph === chapter.paragraphs.length - 1)
    return routeLink(
      `study/${chapter.id}?tab=recite&paragraph=${paragraph}`,
      "去背诵",
      "pill-btn primary",
    );
  return routeLink(
    readingHref(chapter, paragraph + 1),
    "读下一段",
    "pill-btn primary",
  );
}
