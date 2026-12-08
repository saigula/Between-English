export function activeParagraph(chapter, position) {
  return (chapter.timing?.paragraphs || []).findIndex(
    (p) => p && position >= p.start && position < p.end,
  );
}
// 逐句时钟来自配音字幕；没有逐句时钟的篇目返回 -1，由段落定位代替。
export function activeSentence(chapter, position) {
  return (chapter.timing?.sentences || []).findIndex(
    (s) => position >= s.start && position < s.end,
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
export function paragraphsForMark(chapter, mark) {
  if (
    !mark ||
    !Number.isFinite(mark.start) ||
    !Number.isFinite(mark.end) ||
    mark.start < 0 ||
    mark.end <= mark.start
  )
    return [];
  const exists = (i) =>
    Number.isInteger(i) &&
    i >= 0 &&
    typeof chapter.paragraphs?.[i] === "string" &&
    chapter.paragraphs[i].trim().length > 0;
  const overlaps = (range) =>
    range &&
    Number.isFinite(range.start) &&
    Number.isFinite(range.end) &&
    range.start >= 0 &&
    range.end > range.start &&
    range.start < mark.end &&
    range.end > mark.start;
  const timed = chapter.timing?.paragraphs || [];
  if (
    exists(mark.paragraph) &&
    (!timed[mark.paragraph] || overlaps(timed[mark.paragraph]))
  )
    return [mark.paragraph];
  return timed.flatMap((range, i) => (exists(i) && overlaps(range) ? [i] : []));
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

export function studyContexts(chapter) {
  const contexts = chapter.learning?.contexts || [];
  const selected = chapter.learning?.guide?.contexts;
  return selected
    ? contexts.filter((entry) => selected.includes(entry.id))
    : contexts;
}

export function contextFor(chapter, paragraph, word, offset = null) {
  const key = word.toLowerCase().replaceAll("’", "'");
  const text = chapter.paragraphs?.[paragraph] || "";
  const matches = studyContexts(chapter).filter((entry) => {
    if (entry.paragraph !== paragraph || entry.word !== key) return false;
    if (offset === null) return true;
    let start = text.indexOf(entry.quote);
    while (start >= 0) {
      if (offset >= start && offset < start + entry.quote.length) return true;
      start = text.indexOf(entry.quote, start + 1);
    }
    return false;
  });
  return matches.length === 1 ? matches[0] : null;
}

export const wordContextKey = (entry) =>
  `${entry.chapter}:${entry.paragraph}:${entry.word}:${entry.sourceQuote}:${entry.offset ?? ""}`;

export const isVocabularyWord = (word) =>
  typeof word === "string" &&
  word.length <= 80 &&
  /^[a-z]+(?:'[a-z]+)?$/.test(word);

export function hasVocabularyWord(state, word) {
  return (
    state.words?.includes(word) ||
    state.wordContexts?.some((entry) => entry.word === word) ||
    state.retired?.wordContexts?.some((entry) => entry?.word === word)
  );
}

export function toggleVocabularyFavorite(state, word) {
  const favorites = state.wordFavorites || [];
  return favorites.includes(word)
    ? { ...state, wordFavorites: favorites.filter((item) => item !== word) }
    : { ...state, wordFavorites: [...favorites, word] };
}

export function clearUnlistedVocabularyFavorite(state, word) {
  return state.wordFavorites?.includes(word) && !hasVocabularyWord(state, word)
    ? toggleVocabularyFavorite(state, word)
    : state;
}

export function groupedVocabulary(state, chapter) {
  const groups = new Map();
  function add(record) {
    if (typeof record?.word !== "string" || !record.word) return;
    if (!groups.has(record.word)) groups.set(record.word, []);
    groups.get(record.word).push(record);
  }
  for (const record of state.wordContexts || []) {
    if (!chapter || record.chapter === chapter) add(record);
  }
  if (!chapter) {
    for (const word of state.words || []) add({ word });
    for (const record of state.retired?.wordContexts || []) add(record);
  }
  return [...groups]
    .sort(([a], [b]) => a.localeCompare(b, "en"))
    .map(([word, records]) => ({
      word,
      records: records.sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0)),
      favorite: state.wordFavorites?.includes(word) || false,
    }));
}

export function removeVocabulary(
  state,
  word,
  chapter,
  includeArchived = !chapter,
) {
  const matches = (record) =>
    record?.word === word && (!chapter || record.chapter === chapter);
  const contexts = state.wordContexts || [];
  const legacy = state.words || [];
  const archived = state.retired?.wordContexts || [];
  if (
    !contexts.some(matches) &&
    (chapter || !legacy.includes(word)) &&
    !(includeArchived && archived.some(matches))
  )
    return state;
  return clearUnlistedVocabularyFavorite(
    {
      ...state,
      wordContexts: contexts.filter((record) => !matches(record)),
      ...(!chapter && { words: legacy.filter((item) => item !== word) }),
      ...(includeArchived &&
        state.retired && {
          retired: {
            ...state.retired,
            wordContexts: archived.filter((record) => !matches(record)),
          },
        }),
    },
    word,
  );
}

export function sourceQuoteFor(text, offset) {
  if (
    typeof text !== "string" ||
    !Number.isInteger(offset) ||
    offset < 0 ||
    offset >= text.length
  )
    return "";
  if (typeof Intl !== "undefined" && Intl.Segmenter) {
    for (const sentence of new Intl.Segmenter("en", {
      granularity: "sentence",
    }).segment(text))
      if (
        offset >= sentence.index &&
        offset < sentence.index + sentence.segment.length
      )
        return sentence.segment.trim();
  }
  // ponytail: older browsers retain a source excerpt; Intl.Segmenter provides whole sentences when available.
  return text.slice(Math.max(0, offset - 80), offset + 160).trim();
}

export function toggleWordContext(state, entry) {
  state.wordContexts ||= [];
  const key = wordContextKey(entry);
  const i = state.wordContexts.findIndex(
    (saved) => wordContextKey(saved) === key,
  );
  if (i >= 0) {
    state.wordContexts.splice(i, 1);
    return false;
  }
  state.wordContexts.push({ ...entry });
  return true;
}
