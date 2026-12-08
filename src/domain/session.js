import { isVocabularyWord, wordContextKey } from "./learning.js";

export const STAGES = ["先听", "读懂", "再听", "背诵"];
export const emptyState = () => ({
  version: 2,
  active: null,
  sessions: {},
  clips: [],
  words: [],
  wordContexts: [],
});
export const emptySession = () => ({
  position: 0,
  stage: 0,
  note: "",
  passage: 0,
  drafts: {},
  events: [],
  marks: [],
  listenRanges: [],
  companion: false,
  showTranscript: true,
});
const record = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const text = (value) => typeof value === "string" && value.length <= 20000;
const index = (value, max) =>
  Number.isInteger(value) && value >= 0 && value < max;
const validFavorites = (value) =>
  value === undefined ||
  (Array.isArray(value) &&
    value.length <= 10000 &&
    new Set(value).size === value.length &&
    value.every(
      (id) => typeof id === "string" && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id),
    ));

export function toggleFavorite(state, id) {
  const favorites = state.favorites || [];
  return favorites.includes(id)
    ? favorites.filter((chapter) => chapter !== id)
    : [...favorites, id];
}
export function paragraphCount(chapter) {
  const count = chapter?.paragraphCount ?? chapter?.paragraphs?.length;
  return Number.isInteger(count) && count >= 0 ? count : 0;
}

function validateSentenceNotes(notes, chapter) {
  if (notes === undefined) return;
  if (!Array.isArray(notes) || notes.length > 5000) throw Error("原文批注无效");
  const max =
    chapter?.sentenceCount ?? chapter?.timing?.sentences?.length ?? Infinity;
  const seen = new Set();
  for (const note of notes) {
    const source = chapter?.timing?.sentences?.[note?.index]?.text;
    if (
      !record(note) ||
      !index(note.index, max) ||
      !text(note.quote) ||
      !note.quote.trim() ||
      !text(note.text) ||
      !note.text.trim() ||
      (source !== undefined && note.quote !== source) ||
      seen.has(note.index)
    )
      throw Error("原文批注与篇目不匹配");
    seen.add(note.index);
  }
}

export function reviseSentenceNote(state, chapter, sentence, content) {
  const cue = chapter.timing?.sentences?.[sentence];
  if (!cue) return state;
  const session = state.sessions[chapter.id] || emptySession();
  const notes = (session.sentenceNotes || []).filter(
    (note) => note.index !== sentence,
  );
  if (content) {
    notes.push({ index: sentence, quote: cue.text, text: content });
    notes.sort((a, b) => a.index - b.index);
  }
  return {
    ...state,
    sessions: {
      ...state.sessions,
      [chapter.id]: { ...session, sentenceNotes: notes },
    },
  };
}

