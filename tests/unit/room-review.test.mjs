import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { studyView } from "../../src/features/study/views.js";
import { english } from "../../src/shared/english.js";
import { emptyState, emptySession } from "../../src/domain/session.js";
import { contextFor } from "../../src/domain/learning.js";
import { validRecitation } from "../../src/domain/study-guide.js";

const chapters = JSON.parse(
  readFileSync(new URL("../../data/chapters.json", import.meta.url)),
);
const lessons = JSON.parse(
  readFileSync(new URL("../../data/learning-editorial.json", import.meta.url)),
);
const timings = JSON.parse(
  readFileSync(new URL("../../data/timings.json", import.meta.url)),
);

function hydrate(c) {
  const copy = structuredClone(c);
  copy.meanings = JSON.parse(
    readFileSync(new URL(`../../data/meanings/${c.id}.json`, import.meta.url)),
  ).paragraphs;
  const anchor = lessons[c.id].passages[0];
  const focus = [anchor.paragraph, anchor.paragraph === 0 ? 1 : 0];
  const sentences = new Map(
    timings[c.id].sentences.map((sentence, index) => [
      sentence.paragraph,
      index,
    ]),
  );
  copy.learning = {
    ...lessons[c.id],
    guide: {
      focus,
      outline: [],
      contexts: [],
      expressions: anchor.phrases.map((phrase) => ({
        ...phrase,
        paragraph: anchor.paragraph,
      })),
      points: [
        {
          kind: "paragraph",
          paragraph: anchor.paragraph,
          quote: copy.paragraphs[anchor.paragraph],
          example: copy.paragraphs[anchor.paragraph],
        },
      ],
      recitation: {
        paragraphs: focus,
        sentences: [...sentences.values()]
          .slice(0, 3)
          .map((index) => ({ index })),
        coveredWords: 60,
        totalWords: 100,
      },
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

test("every chapter renders all five study tabs cleanly", () => {
  for (const raw of chapters) {
    const c = hydrate(raw);
    const s = { ...emptySession(), passage: c.learning.passages[0].paragraph };
    for (const tab of ["read", "recite", "transfer", "notes", "words"]) {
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
        recite: "背诵段落",
        transfer: "可迁移表达",
        notes: "保存笔记",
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

test("recitation includes selected material and a final collapsed full text without a recorder", () => {
  const c = hydrate(chapters[0]);
  const paragraph = c.learning.passages[0].paragraph;
  const s = { ...emptySession(), passage: paragraph };
  const result = studyView({
    chapter: c,
    session: s,
    state: emptyState(),
    english: (text) => english(text),
    studyOpts: { tab: "recite" },
  });
  assert.match(result, /背诵段落[\s\S]+背诵句子[\s\S]+全篇原文/);
  assert.match(result, /60%/);
  assert.doesNotMatch(
    result,
    /id="recite-full-text"[^>]*\sopen|data-action="record-/,
  );
});

test("recommended recitation counts disjoint original words and enforces its coverage bounds", () => {
  const paragraphs = [
    "A bird took flight.",
    "The heron stayed. It did not leave.",
    "The air was cold.",
  ];
  const timing = {
    paragraphs: [{}, {}, {}],
    sentences: [
      { paragraph: 0, text: "A bird took flight." },
      { paragraph: 1, text: "The heron stayed." },
      { paragraph: 1, text: "It did not leave." },
      { paragraph: 2, text: "The air was cold." },
    ],
  };
  const selection = {
    paragraphs: [0],
    sentences: [{ index: 2, cue: "did not leave" }],
    coveredWords: 8,
    totalWords: 15,
  };
  assert(validRecitation(selection, paragraphs, timing));
  assert(
    !validRecitation(
      { ...selection, sentences: [{ index: 0 }] },
      paragraphs,
      timing,
    ),
  );
  assert(
    !validRecitation({ ...selection, coveredWords: 7 }, paragraphs, timing),
  );
  assert(
    !validRecitation(
      { ...selection, sentences: [{ index: 1 }], coveredWords: 7 },
      paragraphs,
      timing,
    ),
  );
  assert(
    !validRecitation(
      {
        ...selection,
        sentences: [{ index: 1 }, { index: 2 }],
        coveredWords: 11,
      },
      paragraphs,
      timing,
    ),
  );
  assert(
    !validRecitation(
      { ...selection, sentences: [{ index: 2, cue: "made-up cue" }] },
      paragraphs,
      timing,
    ),
  );
});
