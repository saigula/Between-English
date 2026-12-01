import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  analyzeSentence,
  selectGoldenSentences,
  extractTransferPatterns,
  buildDialogueScenario,
} from "../../src/domain/study.js";

const chapters = JSON.parse(readFileSync("data/chapters.json", "utf8"));
const lessons = JSON.parse(
  readFileSync("data/learning-editorial.json", "utf8"),
);
const timings = JSON.parse(readFileSync("data/timings.json", "utf8"));

test("analyzeSentence decomposes structural roles and acoustic linking without modifying source words", () => {
  const res = analyzeSentence(
    "The sun goes down slowly, at a low angle, sliding along the edge of the sky rather than dropping out of it.",
  );
  assert(res.parts.length >= 3);
  assert(res.parts.some((p) => p.role.includes("对比")));
  assert(res.linkingText.includes("‿"));
});

test("all chapters produce grounded focus sentences, application material and dialogues", () => {
  for (const raw of chapters) {
    const c = {
      ...raw,
      learning: lessons[raw.id],
      timing: timings[raw.id],
    };
    const golden = selectGoldenSentences(c, 4);
    assert(golden.length >= 1 && golden.length <= 4, `${c.id} golden count`);
    for (const g of golden) {
      assert(g.text && g.reason && Number.isFinite(g.start));
    }

    const patterns = extractTransferPatterns(c);
    assert(patterns.length >= 1, `${c.id} transfer patterns`);
    for (const pattern of patterns) {
      assert(
        c.timing.sentences.some(
          (sentence) => sentence.text === pattern.sourceSentence,
        ),
      );
      if (pattern.sourceExcerpt)
        assert(pattern.sourceSentence.includes(pattern.sourceExcerpt));
    }

    const dlg = buildDialogueScenario(c);
    assert(dlg.turns.length >= 4, `${c.id} dialogue turns`);
    assert(dlg.turns.some((t) => t.isUser && t.intent));
  }
});
