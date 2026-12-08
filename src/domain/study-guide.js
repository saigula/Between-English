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

export function sourceSentences(chapter) {
  const groups = chapter.paragraphs.map(() => []);
  for (const [index, cue] of (chapter.timing?.sentences || []).entries()) {
    const group = groups[cue.paragraph];
    const last = group.at(-1);
    const cursor = last ? last.offset + last.text.length : 0;
    const offset = chapter.paragraphs[cue.paragraph].indexOf(cue.text, cursor);
    group.push({ ...cue, index, offset });
  }
  return groups;
}

export function recitationItems(chapter) {
  const { recitation } = chapter.learning.guide;
  const paragraphItem = (paragraph) => ({
    kind: "paragraph",
    index: paragraph,
    paragraph,
    text: chapter.paragraphs[paragraph],
    offset: 0,
    range: chapter.timing.paragraphs[paragraph],
  });
  const groups = sourceSentences(chapter);
  const sentences = groups.flat();
  if (!sentences.length) return recitation.paragraphs.map(paragraphItem);

  const preferred = new Set(recitation.paragraphs);
  const words = [0];
  const retained = [0];
  for (const sentence of sentences) {
    const count = timingWords(sentence.text).length;
    words.push(words.at(-1) + count);
    retained.push(
      retained.at(-1) + (preferred.has(sentence.paragraph) ? count : 0),
    );
  }
  const limit = Math.floor((recitation.totalWords * 7) / 10);
  const choices = [];
  let to = 0;
  let maximum = 0;
  for (let from = 0; from < sentences.length; from++) {
    to = Math.max(to, from);
    while (to < sentences.length && words[to + 1] - words[from] <= limit) to++;
    if (to === from) continue;
    const count = words[to] - words[from];
    choices.push({ from, to, count, retained: retained[to] - retained[from] });
    maximum = Math.max(maximum, count);
  }
  // Within one percentage point of the closest fit, keep more of the editorial selection.
  const minimum = maximum - Math.floor(recitation.totalWords / 100);
  let best = null;
  for (const choice of choices) {
    if (choice.count < minimum) continue;
    if (
      !best ||
      choice.retained > best.retained ||
      (choice.retained === best.retained && choice.count > best.count)
    )
      best = choice;
  }
  if (!best) return recitation.paragraphs.map(paragraphItem);

  return groups.flatMap((group, paragraph) => {
    const first = group[0]?.index;
    const last = group.at(-1)?.index;
    if (first >= best.from && last < best.to) return [paragraphItem(paragraph)];
    return group
      .filter(({ index }) => index >= best.from && index < best.to)
      .map((sentence) => ({ ...sentence, kind: "sentence", range: sentence }));
  });
}
