export const STAGES = ["先听", "读懂", "再听", "背下来"];
export const emptyState = () => ({
  version: 2,
  active: null,
  sessions: {},
  clips: [],
  words: [],
});
export const emptySession = () => ({
  position: 0,
  stage: 0,
  note: "",
  passage: 0,
  drafts: {},
  events: [],
  marks: [],
  companion: false,
  showTranscript: true,
});
const record = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const text = (value) => typeof value === "string" && value.length <= 20000;
const index = (value, max) =>
  Number.isInteger(value) && value >= 0 && value < max;
export function paragraphCount(chapter) {
  const count = chapter?.paragraphCount ?? chapter?.paragraphs?.length;
  return Number.isInteger(count) && count >= 0 ? count : 0;
}
export function validateState(value, catalog) {
  if (
    !record(value) ||
    value.version !== 2 ||
    !record(value.sessions) ||
    !Array.isArray(value.clips)
  )
    throw Error("备份格式不正确");
  const ids = catalog.map((c) => c.id);
  if (value.active !== null && !ids.includes(value.active))
    throw Error("备份中的篇目不可用");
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
      value.words.some(
        (w) =>
          typeof w !== "string" ||
          !/^[a-z]+(?:'[a-z]+)?$/.test(w) ||
          w.length > 80,
      ))
  )
    throw Error("生词记录无效");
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
  return value;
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
  s.companion ??= false;
  s.showTranscript ??= true;
  return s;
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
