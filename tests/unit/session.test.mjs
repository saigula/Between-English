import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  emptyState,
  emptySession,
  validateState,
  migrateV1,
  saveAttempt,
  toggleClip,
  sessionFor,
  paragraphCount,
  retireMissing,
} from "../../src/domain/session.js";
import {
  toggleMark,
  activeParagraph,
  markAt,
  wordKey,
  contextFor,
  wordContextKey,
  toggleWordContext,
  sourceQuoteFor,
} from "../../src/domain/learning.js";
import {
  createStorage,
  KEY,
  ARCHIVE_KEY,
  CONTENT_ARCHIVE_KEY,
} from "../../src/infrastructure/storage.js";
import { parseRoute } from "../../src/app/router.js";
const readChapters = () => JSON.parse(readFileSync("data/chapters.json"));
const readEditorial = () =>
  JSON.parse(readFileSync("data/learning-editorial.json"));
const catalog = readChapters().map((c) => ({ ...c, duration: 1100 }));
const [firstId, secondId] = catalog.map((c) => c.id);
const memory = (initial = {}) => {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, v),
  };
};

test("validated old chapter bounds archive incompatible progress and preserve notes and first attempts", () => {
  const previous = JSON.parse(
    readFileSync("data/legacy-chapter-bounds.json"),
  ).chapters;
  const current = readChapters();
  const id = "c01-01";
  const old = previous.find((chapter) => chapter.id === id);
  const updated = current.find((chapter) => chapter.id === id);
  const previousParagraph = old.paragraphCount - 1;
  assert(
    old.duration > updated.duration &&
      previousParagraph >= updated.paragraphs.length,
  );
  const oldState = emptyState();
  oldState.active = id;
  oldState.sessions[id] = {
    ...emptySession(),
    note: "A saved note",
    position: old.duration - 1,
    passage: previousParagraph,
    listenRanges: [{ start: 0, end: old.duration - 1 }],
    drafts: {
      [previousParagraph]: { first: "First attempt", current: "Later attempt" },
    },
    events: [{ type: "reveal", stage: 3, at: 2 }],
  };
  oldState.clips.push({ chapter: id, paragraph: previousParagraph });
  const raw = JSON.stringify(oldState);
  const disk = memory({ [KEY]: raw, [ARCHIVE_KEY]: "older original" });
  const storage = createStorage(current, disk, previous);
  assert.equal(storage.blocked, false);
  assert.equal(storage.recoveryPending, true);
  assert.equal(disk.getItem(KEY), raw);
  assert.equal(storage.state.sessions[id].note, "A saved note");
  assert.equal(storage.state.sessions[id].position, 0);
  assert.deepEqual(storage.state.sessions[id].listenRanges, []);
  assert.deepEqual(storage.state.retired.sessions[id], oldState.sessions[id]);
  assert.deepEqual(storage.state.retired.clips, oldState.clips);
  assert.equal(storage.save(storage.state), true);
  assert.equal(disk.getItem(CONTENT_ARCHIVE_KEY), raw);
  assert.equal(disk.getItem(ARCHIVE_KEY), "older original");
  assert.equal(createStorage(current, disk, previous).recoveryPending, false);

  const otherOriginal = memory({
    [KEY]: raw,
    [CONTENT_ARCHIVE_KEY]: "another original",
  });
  const conflict = createStorage(current, otherOriginal, previous);
  assert.equal(conflict.save(conflict.state), false);
  assert.equal(otherOriginal.getItem(KEY), raw);
  assert.equal(otherOriginal.getItem(CONTENT_ARCHIVE_KEY), "another original");

  oldState.sessions[id].drafts[previousParagraph].first = 5;
  const malformed = JSON.stringify(oldState);
  const corrupt = memory({ [KEY]: malformed });
  const unavailable = createStorage(current, corrupt, previous);
  assert.equal(unavailable.blocked, true);
  assert.equal(unavailable.save(emptyState()), false);
  assert.equal(corrupt.getItem(KEY), malformed);
  assert.equal(corrupt.getItem(CONTENT_ARCHIVE_KEY), null);
});
test("state validation, bounds and independent empty instances", () => {
  const s = emptyState();
  s.sessions[firstId] = emptySession();
  assert.equal(validateState(s, catalog), s);
  assert.deepEqual(emptyState().sessions, {});
  for (const invalid of [
    null,
    [],
    {},
    { ...s, active: "missing" },
    { ...s, clips: [{ chapter: firstId, paragraph: -1 }] },
    { ...s, clips: [null] },
    { ...s, sessions: { firstId: { ...emptySession(), stage: 4 } } },
    {
      ...s,
      sessions: { firstId: { ...emptySession(), position: Infinity } },
    },
  ])
    assert.throws(() => validateState(invalid, catalog));
});
test("metadata-only catalogs preserve every paragraph-bound record boundary", () => {
  const metadata = catalog.map(({ paragraphs, ...chapter }) => ({
    ...chapter,
    paragraphCount: paragraphs.length,
  }));
  assert.equal(paragraphCount(catalog[0]), paragraphCount(metadata[0]));
  assert.equal(paragraphCount({ paragraphCount: "3" }), 0);
  const state = emptyState();
  const id = metadata[0].id;
  const last = paragraphCount(metadata[0]) - 1;
  const s = sessionFor(state, id);
  s.passage = last;
  s.marks.push({ start: 1, end: 2, paragraph: last });
  s.drafts[last] = { first: "original", current: "revised" };
  state.clips.push({ chapter: id, paragraph: last });
  const disk = memory();
  assert.equal(createStorage(metadata, disk).save(state), true);
  assert.deepEqual(createStorage(metadata, disk).state, state);
  const beyond = last + 1;
  for (const mutate of [
    (v) => (v.sessions[id].passage = beyond),
    (v) => (v.sessions[id].marks[0].paragraph = beyond),
    (v) => (v.sessions[id].drafts[beyond] = { first: null, current: "" }),
    (v) => (v.clips[0].paragraph = beyond),
  ]) {
    const invalid = structuredClone(state);
    mutate(invalid);
    assert.throws(() => validateState(invalid, metadata));
  }
});
test("migration preserves V1 note and position without touching old key", () => {
  const old = JSON.stringify({
    version: 1,
    note: "original",
    stage: 2,
    position: 42,
  });
  const storage = memory({ between_listening_v1: old });
  const repo = createStorage(catalog, storage);
  assert.equal(repo.state.sessions[firstId].note, "original");
  repo.save(repo.state);
  assert.equal(storage.getItem("between_listening_v1"), old);
  assert.equal(migrateV1(old, catalog).sessions[firstId].position, 42);
  assert.throws(() => migrateV1('{"version":1}', catalog));
});
test("malformed, unavailable and conflicting storage never overwritten", () => {
  const disk = memory({ [KEY]: "broken" });
  const repo = createStorage(catalog, disk);
  assert.equal(repo.save(emptyState()), false);
  assert.equal(disk.getItem(KEY), "broken");
  assert.equal(repo.raw, "broken");
  const unavailable = createStorage(catalog, {
    getItem() {
      throw Error();
    },
  });
  assert.equal(unavailable.blocked, true);
  const shared = memory();
  const a = createStorage(catalog, shared),
    b = createStorage(catalog, shared);
  a.state.active = firstId;
  assert(a.save(a.state));
  assert.equal(b.save(emptyState()), false);
  assert.equal(JSON.parse(shared.getItem(KEY)).active, firstId);
  const quota = memory();
  quota.setItem = () => {
    throw Error("Quota");
  };
  assert.equal(createStorage(catalog, quota).save(emptyState()), false);
});
test("first attempt is immutable and clips toggle without duplicates", () => {
  const s = emptySession();
  s.stage = 3;
  s.drafts[0] = { first: null, current: "first" };
  assert.throws(() => saveAttempt(s), /时间无效/);
  assert.equal(s.drafts[0].first, null);
  assert(saveAttempt(s, 1));
  s.drafts[0].current = "revised";
  saveAttempt(s, 2);
  assert.equal(s.drafts[0].first, "first");
  assert.equal(s.events.length, 2);
  assert.deepEqual(
    s.events.map((e) => e.at),
    [1, 2],
  );
  const state = emptyState();
  toggleClip(state, firstId, 0);
  assert.equal(state.clips.length, 1);
  toggleClip(state, firstId, 0);
  assert.equal(state.clips.length, 0);
});
test("restore validates before write; route handles malformed IDs and deep links", () => {
  const disk = memory();
  const repo = createStorage(catalog, disk);
  assert.throws(() => repo.replace({}));
  assert.equal(disk.getItem(KEY), null);
  repo.replace(emptyState());
  assert.equal(repo.blocked, false);
  assert.equal(parseRoute(`#/room/${secondId}?passage=3`, catalog).passage, 3);
  assert.equal(
    parseRoute(`#/room/${secondId}?passage=-1`, catalog).passage,
    null,
  );
  assert.equal(parseRoute("#/room/nope", catalog).name, "missing");
  assert.equal(parseRoute("", catalog).name, "welcome");
});

