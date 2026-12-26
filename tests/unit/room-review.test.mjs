import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { studyView } from "../../src/features/study/views.js";
import { english } from "../../src/shared/english.js";
import { emptyState, emptySession } from "../../src/domain/session.js";
import { contextFor } from "../../src/domain/learning.js";
import {
  recitationItems,
  validRecitation,
} from "../../src/domain/study-guide.js";

const chapters = JSON.parse(
  readFileSync(new URL("../../data/chapters.json", import.meta.url)),
);
const lessons = JSON.parse(
  readFileSync(new URL("../../data/learning-editorial.json", import.meta.url)),
);
const timings = JSON.parse(
  readFileSync(new URL("../../data/timings.json", import.meta.url)),
);
const guides = JSON.parse(
  readFileSync(new URL("../../data/study-guides.json", import.meta.url)),
).chapters;

function hydrate(c) {
  const copy = structuredClone(c);
  copy.meanings = JSON.parse(
    readFileSync(new URL(`../../data/meanings/${c.id}.json`, import.meta.url)),
  ).paragraphs;
  const anchor = lessons[c.id].passages[0];
  copy.learning = {
    ...lessons[c.id],
    guide: {
      contexts: [],
      points: [
        {
          kind: "paragraph",
          paragraph: anchor.paragraph,
          quote: copy.paragraphs[anchor.paragraph],
          example: copy.paragraphs[anchor.paragraph],
        },
      ],
      recitation: guides[c.id].guide.recitation,
    },
    groups: lessons[c.id].groups.map((g, i) => ({
      ...g,
      ...timings[c.id].groups[i],
    })),
    passages: lessons[c.id].passages.map((p) => ({
      ...p,
      ...timings[c.id].paragraphs[p.paragraph],
      review: timings[c.id].paragraphReviews[p.paragraph],
    })),
  };
  copy.timing = timings[c.id];
  return copy;
}

test("every chapter renders all four study tabs cleanly", () => {
  for (const raw of chapters) {
    const c = hydrate(raw);
    const s = { ...emptySession(), passage: c.learning.passages[0].paragraph };
    for (const tab of ["read", "original", "recite", "words"]) {
      const html = studyView({
        chapter: c,
        session: s,
        state: emptyState(),
        english: (text) => english(text),
        studyOpts: { tab },
      });
      assert.match(html, /id="study-body"/);
      const sections = {
        read: "本篇要点",
        recite: "推荐背诵",
        original: "添加第 1 句批注",
        words: "本篇生词",
      };
      assert(html.includes(sections[tab]), `${c.id} ${tab}`);
      assert.doesNotMatch(html, /回声跟读|脱稿复述|听辨与自查/);
    }
  }
});

test("ordinary prose has no token tab stops and contextual glosses never use global short", () => {
  const chapter = chapters.find((entry) => entry.id === "c04-19");
  const c = { ...chapter, learning: lessons[chapter.id] };
  const text = c.paragraphs[0];
  const html = english(text, ["sets"], { sets: { short: "套装" } }, (w) => w, {
    chapter: c.id,
    paragraph: 0,
    at: (w, offset) => contextFor(c, 0, w, offset),
  });
  assert.doesNotMatch(html, /套装|<button|tabindex|role="button"/);
  assert.match(html, /落下/);
  const other = english("The shop sells three sets.", ["sets"], {
    sets: { short: "套装" },
  });
  assert.doesNotMatch(other, /<rt>/);
});

test("recitation displays one numbered list and switches the translation as a whole", () => {
  const c = hydrate(chapters[0]);
  const excerpts = recitationItems(c);
  const translations = new Set(excerpts.map(({ paragraph }) => paragraph)).size;
  const paragraph = c.learning.passages[0].paragraph;
  const s = { ...emptySession(), passage: paragraph };
  for (const reciteLanguage of ["en", "bilingual"]) {
    const result = studyView({
      chapter: c,
      session: s,
      state: emptyState(),
      english: (text) => english(text),
      studyOpts: { tab: "recite", reciteLanguage },
    });
    assert.match(result, /推荐背诵[\s\S]+class="recitation-list"/);
    assert.equal(
      result.match(/class="recitation-original en-serif"/g).length,
      excerpts.length,
    );
    assert.equal(
      result.match(/class="study-translation" hidden/g)?.length || 0,
      reciteLanguage === "en" ? translations : 0,
    );
    assert.doesNotMatch(result, /<details\b|data-action="record-/);
  }
  const masked = studyView({
    chapter: c,
    session: s,
    state: emptyState(),
    english: (text) => english(text),
    studyOpts: {
      tab: "recite",
      reciteLanguage: "en",
      reciteRecall: true,
      reciteRevealed: new Set(),
    },
  });
  assert.match(masked, /data-action="toggle-recite-recall"/);
  assert.match(masked, /class="recitation-original en-serif is-masked"/);
  assert.match(masked, /data-action="toggle-recite-item"/);
  assert.doesNotMatch(masked, /<details\b/);
  const studyRead = studyView({
    chapter: c,
    session: s,
    state: emptyState(),
    english: (text) => english(text),
    studyOpts: { tab: "read" },
  });
  assert.match(studyRead, /data-action="study-range"/);
});

test("recommended recitation uses one continuous source range and enforces its coverage bounds", () => {
  const paragraphs = [
    "A bird took flight.",
    "The heron did not leave.",
    "The air was cold.",
    "Still it waited.",
  ];
  const timing = { paragraphs: [{}, {}, {}, {}] };
  const selection = {
    paragraphs: [0, 1],
    coveredWords: 9,
    totalWords: 16,
  };
  assert(validRecitation(selection, paragraphs, timing));
  assert(
    !validRecitation(
      { ...selection, paragraphs: [0, 2], coveredWords: 8 },
      paragraphs,
      timing,
    ),
  );
  assert(
    !validRecitation({ ...selection, coveredWords: 7 }, paragraphs, timing),
  );
  assert(
    !validRecitation(
      { ...selection, paragraphs: [1], coveredWords: 5 },
      paragraphs,
      timing,
    ),
  );
  assert(
    !validRecitation(
      {
        ...selection,
        paragraphs: [0, 1, 2],
        coveredWords: 13,
      },
      paragraphs,
      timing,
    ),
  );
  assert(
    !validRecitation(
      { ...selection, paragraphs: [0, 0], coveredWords: 8 },
      paragraphs,
      timing,
    ),
  );
});