export function validateState(value, catalog) {
  if (
    !record(value) ||
    value.version !== 2 ||
    !(value.active === null || typeof value.active === "string") ||
    !record(value.sessions) ||
    !Array.isArray(value.clips)
  )
    throw Error("备份格式不正确");
  const ids = catalog.map((c) => c.id);
  if (value.retired !== undefined) {
    const r = value.retired;
    if (
      !record(r) ||
      !record(r.sessions) ||
      !Array.isArray(r.clips) ||
      !Array.isArray(r.wordContexts) ||
      (r.recitations !== undefined && !Array.isArray(r.recitations)) ||
      !validFavorites(r.favorites) ||
      !(r.active === null || typeof r.active === "string")
    )
      throw Error("归档记录无效");
    for (const session of Object.values(r.sessions))
      validateSentenceNotes(session?.sentenceNotes);
  }
  if (value.active !== null && !ids.includes(value.active))
    throw Error("备份中的篇目不可用");
  if (
    !validFavorites(value.favorites) ||
    value.favorites?.some((id) => !ids.includes(id))
  )
    throw Error("篇目收藏无效");
  if (
    value.reviewPrompts !== undefined &&
    typeof value.reviewPrompts !== "boolean"
  )
    throw Error("复习提示选项无效");
  if (value.prefs !== undefined) {
    const p = value.prefs;
    if (
      !record(p) ||
      Object.keys(p).some((k) => !["realm", "mascot"].includes(k)) ||
      (p.realm !== undefined && !["study", "commute"].includes(p.realm)) ||
      (p.mascot !== undefined && typeof p.mascot !== "boolean")
    )
      throw Error("偏好设置无效");
  }
  for (const [id, s] of Object.entries(value.sessions)) {
    const c = catalog.find((c) => c.id === id);
    if (
      !c ||
      !record(s) ||
      !Number.isFinite(s.position) ||
      s.position < 0 ||
      s.position > c.duration + 2 ||
      !index(s.stage, 4) ||
      !index(s.passage, paragraphCount(c)) ||
      !text(s.note) ||
      !record(s.drafts) ||
      !Array.isArray(s.events)
    )
      throw Error("学习记录无效");
    validateSentenceNotes(s.sentenceNotes, c);
    if (
      (s.companion !== undefined && typeof s.companion !== "boolean") ||
      (s.showTranscript !== undefined && typeof s.showTranscript !== "boolean")
    )
      throw Error("听读选项无效");
    if (s.marks !== undefined) {
      if (!Array.isArray(s.marks) || s.marks.length > 5000)
        throw Error("标记无效");
      const seenMarks = new Set();
      for (const m of s.marks) {
        if (
          !record(m) ||
          !Number.isFinite(m.start) ||
          !Number.isFinite(m.end) ||
          m.start < 0 ||
          m.end <= m.start ||
          m.end > c.duration + 2 ||
          !(m.paragraph === null || index(m.paragraph, paragraphCount(c))) ||
          seenMarks.has(`${m.start}:${m.end}`)
        )
          throw Error("标记时间无效");
        seenMarks.add(`${m.start}:${m.end}`);
      }
    }
    if (s.listenRanges !== undefined) {
      if (!Array.isArray(s.listenRanges) || s.listenRanges.length > 5000)
        throw Error("收听区间无效");
      let previousEnd = 0;
      for (const range of s.listenRanges) {
        if (
          !record(range) ||
          !Number.isFinite(range.start) ||
          !Number.isFinite(range.end) ||
          range.start < previousEnd ||
          range.end <= range.start ||
          range.end > c.duration
        )
          throw Error("收听区间无效");
        previousEnd = range.end;
      }
    }
    for (const [p, d] of Object.entries(s.drafts))
      if (
        !/^(0|[1-9]\d*)$/.test(p) ||
        !index(Number(p), paragraphCount(c)) ||
        !record(d) ||
        !text(d.current) ||
        !(d.first === null || text(d.first))
      )
        throw Error("背诵草稿无效");
    for (const e of s.events)
      if (
        !record(e) ||
        ![
          "stage",
          "reveal",
          "attempt",
          "mark-add",
          "mark-remove",
          "word-add",
          "word-remove",
          "word-open",
          "companion",
          "play-range",
          "comprehension-reveal",
          "output-skip",
          "review",
        ].includes(e.type) ||
        !Number.isFinite(e.at) ||
        e.at < 0 ||
        !index(e.stage, 4)
      )
        throw Error("学习过程记录无效");
  }
  if (
    value.words !== undefined &&
    (!Array.isArray(value.words) ||
      value.words.length > 10000 ||
      new Set(value.words).size !== value.words.length ||
      value.words.some((word) => !isVocabularyWord(word)))
  )
    throw Error("生词记录无效");
  if (value.wordContexts !== undefined) {
    if (!Array.isArray(value.wordContexts) || value.wordContexts.length > 10000)
      throw Error("语境生词记录无效");
    const seenContexts = new Set();
    for (const entry of value.wordContexts) {
      if (!record(entry)) throw Error("语境生词记录无效");
      const chapter = catalog.find((c) => c.id === entry.chapter);
      const key = wordContextKey(entry);
      if (
        !chapter ||
        !index(entry.paragraph, paragraphCount(chapter)) ||
        !isVocabularyWord(entry.word) ||
        (entry.offset !== undefined &&
          (!Number.isInteger(entry.offset) ||
            entry.offset < 0 ||
            entry.offset > 20000)) ||
        !text(entry.sourceQuote) ||
        !entry.sourceQuote.trim() ||
        !new RegExp(`\\b${entry.word}\\b`).test(
          entry.sourceQuote.toLowerCase().replaceAll("’", "'"),
        ) ||
        (entry.sourceSentence !== undefined &&
          (!text(entry.sourceSentence) ||
            !entry.sourceSentence.trim() ||
            !entry.sourceSentence.includes(entry.sourceQuote) ||
            (chapter.paragraphs &&
              !chapter.paragraphs[entry.paragraph].includes(
                entry.sourceSentence,
              )))) ||
        !(
          entry.meaning === null ||
          (text(entry.meaning) && entry.meaning.trim())
        ) ||
        !(
          entry.partOfSpeech === null ||
          (text(entry.partOfSpeech) && entry.partOfSpeech.trim())
        ) ||
        !(
          entry.senseId === null ||
          (typeof entry.senseId === "string" &&
            /^[a-z0-9:-]{1,120}$/.test(entry.senseId))
        ) ||
        !Number.isFinite(entry.addedAt) ||
        entry.addedAt < 0 ||
        seenContexts.has(key) ||
        (chapter.paragraphs &&
          !chapter.paragraphs[entry.paragraph].includes(entry.sourceQuote))
      )
        throw Error("语境生词记录无效");
      if (entry.offset !== undefined && chapter.paragraphs) {
        const paragraph = chapter.paragraphs[entry.paragraph];
        const actual = [...paragraph.matchAll(/[A-Za-z]+(?:[’'][A-Za-z]+)?/g)]
          .find((match) => match.index === entry.offset)?.[0]
          .toLowerCase()
          .replaceAll("’", "'");
        if (
          !(
            actual === entry.word ||
            (actual?.endsWith("'s") && actual.slice(0, -2) === entry.word)
          )
        )
          throw Error("语境生词位置无效");
        let start = paragraph.indexOf(entry.sourceQuote);
        while (
          start >= 0 &&
          !(
            entry.offset >= start &&
            entry.offset < start + entry.sourceQuote.length
          )
        )
          start = paragraph.indexOf(entry.sourceQuote, start + 1);
        if (start < 0) throw Error("语境生词位置无效");
      }
      seenContexts.add(key);
    }
  }
  if (value.wordFavorites !== undefined) {
    const vocabulary = new Set([
      ...(value.words || []),
      ...(value.wordContexts || []).map((entry) => entry.word),
      ...(value.retired?.wordContexts || []).map((entry) => entry?.word),
    ]);
    if (
      !Array.isArray(value.wordFavorites) ||
      value.wordFavorites.length > 10000 ||
      new Set(value.wordFavorites).size !== value.wordFavorites.length ||
      value.wordFavorites.some(
        (word) => !isVocabularyWord(word) || !vocabulary.has(word),
      )
    )
      throw Error("生词收藏无效");
  }
  const seen = new Set();
  for (const c of value.clips) {
    if (!record(c)) throw Error("摘录记录无效");
    const chapter = catalog.find((x) => x.id === c.chapter);
    const key = `${c.chapter}:${c.paragraph}`;
    if (
      !chapter ||
      !index(c.paragraph, paragraphCount(chapter)) ||
      seen.has(key)
    )
      throw Error("摘录记录无效");
    seen.add(key);
  }
  if (value.recitations !== undefined) {
    if (!Array.isArray(value.recitations) || value.recitations.length > 5000)
      throw Error("背诵收藏无效");
    const seenRecitations = new Set();
    for (const entry of value.recitations) {
      const chapter = catalog.find((c) => c.id === entry?.chapter);
      const key = `${entry?.chapter}:${entry?.kind}:${entry?.index}`;
      const max =
        entry?.kind === "paragraph"
          ? paragraphCount(chapter)
          : (chapter?.sentenceCount ?? chapter?.timing?.sentences?.length ?? 0);
      const source =
        entry?.kind === "paragraph"
          ? chapter?.paragraphs?.[entry?.index]
          : chapter?.timing?.sentences?.[entry?.index]?.text;
      if (
        !record(entry) ||
        !chapter ||
        !["sentence", "paragraph"].includes(entry.kind) ||
        !index(entry.index, max) ||
        !text(entry.quote) ||
        !entry.quote.trim() ||
        (source !== undefined && source !== entry.quote) ||
        seenRecitations.has(key)
      )
        throw Error("背诵收藏与篇目不匹配");
      seenRecitations.add(key);
    }
  }
  return value;
}
// 篇目下架后，引用它的记录原样移入 retired，不删除、不改写；
// 其余记录仍须完整通过校验，否则返回 null，由调用方继续暂停保存。
export function retireMissing(value, catalog) {
  if (
    !record(value) ||
    value.version !== 2 ||
    !(value.active === null || typeof value.active === "string") ||
    !record(value.sessions) ||
    !Array.isArray(value.clips) ||
    !validFavorites(value.favorites) ||
    (value.wordContexts !== undefined && !Array.isArray(value.wordContexts)) ||
    (value.recitations !== undefined && !Array.isArray(value.recitations))
  )
    return null;
  const listed = new Set(catalog.map((c) => c.id));
  const gone = (entry) =>
    record(entry) &&
    typeof entry.chapter === "string" &&
    !listed.has(entry.chapter);
  const prior =
    value.retired === undefined
      ? {
          sessions: {},
          clips: [],
          wordContexts: [],
          active: null,
        }
      : value.retired;
  if (
    !record(prior) ||
    !record(prior.sessions) ||
    !Array.isArray(prior.clips) ||
    !Array.isArray(prior.wordContexts) ||
    !validFavorites(prior.favorites) ||
    (prior.recitations !== undefined && !Array.isArray(prior.recitations))
  )
    return null;
  const moved = Object.keys(value.sessions).filter((id) => !listed.has(id));
  const active =
    value.active !== null && !listed.has(value.active) ? value.active : null;
  const clips = value.clips.filter(gone);
  const contexts = (value.wordContexts || []).filter(gone);
  const recitations = (value.recitations || []).filter(gone);
  const favorites = (value.favorites || []).filter((id) => !listed.has(id));
  if (
    (!moved.length &&
      !clips.length &&
      !contexts.length &&
      !recitations.length &&
      !favorites.length &&
      active === null) ||
    moved.some((id) => id in prior.sessions)
  )
    return null;
  const next = {
    ...value,
    active: active === null ? value.active : null,
    sessions: Object.fromEntries(
      Object.entries(value.sessions).filter(([id]) => listed.has(id)),
    ),
    clips: value.clips.filter((c) => !gone(c)),
    ...(value.wordContexts && {
      wordContexts: value.wordContexts.filter((e) => !gone(e)),
    }),
    ...(value.recitations && {
      recitations: value.recitations.filter((e) => !gone(e)),
    }),
    ...(favorites.length && {
      favorites: value.favorites.filter((id) => listed.has(id)),
    }),
    retired: {
      ...prior,
      sessions: {
        ...prior.sessions,
        ...Object.fromEntries(moved.map((id) => [id, value.sessions[id]])),
      },
      clips: [...(prior.clips || []), ...clips],
      wordContexts: [...(prior.wordContexts || []), ...contexts],
      ...(recitations.length && {
        recitations: [...(prior.recitations || []), ...recitations],
      }),
      ...(favorites.length && {
        favorites: [...new Set([...(prior.favorites || []), ...favorites])],
      }),
      active: active ?? prior.active ?? null,
    },
  };
  try {
    return validateState(next, catalog);
  } catch {
    return null;
  }
}

// An old cursor or range can be valid in its own edition without describing the new audio.
export function recoverUpdatedContent(value, catalog, previous) {
  if (
    !record(value) ||
    !record(value.sessions) ||
    !Array.isArray(value.clips) ||
    (value.wordContexts !== undefined && !Array.isArray(value.wordContexts)) ||
    (value.recitations !== undefined && !Array.isArray(value.recitations))
  )
    return null;

  const currentById = new Map(catalog.map((chapter) => [chapter.id, chapter]));
  const incompatible = new Map();
  const valid = (state, chapters) => {
    try {
      return validateState(state, chapters);
    } catch {
      return null;
    }
  };
  for (const old of previous) {
    const current = currentById.get(old.id);
    if (!current) continue;
    const previousChapter =
      old.textSha256 && old.textSha256 === current.textSha256
        ? { ...current, ...old }
        : old;
    const belongs = (entry) => entry?.chapter === old.id;
    const records = {
      ...emptyState(),
      sessions: Object.hasOwn(value.sessions, old.id)
        ? { [old.id]: value.sessions[old.id] }
        : {},
      clips: value.clips.filter(belongs),
      wordContexts: (value.wordContexts || []).filter(belongs),
      recitations: (value.recitations || []).filter(belongs),
    };
    if (valid(records, [current])) continue;
    if (!valid(records, [previousChapter])) return null;
    incompatible.set(old.id, previousChapter);
  }
  if (!incompatible.size) return null;

  const legacyBounds = catalog.map((c) => incompatible.get(c.id) || c);
  const original =
    valid(value, legacyBounds) || retireMissing(value, legacyBounds);
  if (!original) return null;
  const next = JSON.parse(JSON.stringify(original));
  const archive = (next.retired ||= {
    sessions: {},
    clips: [],
    wordContexts: [],
    active: null,
  });
  for (const [id, old] of incompatible) {
    const current = currentById.get(id);
    const sameText = old.textSha256 && old.textSha256 === current.textSha256;
    const session = next.sessions[id];
    if (session) {
      if (Object.hasOwn(archive.sessions, id)) return null;
      archive.sessions[id] = session;
      const sentenceNotes =
        sameText &&
        session.sentenceNotes?.filter((note) =>
          valid(
            {
              ...emptyState(),
              sessions: { [id]: { ...emptySession(), sentenceNotes: [note] } },
            },
            [current],
          ),
        );
      next.sessions[id] = {
        ...emptySession(),
        note: session.note,
        events: session.events,
        ...(sameText && { passage: session.passage, drafts: session.drafts }),
        ...(sentenceNotes?.length && { sentenceNotes }),
      };
    }
    if (!sameText) {
      archive.clips.push(...next.clips.filter((clip) => clip.chapter === id));
      next.clips = next.clips.filter((clip) => clip.chapter !== id);
    }
    for (const field of ["wordContexts", "recitations"]) {
      if (!next[field]) continue;
      next[field] = next[field].filter((entry) => {
        if (
          entry.chapter !== id ||
          valid({ ...emptyState(), [field]: [entry] }, [current])
        )
          return true;
        (archive[field] ||= []).push(entry);
        return false;
      });
    }
  }
  return valid(next, catalog);
}
export function migrateV1(raw, catalog) {
  const old = JSON.parse(raw);
  if (
    !record(old) ||
    old.version !== 1 ||
    !index(old.stage, 4) ||
    !Number.isFinite(old.position) ||
    old.position < 0 ||
    !text(old.note)
  )
    throw Error("旧记录无法安全读取");
  const next = emptyState();
  next.active = catalog[0].id;
  next.sessions[next.active] = {
    ...emptySession(),
    stage: old.stage,
    note: old.note,
    position: Math.min(old.position, catalog[0].duration),
  };
  return validateState(next, catalog);
}
export function sessionFor(state, id) {
  const s = (state.sessions[id] ||= emptySession());
  s.marks ||= [];
  s.listenRanges ||= [];
  s.companion ??= false;
  s.showTranscript ??= true;
  return s;
}

export function mergeListeningRange(session, start, end, duration) {
  if (
    !Number.isFinite(duration) ||
    duration <= 0 ||
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    start < 0 ||
    end <= start ||
    end > duration
  )
    return false;
  const ranges = [...(session.listenRanges || []), { start, end }].sort(
    (a, b) => a.start - b.start,
  );
  const merged = [];
  for (const range of ranges) {
    const last = merged.at(-1);
    if (last && range.start <= last.end)
      last.end = Math.max(last.end, range.end);
    else merged.push({ ...range });
  }
  if (merged.length > 5000) return false;
  session.listenRanges = merged;
  return true;
}

export function hasListenedFully(session, duration) {
  if (!Number.isFinite(duration) || duration <= 0) return false;
  const ranges = session.listenRanges;
  if (!Array.isArray(ranges) || !ranges.length || ranges.length > 5000)
    return false;
  // Native event sampling may miss a fraction of a second at either edge.
  // Interior gaps remain unheard even when they are equally small.
  const edgeTolerance = Math.min(0.25, duration / 100);
  let end = 0;
  for (const [i, range] of ranges.entries()) {
    if (
      !record(range) ||
      !Number.isFinite(range.start) ||
      !Number.isFinite(range.end) ||
      range.start < 0 ||
      range.end <= range.start ||
      range.end > duration ||
      range.start > (i === 0 ? edgeTolerance : end)
    )
      return false;
    end = Math.max(end, range.end);
  }
  return end >= duration - edgeTolerance;
}
export function saveAttempt(session, at) {
  if (!Number.isFinite(at) || at < 0) throw Error("尝试时间无效");
  const draft = session.drafts[session.passage];
  if (!draft?.current.trim()) return false;
  if (draft.first === null) draft.first = draft.current;
  session.events.push({ type: "attempt", at, stage: 3 });
  return true;
}
export function toggleClip(state, chapter, paragraph) {
  const i = state.clips.findIndex(
    (c) => c.chapter === chapter && c.paragraph === paragraph,
  );
  if (i < 0) state.clips.push({ chapter, paragraph });
  else state.clips.splice(i, 1);
}

// 可选偏好：上次使用的板块与是否显示吉祥物。只记录用户的实际选择。
export function setPref(state, key, value) {
  state.prefs = { ...(state.prefs || {}), [key]: value };
  return state;
}
