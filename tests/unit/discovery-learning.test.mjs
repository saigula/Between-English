import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { library, browse, story } from "../../src/features/library/views.js";
import { notebook } from "../../src/features/notebook/views.js";
import {
  reviewPassages,
  filterChapters,
  DIFFICULTIES,
  EDITOR_RECOMMENDATIONS,
  DISCOVERY_CATEGORIES,
} from "../../src/domain/library.js";
import { emptyState, emptySession } from "../../src/domain/session.js";
import { parseRoute } from "../../src/app/router.js";
import { esc } from "../../src/shared/ui.js";

const collections = JSON.parse(readFileSync("data/collections.json"));
const catalog = JSON.parse(readFileSync("data/chapters.json")).map((c) => ({
  ...c,
  book: collections.find((b) => b.id === c.collection),
}));
const art = {
  src: "portal.webp",
  srcset: "portal.webp 800w",
  width: 1536,
  height: 1024,
};
const context = (state = emptyState(), hash = "#/catalog") => ({
  catalog,
  collections,
  art,
  state,
  route: parseRoute(hash, catalog),
  english: esc,
});

test("discovery starts or resumes directly and never embeds the complete catalog", () => {
  const fresh = library(context());
  assert.equal(
    (fresh.match(/class="editor-pick(?:\s[^"]*)?"/g) || []).length,
    EDITOR_RECOMMENDATIONS.length,
  );
  assert(!fresh.includes("chapter-card"));
  assert(!fresh.includes("library-filter"));
  assert(fresh.includes('href="#/room/alice-1"'));
  const state = emptyState();
  state.active = "wilde-3";
  state.sessions[state.active] = { ...emptySession(), position: 27 };
  const returning = library(context(state));
  assert(
    returning.indexOf('href="#/room/wilde-3"') <
      returning.indexOf('data-carousel-slide="0"'),
  );
  assert(returning.includes("已听到 0:27"));
});

test("editorial picks reference real material and viewing them preserves progress", () => {
  assert.deepEqual(
    EDITOR_RECOMMENDATIONS.map(({ chapter }) => chapter),
    ["alice-1", "wilde-3", "wilde-2", "wilde-1", "alice-7"],
  );
  for (const { chapter, reason } of EDITOR_RECOMMENDATIONS) {
    assert(catalog.some((c) => c.id === chapter));
    assert.equal(typeof reason, "string");
    assert(reason.trim().length > 0);
  }
  const state = emptyState();
  state.active = "wilde-3";
  state.sessions[state.active] = { ...emptySession(), position: 27 };
  state.sessions[state.active].drafts[0] = {
    first: "first attempt",
    current: "later attempt",
  };
  const before = structuredClone(state);
  library(context(state));
  assert.deepEqual(state, before);
});

test("discovery categories contain real chapters and retain all three material difficulty levels", () => {
  assert.deepEqual(DIFFICULTIES, {
    lighter: "简单",
    layered: "较难",
    challenging: "困难",
  });
  assert.equal(DISCOVERY_CATEGORIES.length, 9);
  assert.equal(
    new Set(DISCOVERY_CATEGORIES.map(({ id }) => id)).size,
    DISCOVERY_CATEGORIES.length,
  );
  const before = structuredClone(catalog);
  const counts = {};
  for (const { id, filters } of DISCOVERY_CATEGORIES) {
    const matches = filterChapters(catalog, filters);
    assert(matches.length > 0, `${id} has actual material`);
    counts[id] = matches.length;
    for (const c of matches) {
      if (filters.topic) assert.equal(c.topic, filters.topic);
      if (filters.collection) assert.equal(c.collection, filters.collection);
      if (filters.difficulty) assert.equal(c.difficulty, filters.difficulty);
      if (filters.length === "short") assert(c.duration <= 900);
    }
  }
  assert.deepEqual(counts, {
    fantasy: 12,
    fable: 4,
    love: 1,
    short: 9,
    standalone: 5,
    sequence: 12,
    lighter: 1,
    layered: 4,
    challenging: 12,
  });
  assert.deepEqual(catalog, before);
});

