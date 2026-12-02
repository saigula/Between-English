import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { readingParagraph } from "../../src/domain/study-reading.js";

const json = (name) =>
  JSON.parse(readFileSync(new URL(`../../data/${name}.json`, import.meta.url)));
const chapters = json("chapters");
const editorial = json("learning-editorial");
const timings = json("timings");

test("commentary retains the exact source text and omits teaching notes outside curated passages", () => {
  for (const source of chapters) {
    const chapter = {
      ...source,
      learning: editorial[source.id],
      timing: timings[source.id],
    };
    for (const [paragraph, expected] of chapter.paragraphs.entries()) {
      const { passage, rows, notes } = readingParagraph(chapter, paragraph);
      assert.equal(rows.map((row) => row.text).join(""), expected, source.id);
      assert(
        notes.every(
          (note) => expected.slice(note.start, note.end) === note.quote,
        ),
      );
      assert(
        notes.every((note) => rows.some((row) => row.notes.includes(note))),
      );
      if (!passage)
        assert(
          rows.every((row) =>
            row.notes.every((note) => note.type === "context"),
          ),
        );
    }
  }
});

test("listening clauses keep original wording and follow their referenced source sentences", () => {
  const source = chapters.find((chapter) => chapter.id === "c04-19");
  const chapter = {
    ...source,
    learning: editorial[source.id],
    timing: timings[source.id],
  };
  const { passage, rows } = readingParagraph(chapter, 0);
  const listening = rows.flatMap((row) =>
    row.notes.filter((note) => note.type === "listen"),
  );
  assert.equal(listening.length, 2);
  assert.equal(
    listening.map((note) => note.meaning).join(""),
    passage.listening,
  );
  assert(rows[2].notes.includes(listening[0]));
  assert(rows[3].notes.includes(listening[1]));
});