test("restore preserves concurrent records and unavailable storage", () => {
  const disk = memory();
  const repo = createStorage(catalog, disk);
  const another = emptyState();
  another.active = secondId;
  const newer = JSON.stringify(another);
  disk.setItem(KEY, newer);
  assert.throws(() => repo.replace(emptyState()), /另一页面/);
  assert.equal(repo.blocked, true);
  assert.equal(disk.getItem(KEY), newer);
  assert.equal(repo.save(emptyState()), false);

  const broken = memory({ [KEY]: "broken" });
  const recovering = createStorage(catalog, broken);
  recovering.replace(emptyState());
  assert.equal(recovering.blocked, false);
  assert.equal(broken.getItem(KEY), JSON.stringify(emptyState()));

  let writes = 0;
  const unavailable = createStorage(catalog, {
    getItem() {
      throw Error("Unavailable");
    },
    setItem() {
      writes++;
    },
  });
  assert.throws(() => unavailable.replace(emptyState()), /Unavailable/);
  assert.equal(writes, 0);
  assert.equal(unavailable.blocked, true);

  const quota = memory({ [KEY]: JSON.stringify(emptyState()) });
  const full = createStorage(catalog, quota);
  quota.setItem = () => {
    throw Error("Quota");
  };
  assert.throws(() => full.replace(another), /Quota/);
  assert.equal(quota.getItem(KEY), JSON.stringify(emptyState()));
  assert.equal(full.blocked, true);
});

