import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { FERRY_PAGE, ferryPage } from "../../src/domain/commute.js";
import { boards } from "../../src/domain/library.js";
import { parseRoute } from "../../src/app/router.js";
import { library } from "../../src/features/library/views.js";
import { welcome } from "../../src/features/welcome/views.js";
import {
  commuteHub,
  commutePlayer,
  ferryPanel,
  lotSlip,
} from "../../src/features/commute/views.js";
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

test("study shelves and commute ferries group every chapter by its nine boards", () => {
  const grouped = boards(catalog, collections);
  assert.deepEqual(
    grouped.map((b) => b.id),
    ["c01", "c02", "c03", "c04", "c05", "c06", "c07", "c08", "c09"],
  );
  assert.equal(
    grouped.reduce((n, b) => n + b.chapters.length, 0),
    catalog.length,
  );
  for (const b of grouped)
    for (const c of b.chapters) assert.equal(c.collection, b.id);
  const html = library({
    catalog,
    collections,
    state: emptyState(),
    english: esc,
  });
  assert.equal((html.match(/data-shelf="/g) || []).length, 9);
  // Spines vary by chapter yet stay identical across renders.
  assert.equal(
    html,
    library({ catalog, collections, state: emptyState(), english: esc }),
  );
  assert(new Set(html.match(/--h:\d+px;--c:var\(--\w+\)/g)).size > 2);
  assert.equal(
    (html.match(/class="shelf-card"/g) || []).length,
    catalog.length,
  );
  assert(!html.includes("THE WHOLE LIBRARY"));
  assert.equal((html.match(/class="fan-rib"/g) || []).length, 5);
});

test("ferry pages stay bounded however long a board grows", () => {
  const many = Array.from({ length: 250 }, (_, i) => ({
    ...catalog[0],
    id: `x-${i}`,
    number: i + 1,
  }));
  assert.equal(ferryPage(many, 0).items.length, FERRY_PAGE);
  assert.equal(ferryPage(many, 99).page, Math.ceil(250 / FERRY_PAGE) - 1);
  assert.equal(ferryPage(many, -3).page, 0);
  assert.equal(ferryPage([], 2).pages, 1);
  const panel = ferryPanel({
    catalog: many,
    collections,
    state: emptyState(),
    board: catalog[0].collection,
    page: 1,
  });
  assert.equal((panel.match(/href="#\/commute\//g) || []).length, FERRY_PAGE);
  assert(panel.includes(`2 / ${Math.ceil(250 / FERRY_PAGE)}`));
  assert(panel.includes('data-action="ferry-page" data-page="0"'));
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
  assert.deepEqual(parseRoute("#/commute/c05-18", catalog), {
    name: "commute",
    id: "c05-18",
  });
  assert.equal(parseRoute("#/commute/nope", catalog).name, "missing");
  assert.equal(parseRoute("#/ui", catalog).name, "colors");
  const state = emptyState();
  const before = structuredClone(state);
  const hub = commuteHub({ catalog, collections, state });
  assert(!hub.includes("TONIGHT"));
  assert.equal((hub.match(/data-action="ferry-board"/g) || []).length, 9);
  assert(hub.includes('data-action="draw-lot"'));
  const firstPageCount = boards(catalog, collections).reduce(
    (total, board) => total + Math.min(board.chapters.length, FERRY_PAGE),
    0,
  );
  assert.equal((hub.match(/href="#\/commute\//g) || []).length, firstPageCount);
  assert.equal((hub.match(/class="landing"/g) || []).length, 9);
  assert(!hub.includes("上一程"));
  assert.equal((hub.match(/>候渡</g) || []).length, firstPageCount);
  const c05 = catalog.find((x) => x.id === "c05-18");
  const slip = lotSlip(
    c05,
    collections.find((b) => b.id === "c05"),
  );
  assert(slip.includes('href="#/commute/c05-18"'));
  const c = catalog.find((x) => x.id === "c05-18");
  state.sessions[c.id] = { ...emptySession(), position: 42 };
  assert(
    commuteHub({ catalog, collections, state, board: "c05" }).includes(
      "已听到 0:42",
    ),
  );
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
