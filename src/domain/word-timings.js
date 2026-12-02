// Keep internal apostrophes, hyphens and numeric separators with the written word.
const WORD =
  /[\p{L}\p{N}][\p{L}\p{M}\p{N}]*(?:(?:[’'‐‑-]|(?<=\p{N})[.,](?=\p{N}))[\p{L}\p{N}][\p{L}\p{M}\p{N}]*)*/gu;

export function timingWords(text) {
  return Array.from(text.matchAll(WORD), (match) => ({
    w: match[0],
    offset: match.index,
  }));
}

export function estimateWordTimings(text, start, end) {
  if (
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    start < 0 ||
    end <= start
  )
    return [];
  const words = timingWords(text);
  const weights = words.map(({ w }) => w.match(/[\p{L}\p{N}]/gu).length);
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  let count = 0;
  const boundary = () => start + ((end - start) * count) / total;
  return words.map(({ w }, index) => {
    const from = boundary();
    count += weights[index];
    return { w, start: from, end: count === total ? end : boundary() };
  });
}

export function validateSentenceWordTimings(words, sentence) {
  if (
    !Array.isArray(words) ||
    typeof sentence?.text !== "string" ||
    !Number.isFinite(sentence.start) ||
    !Number.isFinite(sentence.end) ||
    sentence.start < 0 ||
    sentence.end <= sentence.start
  )
    return false;
  if (!words.length) return true; // No accepted alignment for this sentence.
  const expected = timingWords(sentence.text);
  if (words.length !== expected.length) return false;
  let previous = sentence.start;
  return words.every((word, index) => {
    if (
      word?.w !== expected[index].w ||
      !Number.isFinite(word.start) ||
      !Number.isFinite(word.end) ||
      word.start < previous ||
      word.end <= word.start ||
      word.end > sentence.end
    )
      return false;
    previous = word.end;
    return true;
  });
}

export function validateChapterWordTimings(entry, timing) {
  return (
    !!entry &&
    typeof entry.method === "string" &&
    !!entry.method.trim() &&
    typeof entry.model === "string" &&
    !!entry.model.trim() &&
    entry.humanReviewed === false &&
    ["audioSha256", "textSha256"].every(
      (key) =>
        /^[a-f0-9]{64}$/.test(entry[key]) && entry[key] === timing?.[key],
    ) &&
    Array.isArray(timing?.sentences) &&
    Array.isArray(entry.sentences) &&
    entry.sentences.length === timing.sentences.length &&
    entry.sentences.some((words) => Array.isArray(words) && words.length > 0) &&
    entry.sentences.every((words, index) =>
      validateSentenceWordTimings(words, timing.sentences[index]),
    )
  );
}

export function wordTimingsForSentence(chapter, index) {
  const sentence = chapter.timing?.sentences?.[index];
  if (!sentence) return [];
  const aligned = chapter.wordTiming?.sentences?.[index];
  return aligned?.length
    ? aligned
    : estimateWordTimings(sentence.text, sentence.start, sentence.end);
}