test("catalog filters keep real duration boundaries and resume actual sessions only", async () => {
  const { filterChapters, startedChapters } = await import(
    "../../src/domain/library.js"
  );
  const sample = [
    {
      id: "a",
      collection: "alice",
      title: "Rabbit",
      titleZh: "兔子",
      duration: 180,
    },
    {
      id: "b",
      collection: "wilde",
      title: "Giant",
      titleZh: "巨人",
      duration: 300,
    },
    {
      id: "c",
      collection: "wilde",
      title: "Prince",
      titleZh: "王子",
      duration: 301,
    },
  ];
  assert.deepEqual(
    filterChapters(sample, { length: "short" }).map((c) => c.id),
    ["a"],
  );
  assert.deepEqual(
    filterChapters(sample, { length: "medium" }).map((c) => c.id),
    ["b"],
  );
  assert.deepEqual(
    filterChapters(sample, { length: "long", q: "王子" }).map((c) => c.id),
    ["c"],
  );
  assert.equal(
    filterChapters(sample, { collection: "alice", q: "Giant" }).length,
    0,
  );
  assert.deepEqual(startedChapters(sample, emptyState()), []);
  const state = emptyState();
  state.sessions = { a: emptySession(), c: emptySession() };
  state.active = "c";
  assert.deepEqual(
    startedChapters(sample, state).map((c) => c.id),
    ["c", "a"],
  );
  assert.equal(
    parseRoute(
      "#/catalog?length=invalid&q=%E5%B7%A8%E4%BA%BA&started=yes",
      catalog,
    ).length,
    "all",
  );
  assert.equal(
    parseRoute("#/notebook?view=attempts", catalog).view,
    "attempts",
  );
});

