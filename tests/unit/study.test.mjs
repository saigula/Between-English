import test from "node:test";
import assert from "node:assert/strict";
import { parseRoute } from "../../src/app/router.js";
import {
  sourceSentences,
  validStudyPoints,
} from "../../src/domain/study-guide.js";
import {
  emptyState,
  reviseSentenceNote,
  validateState,
} from "../../src/domain/session.js";

test("old expression links open the unified points while preserving their paragraph anchor", () => {
  const catalog = [{ id: "c01-01" }];
  for (const legacy of ["transfer", "dialogue"]) {
    const route = parseRoute(
      `#/study/c01-01?tab=${legacy}&paragraph=2`,
      catalog,
    );
    assert.equal(route.tab, "read");
    assert.equal(route.paragraph, 2);
  }
});

test("legacy note URLs resolve to the original and sentence links keep the exact index", () => {
  const catalog = [{ id: "c01-01" }];
  assert.equal(parseRoute("#/study/c01-01?tab=notes", catalog).tab, "original");
  const route = parseRoute("#/study/c01-01?tab=original&sentence=0", catalog);
  assert.equal(route.sentence, 0);
  assert.equal(
    parseRoute("#/study/c01-01?tab=original&sentence=-1", catalog).sentence,
    null,
  );
});

test("notes attach to the exact occurrence of repeated source sentences", () => {
  const chapter = {
    id: "c01-01",
    duration: 3,
    paragraphs: ["Wait here. Wait here."],
    timing: {
      sentences: [
        { paragraph: 0, text: "Wait here.", start: 0, end: 1 },
        { paragraph: 0, text: "Wait here.", start: 1.2, end: 2.3 },
      ],
    },
  };
  assert.deepEqual(
    sourceSentences(chapter)[0].map(({ offset }) => offset),
    [0, 11],
  );
  const start = emptyState();
  const first = reviseSentenceNote(start, chapter, 1, "Second occurrence");
  assert.deepEqual(start.sessions, {});
  assert.strictEqual(validateState(first, [chapter]), first);
  assert.deepEqual(first.sessions[chapter.id].sentenceNotes, [
    { index: 1, quote: "Wait here.", text: "Second occurrence" },
  ]);
  const bad = structuredClone(first);
  bad.sessions[chapter.id].sentenceNotes[0].quote = "Changed source";
  assert.throws(() => validateState(bad, [chapter]), /批注与篇目/);
  const edited = reviseSentenceNote(first, chapter, 1, "Updated");
  assert.deepEqual(
    edited.sessions[chapter.id].sentenceNotes.map((note) => note.text),
    ["Updated"],
  );
  const removed = reviseSentenceNote(edited, chapter, 1, "");
  assert.deepEqual(removed.sessions[chapter.id].sentenceNotes, []);
});

test("study points require distinct original quotations and source glosses", () => {
  const examples = Array.from(
    { length: 15 },
    (_, n) => `The test word ${n + 1}.`,
  );
  const paragraphs = [examples.join(" ")];
  const meanings = ["这里用作一个词汇测试。"];
  const points = examples.map((example) => ({
    paragraph: 0,
    kind: "vocabulary",
    quote: example,
    example,
    meaning: "词汇",
  }));
  assert(validStudyPoints(points, paragraphs, meanings, "lighter"));
  assert(!validStudyPoints(points.slice(1), paragraphs, meanings, "lighter"));
  assert(
    !validStudyPoints(
      [...points.slice(1), points[1]],
      paragraphs,
      meanings,
      "lighter",
    ),
  );
  for (const invalid of [
    { quote: "another article" },
    { meaning: "另一个义项" },
    { transfer: { en: "In another example." } },
  ]) {
    assert(
      !validStudyPoints(
        [{ ...points[0], ...invalid }, ...points.slice(1)],
        paragraphs,
        meanings,
        "lighter",
      ),
    );
  }
});
