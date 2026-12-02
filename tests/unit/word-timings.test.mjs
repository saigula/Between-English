import assert from "node:assert/strict";
import test from "node:test";
import {
  estimateWordTimings,
  timingWords,
  validateChapterWordTimings,
  validateSentenceWordTimings,
  wordTimingsForSentence,
} from "../../src/domain/word-timings.js";

test("word estimates cover the whole sentence by letter and digit count", () => {
  assert.deepEqual(estimateWordTimings("A, small world!", 2, 13), [
    { w: "A", start: 2, end: 3 },
    { w: "small", start: 3, end: 8 },
    { w: "world", start: 8, end: 13 },
  ]);
  assert.deepEqual(estimateWordTimings("“Listen!”", 2.5, 3.1), [
    { w: "Listen", start: 2.5, end: 3.1 },
  ]);
});

test("tokenization preserves written words and source offsets around punctuation", () => {
  assert.deepEqual(timingWords("Hi—don’t re-read 3.14, please."), [
    { w: "Hi", offset: 0 },
    { w: "don’t", offset: 3 },
    { w: "re-read", offset: 9 },
    { w: "3.14", offset: 17 },
    { w: "please", offset: 23 },
  ]);
  assert.deepEqual(estimateWordTimings("", 1, 2), []);
  assert.deepEqual(estimateWordTimings("…!", 1, 2), []);
  assert.deepEqual(estimateWordTimings("Hi", 1, 1), []);
});

test("sentence timing validation rejects missing words, overlap, and out-of-range times", () => {
  const sentence = { text: "Wait, please.", start: 1, end: 4 };
  const words = [
    { w: "Wait", start: 1.1, end: 2 },
    { w: "please", start: 2.3, end: 4 },
  ];
  assert(validateSentenceWordTimings(words, sentence));
  assert(validateSentenceWordTimings([], sentence));
  assert(!validateSentenceWordTimings(null, sentence));
  assert(!validateSentenceWordTimings(words.slice(1), sentence));
  for (const broken of [
    { w: "Please", start: 2.3, end: 4 },
    { w: "please", start: 1.9, end: 4 },
    { w: "please", start: 3, end: 4.01 },
    { w: "please", start: 2.3, end: 2.3 },
    { w: "please", start: 2.3, end: NaN },
  ])
    assert(!validateSentenceWordTimings([words[0], broken], sentence));
  assert(
    !validateSentenceWordTimings(
      [{ ...words[0], start: 0.99 }, words[1]],
      sentence,
    ),
  );
});

test("chapter timings are bound to both source hashes and fall back sentence by sentence", () => {
  const source = {
    audioSha256: "a".repeat(64),
    textSha256: "b".repeat(64),
    sentences: [
      { text: "Listen.", start: 1, end: 2 },
      { text: "And again.", start: 3, end: 5 },
    ],
  };
  const aligned = [{ w: "Listen", start: 1.1, end: 1.95 }];
  const entry = {
    ...source,
    method: "MFA",
    model: "English fixture",
    humanReviewed: false,
    sentences: [aligned, []],
  };
  assert(validateChapterWordTimings(entry, source));
  assert(
    !validateChapterWordTimings(
      { ...entry, audioSha256: "c".repeat(64) },
      source,
    ),
  );
  assert(
    !validateChapterWordTimings(
      { ...entry, textSha256: "c".repeat(64) },
      source,
    ),
  );
  assert(
    !validateChapterWordTimings({ ...entry, humanReviewed: true }, source),
  );
  assert(
    !validateChapterWordTimings({ ...entry, sentences: [aligned] }, source),
  );
  const chapter = { timing: source, wordTiming: entry };
  assert.strictEqual(wordTimingsForSentence(chapter, 0), aligned);
  assert.deepEqual(
    wordTimingsForSentence(chapter, 1),
    estimateWordTimings("And again.", 3, 5),
  );
  assert.deepEqual(
    wordTimingsForSentence({ timing: source }, 0),
    estimateWordTimings("Listen.", 1, 2),
  );
});