test("editorial discovery filters combine without mutating the catalog", async () => {
  const { filterChapters } = await import("../../src/domain/library.js");
  const data = [
    { id: "a", duration: 301, topic: "fantasy", difficulty: "challenging" },
    { id: "b", duration: 150, topic: "fable", difficulty: "lighter" },
  ];
  assert.deepEqual(
    filterChapters(data, { sort: "shortest" }).map((c) => c.id),
    ["b", "a"],
  );
  assert.equal(data[0].id, "a");
  assert.equal(
    filterChapters(data, {
      topic: "fable",
      difficulty: "lighter",
      length: "short",
    }).length,
    1,
  );
  assert.equal(
    filterChapters(data, { topic: "fantasy", difficulty: "lighter" }).length,
    0,
  );
  assert.equal(
    parseRoute("#/library?topic=fake&difficulty=fake", catalog).topic,
    "all",
  );
});

test("extended records preserve legacy v2 and reject malformed marks and words", () => {
  const state = emptyState();
  delete state.words;
  state.sessions[firstId] = emptySession();
  delete state.sessions[firstId].marks;
  delete state.sessions[firstId].companion;
  delete state.sessions[firstId].showTranscript;
  assert.doesNotThrow(() => validateState(state, catalog));
  const s = sessionFor(state, firstId);
  assert.equal(s.companion, false);
  assert.equal(s.showTranscript, true);
  const c = { ...catalog[0], timing: { paragraphs: [{ start: 10, end: 20 }] } };
  assert.equal(activeParagraph(c, 10), 0);
  assert.equal(activeParagraph(c, 20), -1);
  assert.equal(toggleMark(s, c, 12), true);
  assert.equal(markAt(s, 19), 0);
  assert.equal(toggleMark(s, c, 12), false);
  assert.equal(toggleMark(s, c, 25), true);
  assert.equal(s.marks[0].paragraph, null);
  assert.doesNotThrow(() => validateState(state, catalog));
  for (const marks of [
    [{ start: 2, end: 1, paragraph: null }],
    [{ start: 0, end: 1200, paragraph: null }],
    ["bad"],
    [
      { start: 10, end: 20, paragraph: 0 },
      { start: 10, end: 20, paragraph: 1 },
    ],
    [{ start: 10, end: 20, paragraph: c.paragraphs.length }],
  ])
    assert.throws(() =>
      validateState(
        { ...state, sessions: { firstId: { ...s, marks } } },
        catalog,
      ),
    );
  for (const words of [["tired", "tired"], ["<script>"], {}])
    assert.throws(() => validateState({ ...state, words }, catalog));
  for (const field of ["companion", "showTranscript"])
    assert.throws(() =>
      validateState(
        { ...state, sessions: { firstId: { ...s, [field]: "true" } } },
        catalog,
      ),
    );
  assert.throws(() =>
    validateState(
      {
        ...state,
        sessions: {
          firstId: {
            ...s,
            drafts: { "00": { first: "first", current: "current" } },
          },
        },
      },
      catalog,
    ),
  );
});

test("end-of-audio marks stay cancellable and invalid ranges do not mutate records", () => {
  const s = emptySession();
  const chapter = { ...catalog[0], duration: 30 };
  for (let attempt = 0; attempt < 3; attempt++) {
    assert.equal(toggleMark(s, chapter, 30), true);
    assert.equal(markAt(s, 30, chapter.duration), 0);
    assert.equal(toggleMark(s, chapter, 30), false);
    assert.deepEqual(s.marks, []);
  }
  for (const position of [NaN, Infinity, -1, 33])
    assert.equal(toggleMark(s, chapter, position), undefined);
  assert.equal(toggleMark(s, { ...chapter, duration: 0 }, 0), undefined);
  assert.equal(
    toggleMark(
      s,
      { ...chapter, timing: { paragraphs: [{ start: 2, end: 50 }] } },
      3,
    ),
    undefined,
  );
  assert.deepEqual(s.marks, []);
  const aligned = {
    ...chapter,
    timing: { paragraphs: [{ start: 10, end: 20 }] },
  };
  assert.equal(toggleMark(s, aligned, 15), true);
  assert.equal(markAt(s, 20, aligned.duration), -1);
  assert.equal(toggleMark(s, aligned, 20.5), true);
  assert.equal(s.marks.length, 2);
  assert.equal(toggleMark(s, aligned, 16), false);
  assert.equal(markAt(s, 16, aligned.duration), -1);
  assert.deepEqual(s.marks, []);
});

