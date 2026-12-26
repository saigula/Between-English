import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseRoute } from "../../src/app/router.js";
import { listenView } from "../../src/features/listen/views.js";
import {
  emptyState,
  emptySession,
  validateState,
  setPref,
} from "../../src/domain/session.js";

const collections = JSON.parse(readFileSync("data/collections.json"));
const timings = JSON.parse(readFileSync("data/timings.json"));
const catalog = JSON.parse(readFileSync("data/chapters.json")).map((c) => ({
  ...c,
  paragraphCount: c.paragraphs.length,
  book: collections.find((b) => b.id === c.collection),
  timing: timings[c.id],
}));

test("router maps listen, study, library, notebook, about and legacy aliases", () => {
  assert.deepEqual(parseRoute("#/listen/c04-19", catalog), {
    name: "listen",
    id: "c04-19",
  });
  assert.deepEqual(parseRoute("#/commute/c05-18", catalog), {
    name: "listen",
    id: "c05-18",
  });
  assert.equal(parseRoute("#/listen/nope", catalog).name, "missing");
  assert.deepEqual(
    parseRoute("#/study/c04-19?tab=retell&paragraph=2", catalog),
    {
      name: "study",
      id: "c04-19",
      paragraph: 2,
      passage: null,
      sentence: null,
      tab: "recite",
    },
  );
  assert.equal(parseRoute("#/room/c04-19?stage=3", catalog).tab, "recite");
  assert.equal(parseRoute("#/catalog", catalog).name, "catalog");
});

test("listen view renders subtitle toggles, sentence stream, sleep timer and capture controls", () => {
  const c = catalog.find((x) => x.id === "c04-19");
  const html = listenView({
    chapter: c,
    catalog,
    session: emptySession(),
    subMode: "blind",
    sleepMinutes: 15,
  });
  assert(html.includes("is-blind"));
  assert(
    html.includes(
      'data-action="listen-submode" data-mode="blind" aria-pressed="true"',
    ),
  );
  assert(html.includes('<option value="15" selected>15 分钟</option>'));
  assert(html.includes('<option value="chapter" selected>整篇循环</option>'));
  assert(!html.includes("词级高亮为近似"));
  assert(html.includes('id="listen-capture"'));
  assert(html.includes('data-action="seek-sentence"'));
  assert(html.includes('class="blind-hint'));
});

test("preferences remain validated cleanly", () => {
  const state = emptyState();
  setPref(state, "realm", "study");
  setPref(state, "mascot", false);
  assert.equal(validateState(state, catalog), state);
  assert.throws(() =>
    validateState({ ...emptyState(), prefs: { realm: "elsewhere" } }, catalog),
  );
});
