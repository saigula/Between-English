import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const json = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const HEADER = fs
  .readFileSync("miniprogram/domain/session.js", "utf8")
  .split("\n")[0];

test("mini program shares the web domain logic verbatim", () => {
  assert.match(HEADER, /tools\/export-miniprogram\.mjs/);
  for (const name of ["session", "learning", "library", "commute"])
    assert.equal(
      fs.readFileSync(`miniprogram/domain/${name}.js`, "utf8"),
      `${HEADER}\n${fs.readFileSync(`src/domain/${name}.js`, "utf8")}`,
      `${name}.js is stale; run npm run export:miniprogram`,
    );
});

test("mini program content matches the curated data and fits the main package", async () => {
  const chapters = json("data/chapters.json");
  const { default: data } = await import("../../miniprogram/data/catalog.js");
  const { default: contents } = await import(
    "../../miniprogram/data/content/index.js"
  );
  assert.deepEqual(
    data.catalog.map((c) => [c.id, c.duration, c.paragraphCount]),
    chapters.map((c) => [c.id, c.duration, c.paragraphs.length]),
  );
  const timings = json("data/timings.json");
  for (const c of chapters) {
    assert.deepEqual(contents[c.id].paragraphs, c.paragraphs);
    assert.deepEqual(contents[c.id].timing.sentences, timings[c.id].sentences);
    assert.deepEqual(
      contents[c.id].meanings,
      json(`data/meanings/${c.id}.json`).paragraphs,
    );
  }
  const manifest = json("miniprogram/data/audio-manifest.json");
  assert.equal(manifest.files.length, chapters.length);
  const size = (dir) =>
    fs
      .readdirSync(dir, { withFileTypes: true })
      .reduce(
        (n, e) =>
          n +
          (e.isDirectory()
            ? size(`${dir}/${e.name}`)
            : fs.statSync(`${dir}/${e.name}`).size),
        0,
      );
  assert(size("miniprogram") < 2 * 1024 * 1024, "main package over 2 MB");
});

test("every mini program page is complete and shared logic runs on exported content", async () => {
  const app = json("miniprogram/app.json");
  for (const page of app.pages)
    for (const ext of ["js", "json", "wxml", "wxss"])
      assert(fs.existsSync(`miniprogram/${page}.${ext}`), `${page}.${ext}`);
  const { default: contents } = await import(
    "../../miniprogram/data/content/index.js"
  );
  const { default: data } = await import("../../miniprogram/data/catalog.js");
  const { toggleMark, activeSentence } = await import(
    "../../miniprogram/domain/learning.js"
  );
  const { emptySession } = await import("../../miniprogram/domain/session.js");
  const meta = data.catalog.find((c) => c.id === "c04-19");
  const chapter = { ...meta, ...contents["c04-19"] };
  const session = emptySession();
  const at = chapter.timing.sentences[3].start + 0.2;
  assert.equal(activeSentence(chapter, at), 3);
  assert.equal(toggleMark(session, chapter, at), true);
  assert.equal(session.marks.length, 1);
});
