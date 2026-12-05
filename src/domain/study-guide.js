import { timingWords } from "./word-timings.js";

const pointCounts = { lighter: 15, layered: 20, challenging: 25 };
const pointKinds = new Set([
  "close",
  "phrase",
  "context",
  "grammar",
  "vocabulary",
  "paragraph",
]);
const filled = (value) => typeof value === "string" && value.trim() !== "";

export function validStudyPoints(points, paragraphs, meanings, difficulty) {
  return (
    Array.isArray(points) &&
    points.length >= pointCounts[difficulty] &&
    points.every(
      (item, index) =>
        item &&
        pointKinds.has(item.kind) &&
        Number.isInteger(item.paragraph) &&
        (!index || item.paragraph >= points[index - 1].paragraph) &&
        filled(item.quote) &&
        filled(item.example) &&
        paragraphs[item.paragraph]?.includes(item.example) &&
        item.example.includes(item.quote) &&
        (item.kind === "paragraph" || filled(item.meaning)) &&
        (item.kind !== "close" || filled(item.explanation)) &&
        ((item.kind !== "grammar" && item.kind !== "context") ||
          filled(item.label)) &&
        (item.kind !== "vocabulary" ||
          meanings[item.paragraph]?.includes(item.meaning)) &&
        (item.transfer === undefined ||
          (filled(item.transfer?.en) && filled(item.transfer.zh))),
    ) &&
    new Set(
      points.map((item) => `${item.paragraph}:${item.quote.toLowerCase()}`),
    ).size === points.length
  );
}

export function validRecitation(selection, paragraphs, timing) {
  if (
    !selection ||
    !Array.isArray(selection.paragraphs) ||
    !selection.paragraphs.length ||
    !selection.paragraphs.every(
      (p, i) =>
        Number.isInteger(p) &&
        p >= 0 &&
        timing.paragraphs[p] &&
        (i === 0 || p === selection.paragraphs[i - 1] + 1),
    )
  )
    return false;

  const count = (text) => timingWords(text).length;
  const total = paragraphs.reduce((sum, text) => sum + count(text), 0);
  const covered = selection.paragraphs.reduce(
    (sum, p) => sum + count(paragraphs[p]),
    0,
  );
  return (
    total > 0 &&
    total === selection.totalWords &&
    covered === selection.coveredWords &&
    covered * 100 >= total * 50 &&
    covered * 100 <= total * 70
  );
}