test("every chapter retains new records, first recall and actual help events across storage", () => {
  const chapters = JSON.parse(readFileSync("data/chapters.json"));
  const disk = memory();
  const repo = createStorage(chapters, disk);
  const state = repo.state;
  state.words.push("rabbit", "alice");
  for (const c of chapters) {
    const s = sessionFor(state, c.id);
    s.companion = true;
    s.showTranscript = false;
    toggleMark(s, c, c.duration);
    for (let stage = 0; stage < 4; stage++)
      s.events.push({ type: "stage", stage, at: 1 });
    for (const type of ["companion", "word-open", "play-range", "reveal"])
      s.events.push({ type, stage: 3, at: 2 });
    s.stage = 3;
    s.drafts[0] = { current: "first", first: null };
    assert.equal(saveAttempt(s, 3), true);
    s.drafts[0].current = "later";
    assert.equal(saveAttempt(s, 4), true);
  }
  assert.equal(repo.save(state), true);
  const loaded = createStorage(chapters, disk);
  assert.equal(loaded.blocked, false);
  assert.deepEqual(loaded.state, state);
  for (const c of chapters)
    assert.equal(loaded.state.sessions[c.id].drafts[0].first, "first");
  assert.equal(wordKey("Nina’s", { nina: {} }), "nina");
  assert.equal(wordKey("Rabbit", { rabbit: {} }), "rabbit");
});

test("context vocabulary preserves source and selected senses without changing legacy words", () => {
  const chapters = readChapters();
  const editorial = readEditorial();
  const state = emptyState();
  state.words.push("bank");
  state.reviewPrompts = false;
  for (const c of chapters.filter((c) => editorial[c.id].contexts.length)) {
    const annotation = editorial[c.id].contexts[0];
    const entry = {
      chapter: c.id,
      paragraph: annotation.paragraph,
      sourceQuote: annotation.quote,
      sourceSentence: c.paragraphs[annotation.paragraph],
      word: annotation.word,
      meaning: annotation.meaning,
      partOfSpeech: annotation.partOfSpeech,
      senseId: annotation.id,
      addedAt: 1,
    };
    assert.equal(toggleWordContext(state, entry), true);
    assert.equal(toggleWordContext(state, entry), false);
    assert.equal(toggleWordContext(state, entry), true);
  }
  const disk = memory();
  const repo = createStorage(chapters, disk);
  assert(repo.save(state));
  assert.deepEqual(createStorage(chapters, disk).state, state);
  assert.deepEqual(state.words, ["bank"]);
  const entry = state.wordContexts[0];
  for (const change of [
    { chapter: "missing" },
    { paragraph: -1 },
    { sourceQuote: "Invented text" },
    { sourceSentence: "Invented text" },
    { meaning: 3 },
    { senseId: "<script>" },
    { addedAt: NaN },
  ])
    assert.throws(() =>
      validateState(
        { ...state, wordContexts: [{ ...entry, ...change }] },
        chapters,
      ),
    );
  assert.throws(() =>
    validateState({ ...state, wordContexts: [entry, entry] }, chapters),
  );
  assert.throws(() =>
    validateState({ ...state, reviewPrompts: "false" }, chapters),
  );
  const legacy = { ...state };
  delete legacy.wordContexts;
  delete legacy.reviewPrompts;
  assert.doesNotThrow(() => validateState(legacy, chapters));
});

