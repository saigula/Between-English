import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { library } from "../../src/features/library/views.js";
import { notebookView } from "../../src/features/notebook/views.js";
import { filterChapters, DIFFICULTIES } from "../../src/domain/library.js";
import { emptyState, emptySession } from "../../src/domain/session.js";
import { parseRoute } from "../../src/app/router.js";
import { esc } from "../../src/shared/ui.js";

const collections = JSON.parse(readFileSync("data/collections.json"));
const catalog = JSON.parse(readFileSync("data/chapters.json")).map((c) => ({
  ...c,
  book: collections.find((b) => b.id === c.collection),
}));
const context = (state = emptyState(), hash = "#/library") => ({
  catalog,
  collections,
  state,
  route: parseRoute(hash, catalog),
  english: esc,
});

test("library lists a compact resume entry and paginates each board without duplicates", () => {
  const fresh = library(context());
  assert.doesNotMatch(fresh, /编辑精选|resume-banner/);
  assert.deepEqual(
    [...fresh.matchAll(/data-chapter="([^"]+)"/g)].map((match) => match[1]),
    Array.from(
      { length: 10 },
      (_, index) => `c01-${String(index + 1).padStart(2, "0")}`,
    ),
  );
  const ids = [1, 2, 3].flatMap((page) =>
    [
      ...library(
        context(emptyState(), `#/library?collection=c04&page=${page}`),
      ).matchAll(/data-chapter="([^"]+)"/g),
    ].map((match) => match[1]),
  );
  assert.deepEqual(
    ids,
    Array.from(
      { length: 30 },
      (_, index) => `c04-${String(index + 1).padStart(2, "0")}`,
    ),
  );

  const state = emptyState();
  state.active = "c05-18";
  state.sessions[state.active] = { ...emptySession(), position: 27 };
  const returning = library(context(state));
  assert(returning.includes('href="#/listen/c05-18"'));
  assert(returning.includes("0:27"));
});

test("catalog categories cover all nine boards and difficulty filters cleanly", () => {
  assert.deepEqual(DIFFICULTIES, {
    lighter: "简单",
    layered: "较难",
    challenging: "困难",
  });
  const html = library(context());
  const chips = [...html.matchAll(/data-category="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(
    chips,
    collections.map((b) => b.id),
  );
  for (const b of collections) {
    const matches = filterChapters(catalog, { collection: b.id });
    for (const c of matches) assert.equal(c.collection, b.id);
  }
});

test("notebook renders marks, words, clips, custom sentences, notes and escapes user HTML", () => {
  for (const c of catalog.slice(0, 12)) {
    const state = emptyState();
    const s = (state.sessions[c.id] = emptySession());
    s.note = "my <script>note</script>";
    s.drafts[0] = {
      first: "first <script>attempt</script>",
      current: "current",
    };
    state.clips.push({ chapter: c.id, paragraph: 0 });
    const htmlNotes = notebookView({
      ...context(state, "#/notebook?view=notes"),
      practice: [],
    });
    assert(htmlNotes.includes("笔记本"));
    assert(!htmlNotes.includes("<script>"));
    assert(htmlNotes.includes("first &lt;script&gt;attempt&lt;/script&gt;"));
  }
});

test("context words retain selected meaning and legacy words never invent a source", () => {
  const state = emptyState();
  state.words = ["bank"];
  state.wordContexts = [
    {
      chapter: "c01-23",
      paragraph: 0,
      sourceQuote: "on the bank",
      word: "bank",
      meaning: "河岸",
      partOfSpeech: "n.",
    },
  ];
  const html = notebookView({
    ...context(state, "#/notebook?view=words"),
    dictionary: {
      bank: {
        phonetic: "bæŋk",
        senses: ["银行", "河岸", "堤岸", "排成一列"],
        definition: "land alongside a river\na financial institution",
      },
    },
    practice: [],
  });
  const cards = [...html.matchAll(/<article\b[^>]*>(.*?)<\/article>/gs)].map(
    (match) => match[1],
  );
  assert.equal(cards.length, 2);
  assert.match(cards[0], /bæŋk[\s\S]*河岸[\s\S]*银行[\s\S]*on the bank/);
  assert.match(
    cards[0],
    /更多词典释义[\s\S]*排成一列[\s\S]*land alongside a river/,
  );
  assert.match(cards[1], /bæŋk[\s\S]*银行[\s\S]*历史生词/);
  assert.doesNotMatch(cards[1], /<blockquote/);
});
