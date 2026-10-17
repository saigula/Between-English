import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  STAGES,
  emptyState,
  emptySession,
  sessionFor,
  validateState,
  mergeListeningRange,
  hasListenedFully,
} from "../../src/domain/session.js";
import { paragraphsForMark } from "../../src/domain/learning.js";
import { createStorage, KEY } from "../../src/infrastructure/storage.js";

const catalog = JSON.parse(readFileSync("data/chapters.json"));

test("listening coverage unions actual intervals without filling skipped gaps", () => {
  const session = emptySession();
  session.position = 100;
  session.stage = 3;
  session.events.push({ type: "stage", stage: 3, at: 1 });
  assert.equal(hasListenedFully(session, 100), false);
  assert.equal(STAGES[3], "背诵");
  for (const [start, end] of [
    [0, 20],
    [40, 50],
    [10, 30],
  ])
    assert.equal(mergeListeningRange(session, start, end, 100), true);
  assert.deepEqual(session.listenRanges, [
    { start: 0, end: 30 },
    { start: 40, end: 50 },
  ]);
  assert.equal(hasListenedFully(session, 100), false);
  mergeListeningRange(session, 30, 100, 100);
  assert.deepEqual(session.listenRanges, [{ start: 0, end: 100 }]);
  assert.equal(hasListenedFully(session, 100), true);
  const before = structuredClone(session);
  for (const [start, end, duration] of [
    [-1, 10, 100],
    [0, NaN, 100],
    [0, Infinity, 100],
    [20, 10, 100],
    [0, 101, 100],
    [0, 10, 0],
    [0, 10, Infinity],
  ])
    assert.equal(mergeListeningRange(session, start, end, duration), false);
  assert.deepEqual(session, before);
});

test("full listening permits only small first and last sampling errors", () => {
  for (const [start, end, complete] of [
    [0.25, 99.75, true],
    [0.251, 100, false],
    [0, 99.749, false],
  ])
    assert.equal(
      hasListenedFully({ listenRanges: [{ start, end }] }, 100),
      complete,
    );
  assert.equal(
    hasListenedFully(
      {
        listenRanges: [
          { start: 0, end: 50 },
          { start: 50.0001, end: 100 },
        ],
      },
      100,
    ),
    false,
  );
  for (const session of [
    {},
    { listenRanges: [] },
    { listenRanges: [{ start: 0, end: Infinity }] },
  ])
    assert.equal(hasListenedFully(session, 100), false);
  assert.equal(
    hasListenedFully({ listenRanges: [{ start: 0, end: 1 }] }, NaN),
    false,
  );
});

test("optional listening records retain legacy v2 and validate strict bounds and limits", () => {
  const state = emptyState();
  const id = catalog[0].id;
  state.sessions[id] = emptySession();
  delete state.sessions[id].listenRanges;
  state.sessions[id].position = catalog[0].duration;
  assert.equal(validateState(state, catalog), state);
  assert.equal(
    hasListenedFully(state.sessions[id], catalog[0].duration),
    false,
  );
  assert.deepEqual(sessionFor(state, id).listenRanges, []);
  for (const listenRanges of [
    null,
    {},
    [null],
    [{ start: -1, end: 1 }],
    [{ start: 1, end: 1 }],
    [{ start: 0, end: Infinity }],
    [{ start: NaN, end: 1 }],
    [{ start: 0, end: catalog[0].duration + 0.001 }],
    [
      { start: 20, end: 30 },
      { start: 0, end: 10 },
    ],
    [
      { start: 0, end: 20 },
      { start: 10, end: 30 },
    ],
  ])
    assert.throws(
      () =>
        validateState(
          {
            ...state,
            sessions: {
              [id]: { ...emptySession(), listenRanges },
            },
          },
          catalog,
        ),
      /收听区间/,
    );
  const long = [{ ...catalog[0], duration: 20000 }];
  const ranges = Array.from({ length: 5000 }, (_, i) => ({
    start: 2 * i,
    end: 2 * i + 1,
  }));
  state.sessions[id].listenRanges = ranges;
  assert.doesNotThrow(() => validateState(state, long));
  state.sessions[id].listenRanges = [...ranges, { start: 10000, end: 10001 }];
  assert.throws(() => validateState(state, long), /收听区间/);
  const before = structuredClone(state.sessions[id].listenRanges);
  assert.equal(
    mergeListeningRange(state.sessions[id], 10002, 10003, 20000),
    false,
  );
  assert.deepEqual(state.sessions[id].listenRanges, before);
});

test("every chapter persists listening intervals without changing first attempts or old keys", () => {
  const old = JSON.stringify({
    version: 1,
    position: 12,
    stage: 0,
    note: "old note",
  });
  const map = new Map([["between_listening_v1", old]]);
  const disk = {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => map.set(key, value),
  };
  const repo = createStorage(catalog, disk);
  for (const c of catalog) {
    const session = sessionFor(repo.state, c.id);
    session.drafts[0] = { first: "first words", current: "later words" };
    mergeListeningRange(session, 0, c.duration / 2, c.duration);
    mergeListeningRange(session, c.duration / 2, c.duration, c.duration);
    assert.equal(hasListenedFully(session, c.duration), true);
  }
  assert.equal(repo.save(repo.state), true);
  const reloaded = createStorage(catalog, disk);
  assert.deepEqual(reloaded.state, repo.state);
  for (const c of catalog)
    assert.equal(reloaded.state.sessions[c.id].drafts[0].first, "first words");
  assert.equal(map.get("between_listening_v1"), old);
  const corrupt = structuredClone(repo.state);
  corrupt.sessions[catalog[0].id].listenRanges[0].end = Infinity;
  const raw = JSON.stringify(corrupt); // Infinity becomes null and must still fail closed.
  map.set(KEY, raw);
  assert.equal(createStorage(catalog, disk).save(emptyState()), false);
  assert.equal(map.get(KEY), raw);
});

test("marks resolve only existing source paragraphs by identity or actual overlap", () => {
  const chapter = {
    paragraphs: ["one", "two", "", "four"],
    timing: {
      paragraphs: [
        { start: 0, end: 10 },
        { start: 10, end: 20 },
        { start: 20, end: 30 },
        null,
      ],
    },
  };
  assert.deepEqual(
    paragraphsForMark(chapter, { start: 2, end: 8, paragraph: 0 }),
    [0],
  );
  assert.deepEqual(
    paragraphsForMark(chapter, { start: 8, end: 12, paragraph: null }),
    [0, 1],
  );
  assert.deepEqual(
    paragraphsForMark(chapter, { start: 10, end: 20, paragraph: 0 }),
    [1],
  );
  assert.deepEqual(
    paragraphsForMark(chapter, { start: 20, end: 30, paragraph: null }),
    [],
  );
  assert.deepEqual(
    paragraphsForMark(chapter, { start: 30, end: 40, paragraph: 3 }),
    [3],
  );
  assert.deepEqual(
    paragraphsForMark(chapter, { start: 30, end: 40, paragraph: 99 }),
    [],
  );
  assert.deepEqual(
    paragraphsForMark(chapter, { start: NaN, end: 40, paragraph: 0 }),
    [],
  );
  assert.deepEqual(
    paragraphsForMark(
      { paragraphs: ["real paragraph"] },
      { start: 0, end: 10, paragraph: null },
    ),
    [],
  );
});
