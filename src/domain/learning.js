export function activeParagraph(chapter, position) {
  return (chapter.timing?.paragraphs || []).findIndex(
    (p) => p && position >= p.start && position < p.end,
  );
}
export function activeGroup(chapter, position) {
  return (chapter.learning?.groups || []).findIndex(
    (g) => g.start !== null && position >= g.start && position < g.end,
  );
}
export function markAt(session, position, duration = Infinity) {
  if (!Number.isFinite(position) || position < 0 || !(duration > 0)) return -1;
  position = Math.min(position, Math.max(0, duration - 0.001));
  return (session.marks || []).findIndex(
    (m) => position >= m.start && position < m.end,
  );
}
export function toggleMark(session, chapter, position) {
  if (
    !Number.isFinite(position) ||
    position < 0 ||
    !Number.isFinite(chapter.duration) ||
    chapter.duration <= 0 ||
    position > chapter.duration + 2
  )
    return;
  position = Math.min(position, Math.max(0, chapter.duration - 0.001));
  const i = markAt(session, position, chapter.duration);
  if (i >= 0) {
    session.marks = session.marks.filter(
      (m) => position < m.start || position >= m.end,
    );
    return false;
  }
  const p = activeParagraph(chapter, position);
  const range =
    p >= 0
      ? chapter.timing.paragraphs[p]
      : {
          start: Math.max(0, position - 5),
          end: Math.min(chapter.duration, position + 5),
        };
  if (
    !Number.isFinite(range.start) ||
    !Number.isFinite(range.end) ||
    range.start < 0 ||
    range.end <= range.start ||
    range.end > chapter.duration + 2
  )
    return;
  session.marks ||= [];
  session.marks.push({
    start: range.start,
    end: range.end,
    paragraph: p >= 0 ? p : null,
  });
  session.marks.sort((a, b) => a.start - b.start);
  return true;
}
export function wordKey(word, dictionary) {
  const key = word.toLowerCase().replaceAll("’", "'");
  return Object.hasOwn(dictionary, key)
    ? key
    : key.endsWith("'s") && Object.hasOwn(dictionary, key.slice(0, -2))
      ? key.slice(0, -2)
      : key;
}
