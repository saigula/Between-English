import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { COMMUTE_PICKS } from "../../src/domain/commute.js";
import { SHELVES, filterChapters } from "../../src/domain/library.js";
import { parseRoute } from "../../src/app/router.js";
import { library } from "../../src/features/library/views.js";
import { welcome } from "../../src/features/welcome/views.js";
import { commuteHub, commutePlayer } from "../../src/features/commute/views.js";
import {
  emptyState,
  emptySession,
  validateState,
  setPref,
} from "../../src/domain/session.js";
import { mascot } from "../../src/shared/mascot.js";
import { esc } from "../../src/shared/ui.js";

const collections = JSON.parse(readFileSync("data/collections.json"));
const catalog = JSON.parse(readFileSync("data/chapters.json")).map((c) => ({
  ...c,
  paragraphCount: c.paragraphs.length,
  preview: c.paragraphs[0],
  book: collections.find((b) => b.id === c.collection),
}));

test("shelves feature three real picks matching their filters and commute picks are the shortest", () => {
  assert.equal(SHELVES.length, 4);
  for (const shelf of SHELVES) {
    const all = filterChapters(catalog, shelf.filters).map((c) => c.id);
    assert.equal(shelf.picks.length, 3);
    for (const id of shelf.picks) assert(all.includes(id), `${shelf.id}/${id}`);
  }
  const shortest = [...catalog]
    .sort((a, b) => a.duration - b.duration)
    .slice(0, 3)
    .map((c) => c.id);
  assert.deepEqual([...COMMUTE_PICKS].sort(), shortest.sort());
  const html = library({ catalog, state: emptyState(), english: esc });
  assert.equal((html.match(/data-shelf="/g) || []).length, 4);
  assert.equal((html.match(/class="shelf-card"/g) || []).length, 12);
  assert.equal((html.match(/data-journey-go="/g) || []).length, 0);
  assert.equal((html.match(/class="fan-rib"/g) || []).length, 5);
});

test("home offers both realms, three drawers and remembers only an explicit realm", () => {
  const fresh = welcome({ catalog, state: emptyState() });
  assert.equal((fresh.match(/class="drawer"/g) || []).length, 3);
  assert.equal((fresh.match(/class="button primary"/g) || []).length, 1);
  assert(fresh.includes('href="#/commute"'));
  assert(!fresh.includes("上次在这里"));
  const state = setPref(emptyState(), "realm", "commute");
  assert(welcome({ catalog, state }).includes('data-last="commute"'));
});

test("preferences are validated and never required", () => {
  const state = emptyState();
  assert.equal(validateState(state, catalog), state);
  setPref(state, "realm", "study");
  setPref(state, "mascot", false);
  assert.equal(validateState(state, catalog), state);
  for (const prefs of [
    { realm: "elsewhere" },
    { mascot: "no" },
    { realm: "study", extra: 1 },
    [],
  ])
    assert.throws(() => validateState({ ...emptyState(), prefs }, catalog));
});

test("commute routes validate chapters and views never create progress", () => {
  assert.deepEqual(parseRoute("#/commute", catalog), { name: "commute" });
  assert.deepEqual(parseRoute("#/commute/wilde-3", catalog), {
    name: "commute",
    id: "wilde-3",
  });
  assert.equal(parseRoute("#/commute/nope", catalog).name, "missing");
  assert.equal(parseRoute("#/ui", catalog).name, "colors");
  const state = emptyState();
  const before = structuredClone(state);
  const hub = commuteHub({ catalog, state });
  assert.equal((hub.match(/class="lantern"/g) || []).length, 3);
  assert.equal(
    (hub.match(/href="#\/commute\//g) || []).length,
    3 + catalog.length,
  );
  assert(!hub.includes("上一程"));
  assert.equal((hub.match(/>候渡</g) || []).length, catalog.length);
  const c = catalog.find((x) => x.id === "wilde-3");
  state.sessions[c.id] = { ...emptySession(), position: 42 };
  assert(commuteHub({ catalog, state }).includes("已听到 0:42"));
  const player = commutePlayer({ chapter: c, session: emptySession() });
  assert(player.includes('id="cp-toggle"'));
  assert(player.includes('data-action="commute-mark"'));
  assert(player.includes('data-action="commute-text"'));
  assert(!player.includes("commute-repeat"));
  delete state.sessions[c.id];
  assert.deepEqual(state, before);
});

test("the mascot is decorative in every pose", () => {
  for (const pose of ["point", "wave", "carry", "lie", "peek", "listen"]) {
    const html = mascot(pose);
    assert(html.includes('aria-hidden="true"'));
    assert(html.includes(`data-momo="${pose}"`));
  }
});
