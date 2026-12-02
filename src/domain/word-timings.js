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
