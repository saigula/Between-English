import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { room } from "../../src/features/room/views.js";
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

test("every chapter renders four focused stages with a memorization output and accurate word count", () => {
  for (const c of chapters) {
    c.learning = {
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
    c.timing = timings[c.id];
    const state = emptyState();
    state.words = ["book"];
    state.wordContexts = [{}, {}];
    for (let stage = 0; stage < 4; stage++) {
      const s = {
        ...emptySession(),
        stage,
        passage: c.learning.passages[0].paragraph,
      };
      const html = room({
        chapter: c,
        session: s,
        state,
        revealed: false,
        english: (text) => english(text),
      });
      if (stage > 0) assert.match(html, /我的生词 · 3/);
      else assert.doesNotMatch(html, /id="note"|我的生词/);
      assert.match(html, /id="room-content"/);
      if (stage === 3) assert.match(html, /data-output="memorize"/);
    }
  }
});

test("ordinary prose has no token tab stops and contextual glosses never use global short", () => {
  // The archived Alice chapter keeps the editor-written context annotations used as a fixture.
  const archive = JSON.parse(
    readFileSync(
      new URL("../../data/archive/librivox-2026-10.json", import.meta.url),
    ),
  );
  const c = archive.chapters[0];
  c.learning = archive.editorial[c.id];
  const text = c.paragraphs[0];
  const html = english(text, ["bank"], { bank: { short: "银行" } }, (w) => w, {
    chapter: c.id,
    paragraph: 0,
    at: (w, offset) => contextFor(c, 0, w, offset),
  });
  assert.doesNotMatch(html, /银行|<button|tabindex|role="button"/);
  assert.match(html, /河岸/);
  const other = english("She works in a bank.", ["bank"], {
    bank: { short: "银行" },
  });
  assert.doesNotMatch(other, /<rt>/);
  const repeated = english("A book. A book.", [], {}, (w) => w, {
    records: [
      { word: "book", sourceQuote: "A book.", offset: 10, meaning: "书" },
    ],
  });
  assert.equal((repeated.match(/<rt /g) || []).length, 1);
  assert.match(repeated, /data-offset="2"[^>]*>book<\/span>/);
  assert.match(repeated, /data-offset="10"[^>]*><ruby>book/);
});

const render = (stage, extra = {}) => {
  const c = structuredClone(chapters[0]);
  c.learning = {
    ...lessons[c.id],
    groups: lessons[c.id].groups.map((g, i) => ({
      ...g,
      ...timings[c.id].groups[i],
    })),
    passages: lessons[c.id].passages.map((p) => ({
      ...p,
      ...timings[c.id].paragraphs[p.paragraph],
    })),
  };
  c.timing = structuredClone(timings[c.id]);
  const s = { ...emptySession(), stage };
  return {
    c,
    s,
    html: (props = {}) =>
      room({
        chapter: c,
        session: s,
        state: emptyState(),
        english: (text) => english(text),
        ...extra,
        ...props,
      }),
  };
};

test("first listen shows three marks per page without hiding the list or adding notes", () => {
  const { c, s, html } = render(0);
  s.marks = c.timing.paragraphs
    .filter(Boolean)
    .slice(0, 7)
    .map((range, i) => ({ ...range, paragraph: i }));
  const first = html();
  assert.equal((first.match(/class="mark-row"/g) || []).length, 3);
  assert.doesNotMatch(first, /<details|id="note"/);
  assert.match(first, /data-action="mark-page" data-page="1"/);
  const second = html({ markPage: 1 });
  assert.match(second, /data-action="remove-mark" data-index="3"/);
  assert.doesNotMatch(second, /data-action="remove-mark" data-index="0"/);
  const clamped = html({ markPage: 100 });
  assert.equal((clamped.match(/class="mark-row"/g) || []).length, 1);
  assert.match(clamped, /3 \/ 3/);
});

test("reading starts with mark choices and shows the real selected paragraph and its meaning", () => {
  const { c, s, html } = render(1);
  s.marks = [{ ...c.timing.paragraphs[0], paragraph: 0 }];
  c.meanings = ["测试原段释义 <script>"];
  assert.doesNotMatch(html(), /class="selected-mark"/);
  const selected = html({ selectedMark: 0 });
  assert.match(selected, /class="selected-mark"/);
  assert.match(selected, /测试原段释义 &lt;script&gt;/);
  assert.match(selected, /data-meaning-status="provided"/);
  assert.doesNotMatch(selected, /class="study-group"|data-group=/);
  assert.match(selected, /<details class="disclosure full-transcript">/);
  c.meanings = [];
  assert.match(html({ selectedMark: 0 }), /这段中文释义待补齐/);
});

test("listen again always has original paragraphs and a manually resolved mark control", () => {
  const { c, s, html } = render(2);
  s.showTranscript = false;
  s.position = c.timing.paragraphs[0].start;
  s.marks = [{ ...c.timing.paragraphs[0], paragraph: 0 }];
  const result = html();
  assert.match(result, /<article class="transcript">/);
  assert.match(result, /data-action="resolve-current" id="resolve-current"/);
  assert.equal(
    (result.match(/class="paragraph /g) || []).length,
    c.paragraphs.length,
  );
  assert.doesNotMatch(result, /show-transcript|transcript-group|data-group=/);
});

test("memorization keeps the exact selected source and preserves all historical first attempts read-only", () => {
  const { s, html } = render(3);
  s.passage = 1;
  s.drafts = {
    0: { current: "later", first: "first <saved>" },
    1: { current: "other", first: "another first" },
  };
  const snapshot = structuredClone(s);
  const result = html();
  assert.match(result, /id="memorization-original" hidden/);
  assert.match(result, /data-action="record-start" data-paragraph="1"/);
  assert.match(result, /first &lt;saved&gt;/);
  assert.match(result, /another first/);
  assert.match(result, /保留的首次文字尝试 · 2 段/);
  assert.doesNotMatch(
    result,
    /id="draft"|data-action="attempt"|<select id="passage"|data-output="retell"/,
  );
  assert.deepEqual(s, snapshot);
});

test("recording UI allows append, marks real first records and explains unsaved audio", () => {
  const { c, s, html } = render(3);
  s.passage = 0;
  const recording = {
    status: "idle",
    records: [
      {
        id: "first",
        chapter: c.id,
        paragraph: 0,
        createdAt: 1,
        duration: 6,
        isFirst: true,
        saved: true,
      },
      {
        id: "later",
        chapter: c.id,
        paragraph: 0,
        createdAt: 2,
        duration: 7,
        isFirst: false,
        saved: false,
      },
    ],
  };
  const result = html({ recording });
  assert.match(result, /再录一次背诵/);
  assert.match(result, /首次录音/);
  assert.match(result, /待下载录音/);
  assert.match(result, /仅暂存本页，请下载/);
  assert.match(result, /data-action="record-play" data-id="first"/);
  assert.match(result, /data-action="record-download" data-id="later"/);
  assert.match(
    html({ recording: { status: "recording", elapsed: 65 } }),
    /id="record-elapsed">1:05/,
  );
  assert.match(
    html({ recording: { status: "recording" } }),
    /data-action="record-stop"/,
  );
  c.timing.paragraphs[1] = null;
  s.passage = 1;
  assert.match(
    html(),
    /data-action="record-start" data-paragraph="1" disabled/,
  );
});