test("catalog defaults to a compact list and cover view preserves all chosen filters", () => {
  const compact = browse(context());
  assert(compact.includes('data-catalog-view="list"'));
  assert.equal(
    (compact.match(/class="chapter-card chapter-row/g) || []).length,
    catalog.length,
  );
  assert(!compact.includes('class="chapter-cover"'));
  assert.match(compact, /<details class="catalog-advanced disclosure"\s*>/);
  const hash =
    "#/catalog?collection=wilde&length=short&q=%E5%B7%A8%E4%BA%BA&view=covers";
  const covered = browse(context(emptyState(), hash));
  assert(covered.includes('data-catalog-view="covers"'));
  assert(covered.includes('class="paper-cover"'));
  const link = covered.match(
    /href="#\/catalog\?([^"]+)" aria-current="false">列表</,
  )[1];
  const query = new URLSearchParams(link);
  for (const [key, value] of Object.entries({
    collection: "wilde",
    length: "short",
    q: "巨人",
    view: "list",
  }))
    assert.equal(query.get(key), value);
  assert.equal(parseRoute("#/catalog?view=unknown", catalog).view, "list");
});

test("review suggestions only use saved sources, deduplicate, cap and preserve records", () => {
  const state = emptyState();
  assert.deepEqual(reviewPassages(catalog, state), []);
  state.sessions["alice-1"] = emptySession();
  state.sessions["alice-1"].drafts[0] = {
    first: "my first words",
    current: "later",
  };
  state.sessions["alice-1"].drafts[1] = { first: null, current: "unsaved" };
  state.clips = [0, 1, 2, 3].map((paragraph) => ({
    chapter: "alice-1",
    paragraph,
  }));
  state.wordContexts = [{ chapter: "alice-1", paragraph: 0, word: "bank" }];
  const before = structuredClone(state);
  assert.deepEqual(
    reviewPassages(catalog, state),
    [0, 1, 2].map((paragraph) => ({ chapter: "alice-1", paragraph })),
  );
  assert.equal(
    (library(context(state)).match(/data-action="review-passage"/g) || [])
      .length,
    3,
  );
  state.reviewPrompts = false;
  assert(!library(context(state)).includes('class="review-prompts"'));
  delete state.reviewPrompts;
  assert.deepEqual(state, before);
});

test("my learning retains first attempts and links every chapter back to its source", () => {
  for (const c of catalog) {
    const state = emptyState();
    const s = (state.sessions[c.id] = emptySession());
    s.note = "my <script>note</script>";
    s.drafts[0] = {
      first: "first <script>attempt</script>",
      current: "current",
    };
    state.clips.push({ chapter: c.id, paragraph: 0 });
    for (const view of ["clips", "attempts"]) {
      const html = notebook(context(state, `#/notebook?view=${view}`));
      assert(html.includes("札记"));
      assert(html.includes(`href="#/room/${c.id}?paragraph=0&stage=1"`));
      assert(html.includes(`data-chapter="${c.id}" data-paragraph="0"`));
      assert(!html.includes("<script>"));
    }
    assert.equal(s.drafts[0].first, "first <script>attempt</script>");
    const notes = notebook(context(state, "#/notebook?view=notes"));
    assert(notes.includes("篇目手记未绑定具体句子"));
    assert(notes.includes(`data-chapter="${c.id}" data-position="0"`));
  }
});

test("context words retain their selected meaning and legacy words never invent a source", () => {
  const state = emptyState();
  state.words = ["bank"];
  state.wordContexts = [
    {
      chapter: "alice-1",
      paragraph: 0,
      sourceQuote: "on the bank",
      word: "bank",
      meaning: "河岸",
      partOfSpeech: "n.",
    },
  ];
  const html = notebook({
    ...context(state, "#/notebook?view=words"),
    dictionary: { bank: { short: "银行", senses: ["银行", "河岸"] } },
  });
  assert(html.includes("河岸"));
  assert(html.includes("历史生词：当时未记录来源句"));
  assert(!html.includes("bank · 银行"));
  assert.equal(parseRoute("#/notebook?view=words", catalog).view, "words");
  const route = parseRoute(
    "#/room/alice-1?paragraph=2&stage=1&review=yes",
    catalog,
  );
  assert.equal(route.paragraph, 2);
  assert.equal(route.stage, 1);
  assert.equal(route.review, true);
  assert.equal(
    parseRoute("#/room/alice-1?paragraph=9007199254740992&stage=4", catalog)
      .paragraph,
    null,
  );
  assert.equal(parseRoute("#/room/alice-1?stage=4", catalog).stage, null);
  assert(
    story({ ...context(), chapter: catalog[0] }).includes(
      'class="story-page" data-tone="dianlan"',
    ),
  );
});