test("same word in different contexts never inherits another occurrence's meaning", () => {
  const chapter = {
    paragraphs: ["Watch the river from the bank; the bank lent me money."],
    learning: {
      contexts: [
        { word: "bank", paragraph: 0, quote: "from the bank", meaning: "河岸" },
        {
          word: "bank",
          paragraph: 0,
          quote: "bank lent me money",
          meaning: "银行",
        },
      ],
    },
  };
  assert.equal(contextFor(chapter, 0, "bank"), null);
  assert.equal(contextFor(chapter, 0, "bank", 25).meaning, "河岸");
  assert.equal(contextFor(chapter, 0, "bank", 35).meaning, "银行");
  assert.equal(contextFor(chapter, 0, "watch", 0), null);
  const state = emptyState();
  const first = {
    chapter: firstId,
    paragraph: 0,
    word: "bank",
    sourceQuote: "from the bank",
  };
  const second = { ...first, sourceQuote: "bank lent me money" };
  toggleWordContext(state, first);
  toggleWordContext(state, second);
  assert.equal(state.wordContexts.length, 2);
  assert.notEqual(wordContextKey(first), wordContextKey(second));
});

test("real repeated words retain independent occurrence positions and immutable first recall", () => {
  const chapters = readChapters();
  const chapter = chapters.find((c) => c.id === "c04-19");
  const paragraph = chapter.paragraphs[3];
  const offsets = [...paragraph.matchAll(/\blight\b/g)].map((m) => m.index);
  assert.equal(offsets.length, 2);
  const records = offsets.map((offset, i) => ({
    chapter: chapter.id,
    paragraph: 3,
    word: "light",
    offset,
    sourceQuote: sourceQuoteFor(paragraph, offset),
    sourceSentence: paragraph,
    meaning: i === 0 ? "光" : "柔光",
    partOfSpeech: "名词",
    senseId: null,
    addedAt: 1,
  }));
  for (const entry of records) {
    assert(paragraph.includes(entry.sourceQuote));
    assert(entry.sourceQuote.includes("light"));
  }
  assert.notEqual(records[0].sourceQuote, records[1].sourceQuote);
  assert.notEqual(
    wordContextKey({ ...records[0], sourceQuote: paragraph }),
    wordContextKey({ ...records[1], sourceQuote: paragraph }),
  );
  const state = emptyState();
  const s = sessionFor(state, chapter.id);
  s.passage = 3;
  s.drafts[3] = { first: null, current: "My first recall" };
  saveAttempt(s, 1);
  for (const entry of records) toggleWordContext(state, entry);
  const disk = memory();
  assert(createStorage(chapters, disk).save(state));
  const restored = createStorage(chapters, disk).state;
  assert.deepEqual(restored.wordContexts, records);
  assert.equal(
    restored.sessions[chapter.id].drafts[3].first,
    "My first recall",
  );
  const metadata = chapters.map(({ paragraphs, ...c }) => ({
    ...c,
    paragraphCount: paragraphs.length,
  }));
  for (const offset of [null, true, "53", -1, 20001, offsets[0] + 0.5]) {
    const invalid = { ...state, wordContexts: [{ ...records[0], offset }] };
    assert.throws(() => validateState(invalid, chapters));
    assert.throws(() => validateState(invalid, metadata));
  }
  for (const change of [
    { offset: 0 },
    { offset: offsets[0] + 1 },
    { offset: paragraph.length },
    { sourceQuote: records[1].sourceQuote },
  ]) {
    const invalid = { ...state, wordContexts: [{ ...records[0], ...change }] };
    assert.doesNotThrow(() => validateState(invalid, metadata));
    assert.throws(() => validateState(invalid, chapters));
  }
  const { offset, ...legacy } = records[0];
  assert.doesNotThrow(() =>
    validateState({ ...state, wordContexts: [legacy] }, chapters),
  );
  const segmenter = Intl.Segmenter;
  try {
    Intl.Segmenter = undefined;
    const fallback = sourceQuoteFor(paragraph, offsets[1]);
    assert(paragraph.includes(fallback) && fallback.includes("light"));
  } finally {
    Intl.Segmenter = segmenter;
  }
  assert.equal(sourceQuoteFor(paragraph, -1), "");
  const contracted = "’Tis getting late.";
  const spoken = { id: "contraction-fixture", paragraphs: [contracted] };
  assert.doesNotThrow(() =>
    validateState(
      {
        ...emptyState(),
        wordContexts: [
          {
            ...records[0],
            chapter: spoken.id,
            paragraph: 0,
            word: "tis",
            offset: contracted.indexOf("Tis"),
            sourceQuote: contracted,
            sourceSentence: contracted,
          },
        ],
      },
      [spoken],
    ),
  );
});

