import { timingWords } from "./word-timings.js";

const pointCounts = { lighter: 8, layered: 12, challenging: 15 };
const pointKinds = new Set([
  "close",
  "phrase",
  "context",
  "grammar",
  "paragraph",
]);
const filled = (value) => typeof value === "string" && value.trim() !== "";

export function validStudyPoints(points, paragraphs, difficulty) {
  return (
    Array.isArray(points) &&
    points.length === pointCounts[difficulty] &&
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
          filled(item.label)),
    )
  );
}

export function validRecitation(selection, paragraphs, timing) {
  const ordered = (index, prior) =>
    Number.isInteger(index) &&
    index >= 0 &&
    (prior === undefined || index > prior);
  if (
    !selection ||
    !Array.isArray(selection.paragraphs) ||
    !selection.paragraphs.length ||
    !selection.paragraphs.every(
      (p, i) => ordered(p, selection.paragraphs[i - 1]) && timing.paragraphs[p],
    ) ||
    !Array.isArray(selection.sentences) ||
    !selection.sentences.length
  )
    return false;

  const count = (text) => timingWords(text).length;
  const total = paragraphs.reduce((sum, text) => sum + count(text), 0);
  let covered = selection.paragraphs.reduce(
    (sum, p) => sum + count(paragraphs[p]),
    0,
  );
  for (const [i, entry] of selection.sentences.entries()) {
    const sentence = timing.sentences?.[entry?.index];
    if (
      !sentence ||
      !ordered(entry.index, selection.sentences[i - 1]?.index) ||
      selection.paragraphs.includes(sentence.paragraph) ||
      (entry.cue !== undefined &&
        (!filled(entry.cue) || !sentence.text.includes(entry.cue)))
    )
      return false;
    covered += count(sentence.text);
  }

  return (
    total > 0 &&
    total === selection.totalWords &&
    covered === selection.coveredWords &&
    covered * 100 >= total * 50 &&
    covered * 100 <= total * 70
  );
}
