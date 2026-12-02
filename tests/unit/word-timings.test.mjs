import assert from "node:assert/strict";
import test from "node:test";
import {
  estimateWordTimings,
  timingWords,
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