test("every chapter has source-bound teaching tasks and explicit audio review status", () => {
  const chapters = JSON.parse(readFileSync("data/chapters.json"));
  const editorial = JSON.parse(readFileSync("data/learning-editorial.json"));
  const timings = JSON.parse(readFileSync("data/timings.json"));
  for (const c of chapters) {
    const entry = editorial[c.id];
    const timing = timings[c.id];
    assert(entry.passages.length);
    assert.equal(entry.textSha256, timing.textSha256);
    assert.equal(entry.audioSha256, timing.audioSha256);
    assert.equal(timing.paragraphReviews.length, c.paragraphs.length);
    assert.equal(timing.groupReviews.length, entry.groups.length);
    for (const context of entry.contexts) {
      assert(context.inlineMeaning.trim());
      assert(context.inlineMeaning.length <= 12);
    }
    for (const p of entry.passages) {
      assert(timing.paragraphs[p.paragraph]);
      assert(p.objective && p.rationale && p.structure && p.listening);
      assert(
        p.question.prompt && p.question.answer && p.question.evidence.length,
      );
      for (const quote of p.question.evidence)
        assert(c.paragraphs[p.paragraph].includes(quote));
      for (const phrase of p.phrases)
        assert(c.paragraphs[p.paragraph].includes(phrase.quote));
      assert(
        ["retell", "transfer", "shadow", "memorize"].includes(p.output.kind),
      );
      assert(p.output.purpose && p.output.prompt);
      const review = timing.paragraphReviews[p.paragraph];
      assert(["pending", "reviewed"].includes(review.status));
      if (review.status === "pending") {
        assert.equal(review.reviewer, null);
        assert.equal(review.reviewedAt, null);
        assert.equal(review.firstWordComplete, null);
        assert.equal(review.lastWordComplete, null);
      } else {
        assert(review.reviewer.trim());
        assert(Number.isFinite(Date.parse(review.reviewedAt)));
        assert.equal(review.firstWordComplete, true);
        assert.equal(review.lastWordComplete, true);
      }
    }
  }
  const chapter = chapters.find((c) => c.id === "c04-19");
  const annotated = { ...chapter, learning: editorial[chapter.id] };
  const sets = contextFor(annotated, 0, "sets");
  assert.match(sets.meaning, /太阳/);
  assert.equal(sets.partOfSpeech, "动词");
  assert.equal(sets.inlineMeaning, "落下");
  assert.equal(contextFor(annotated, 0, "unusual").inlineMeaning, "不寻常");
  assert.equal(contextFor(annotated, 0, "angle").inlineMeaning, "角度");
  assert.equal(contextFor(annotated, 0, "sliding").inlineMeaning, "滑行");
});

