import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { studyView } from "../../src/features/study/views.js";
import { english } from "../../src/shared/english.js";
import { emptyState, emptySession } from "../../src/domain/session.js";
import { contextFor } from "../../src/domain/learning.js";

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
  copy.learning = {
    ...lessons[c.id],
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
        read: c.learning.passages[0].title,
        recite: "精选背诵",
        transfer: "句式和例句",
        notes: "保存笔记",
        words: "本篇生词本",
      };
      assert(html.includes(sections[tab]), `${c.id} ${tab}`);
      assert.doesNotMatch(html, /回声跟读|脱稿复述/);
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

test("recording UI allows append, marks real first records and explains unsaved audio", () => {
  const c = hydrate(chapters[0]);
  const paragraph = c.learning.passages[0].paragraph;
  const s = { ...emptySession(), passage: paragraph };
  const recording = {
    status: "idle",
    records: [
      {
        id: "first",
        chapter: c.id,
        paragraph,
        createdAt: 1,
        duration: 6,
        isFirst: true,
        saved: true,
      },
      {
        id: "later",
        chapter: c.id,
        paragraph,
        createdAt: 2,
        duration: 7,
        isFirst: false,
        saved: false,
      },
    ],
  };
  const result = studyView({
    chapter: c,
    session: s,
    state: emptyState(),
    english: (text) => english(text),
    recording,
    studyOpts: { tab: "recite" },
  });
  assert.match(result, /再录一次/);
  assert.match(result, /首次录音/);
  assert.match(result, /请下载保存/);
  assert.match(result, /data-action="record-play" data-id="first"/);
  assert.match(result, /data-action="record-download" data-id="later"/);
});