test("records of withdrawn chapters move to an archive without losing a byte", () => {
  const live = catalog;
  const retiredId = "withdrawn-fixture";
  const priorCatalog = [
    ...live,
    { id: retiredId, duration: 120, paragraphCount: 1 },
  ];
  const old = emptyState();
  old.active = retiredId;
  old.sessions[retiredId] = { ...emptySession(), note: "旁注", position: 42 };
  old.sessions[live[0].id] = { ...emptySession(), position: 7 };
  old.clips.push({ chapter: retiredId, paragraph: 0 });
  old.clips.push({ chapter: live[0].id, paragraph: 0 });
  old.words = ["rabbit"];
  validateState(old, priorCatalog);
  assert.throws(() => validateState(old, live));
  const raw = JSON.stringify(old);
  const disk = memory({ [KEY]: raw });
  const repo = createStorage(live, disk);
  assert.equal(repo.blocked, false);
  assert.match(repo.notice, /归档/);
  assert.equal(repo.raw, raw);
  assert.equal(repo.state.active, null);
  assert.deepEqual(Object.keys(repo.state.sessions), [live[0].id]);
  assert.deepEqual(
    repo.state.retired.sessions[retiredId],
    old.sessions[retiredId],
  );
  assert.deepEqual(repo.state.retired.clips, [old.clips[0]]);
  assert.equal(repo.state.retired.active, retiredId);
  assert.deepEqual(repo.state.words, ["rabbit"]);
  assert.equal(disk.getItem(KEY), raw, "nothing is written before a save");
  assert(repo.save(repo.state));
  assert.equal(disk.getItem(ARCHIVE_KEY), raw);
  assert.deepEqual(createStorage(live, disk).state, repo.state);
  // A second save never rewrites the pre-archive copy.
  disk.setItem(ARCHIVE_KEY, "kept");
  const again = createStorage(live, disk);
  assert(again.save(again.state));
  assert.equal(disk.getItem(ARCHIVE_KEY), "kept");
  // Damage outside withdrawn chapters still blocks saving.
  const broken = structuredClone(old);
  broken.sessions[live[0].id].stage = 9;
  const blocked = createStorage(
    live,
    memory({ [KEY]: JSON.stringify(broken) }),
  );
  assert.equal(blocked.blocked, true);
  assert.equal(retireMissing(broken, live), null);
  assert.equal(retireMissing(emptyState(), live), null);
  assert.throws(() => validateState({ ...emptyState(), retired: [] }, live));
});

test("practice store expires stale sleep timers and persists playback/reading preferences", async () => {
  const { createPracticeStore, PRACTICE_KEY } = await import(
    "../../src/infrastructure/practice-store.js"
  );
  let clock = 1_000_000;
  const disk = memory();
  const first = createPracticeStore(disk, () => clock);
  assert.equal(first.sleepMinutes, 0);
  assert.equal(first.subMode, "en");
  assert.equal(first.rate, 1);
  assert.equal(first.wholeLoop, true);

  assert(first.setSleepMinutes(15));
  assert(first.setSubMode("blind"));
  assert(first.setRate(1.2));
  assert(first.setWholeLoop(false));
  assert(first.setLanguage("originalLanguage", "bilingual"));
  assert(first.setLanguage("reciteLanguage", "bilingual"));

  // Reload 5 minutes later: 10 minutes remain on sleep timer and prefs survive.
  clock += 5 * 60_000;
  const resumed = createPracticeStore(disk, () => clock);
  assert.equal(resumed.sleepMinutes, 15);
  assert.equal(resumed.sleepRemainingMs, 10 * 60_000);
  assert.equal(resumed.subMode, "blind");
  assert.equal(resumed.rate, 1.2);
  assert.equal(resumed.wholeLoop, false);
  assert.equal(resumed.originalLanguage, "bilingual");
  assert.equal(resumed.reciteLanguage, "bilingual");

  // Reload the next morning: expired sleep timer must not re-arm.
  clock += 8 * 60 * 60_000;
  const nextMorning = createPracticeStore(disk, () => clock);
  assert.equal(nextMorning.sleepMinutes, 0);
  assert.equal(nextMorning.sleepRemainingMs, 0);
  assert.equal(nextMorning.subMode, "blind");

  // Legacy payloads without sleepUntil must never silently arm on cold boot.
  const legacyDisk = memory({
    [PRACTICE_KEY]: JSON.stringify({ sentences: [], sleepMinutes: 30 }),
  });
  const legacy = createPracticeStore(legacyDisk, () => clock);
  assert.equal(legacy.sleepMinutes, 0);
  assert.equal(legacy.sleepRemainingMs, 0);
});
