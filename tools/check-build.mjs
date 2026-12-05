import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createHash } from "node:crypto";
import {
  validRecitation,
  validStudyPoints,
} from "../src/domain/study-guide.js";
import { PATTERNS } from "./study-patterns.mjs";
import { validateChapterWordTimings } from "../src/domain/word-timings.js";

const json = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const hash = (file) =>
  createHash("sha256").update(fs.readFileSync(file)).digest("hex");
const bytes = (file) => fs.statSync(file).size;
const manifest = json("build/content-manifest.json");
const assets = json("build/asset-manifest.json");
const metafile = json("build/metafile.json");
const chapters = json("data/chapters.json");
const editorial = json("data/learning-editorial.json");
const detailedStudy = json("data/study-explanations.json");
const timings = json("data/timings.json");
const wordFile = "data/word-timings.json";
const wordTimings = fs.existsSync(wordFile) ? json(wordFile) : {};
assert(
  wordTimings && typeof wordTimings === "object" && !Array.isArray(wordTimings),
);
for (const [id, entry] of Object.entries(wordTimings)) {
  assert(
    validateChapterWordTimings(entry, timings[id]),
    `${id}: invalid or stale word timings`,
  );
}
assert.equal(manifest.version, 1);
assert.deepEqual(manifest.collections, json("data/collections.json"));
assert.deepEqual(
  manifest.legacyCatalog,
  json("data/legacy-chapter-bounds.json").chapters,
);
const desktopArtwork = {
  "maple-mist": manifest.desktopBackdrops.light,
  "rain-window": manifest.desktopBackdrops.dark,
};
for (const [name, artwork] of Object.entries(desktopArtwork)) {
  const digest = hash(`assets/art/${name}.webp`);
  assert.equal(artwork.path, `build/art/${name}.${digest.slice(0, 16)}.webp`);
  assert.equal(artwork.sha256, digest);
  assert.equal(hash(artwork.path), digest);
  assert.equal(bytes(artwork.path), artwork.bytes);
  assert(artwork.bytes <= 180 * 1024, `${name} exceeded 180 KiB`);
}
assert.equal(manifest.catalog.length, chapters.length);
assert.deepEqual(
  Object.keys(manifest.chapters),
  chapters.map((c) => c.id),
);

function load(spec) {
  assert.match(spec.path, /^build\/content\/[a-z0-9-]+\.[a-f0-9]{16}\.js$/);
  const digest = hash(spec.path).slice(0, 16);
  assert(spec.path.endsWith(`.${digest}.js`), "Stale content filename");
  assert(spec.key.endsWith(`:${digest}`), "Stale content registration key");
  const context = vm.createContext({
    document: { currentScript: { src: `file:///${spec.path}` } },
  });
  vm.runInContext(fs.readFileSync(spec.path, "utf8"), context);
  assert.deepEqual(Object.keys(context.__betweenContent), [spec.key]);
  return JSON.parse(JSON.stringify(context.__betweenContent[spec.key]));
}

for (const [i, chapter] of chapters.entries()) {
  const { paragraphs, ...metadata } = chapter;
  metadata.paragraphCount = paragraphs.length;
  metadata.sentenceCount = timings[chapter.id].sentences.length;
  metadata.textSha256 = timings[chapter.id].textSha256;
  if (i === 0) metadata.preview = paragraphs[0];
  assert.deepEqual(manifest.catalog[i], metadata);
  const payload = load(manifest.chapters[chapter.id]);
  const guide = payload.learning.guide;
  const timing = timings[chapter.id];
  const meanings = json(`data/meanings/${chapter.id}.json`).paragraphs;
  assert(
    validStudyPoints(guide.points, paragraphs, meanings, chapter.difficulty),
    `${chapter.id}: invalid study points`,
  );
  for (const point of guide.points.filter((item) => item.transfer)) {
    assert(
      PATTERNS.some(
        (pattern) =>
          pattern.regex.test(point.example) &&
          pattern.examples.some(
            ({ en, zh }) =>
              en === point.transfer.en && zh === point.transfer.zh,
          ),
      ),
      `${chapter.id}: example outside the original teaching material`,
    );
  }
  const closeReadings = guide.points.filter((item) => item.kind === "close");
  assert.equal(closeReadings.length, (detailedStudy[chapter.id] || []).length);
  for (const note of detailedStudy[chapter.id] || []) {
    assert(
      closeReadings.some((item) =>
        Object.keys(note).every((key) => item[key] === note[key]),
      ),
      `${chapter.id}: omitted authored explanation`,
    );
  }
  assert(
    guide.contexts.length <= 3 &&
      guide.contexts.every((id) =>
        editorial[chapter.id].contexts.some((entry) => entry.id === id),
      ),
  );
  assert(
    validRecitation(guide.recitation, paragraphs, timing),
    `${chapter.id}: invalid recitation coverage`,
  );
  const sentenceEnds = new Map();
  for (const sentence of timing.sentences) {
    const { paragraph, text } = sentence;
    const start = paragraphs[paragraph].indexOf(
      text,
      sentenceEnds.get(paragraph) || 0,
    );
    assert(
      start >= 0,
      `${chapter.id}: overlapping or out-of-order sentence text`,
    );
    sentenceEnds.set(paragraph, start + text.length);
  }
  assert.deepEqual(payload, {
    id: chapter.id,
    paragraphs,
    meanings,
    meaningSource: {
      kind: "project-paragraph-meaning",
      textSha256: timings[chapter.id].textSha256,
    },
    timing: timings[chapter.id],
    ...(Object.hasOwn(wordTimings, chapter.id)
      ? { wordTiming: wordTimings[chapter.id] }
      : {}),
    learning: {
      ...editorial[chapter.id],
      guide,
      groups: editorial[chapter.id].groups.map((group, index) => ({
        ...group,
        start: timings[chapter.id].groups[index].start,
        end: timings[chapter.id].groups[index].end,
        review: timings[chapter.id].groupReviews[index],
      })),
      passages: editorial[chapter.id].passages.map((passage) => ({
        ...passage,
        ...timings[chapter.id].paragraphs[passage.paragraph],
        review: {
          ...timings[chapter.id].paragraphReviews[passage.paragraph],
          audioSha256: timings[chapter.id].audioSha256,
          textSha256: timings[chapter.id].textSha256,
        },
      })),
    },
  });
}
const mergedDictionary = {};
for (const [letter, spec] of Object.entries(manifest.dictionaryShards)) {
  assert.match(letter, /^[a-z]$/);
  const shard = load(spec);
  for (const [k, v] of Object.entries(shard)) {
    assert.equal(k[0], letter, `Word ${k} in wrong dictionary shard ${letter}`);
    mergedDictionary[k] = v;
  }
}
assert.deepEqual(mergedDictionary, json("data/dictionary.json"));

for (const [key, extension] of [
  ["script", "js"],
  ["style", "css"],
]) {
  const file = assets[key];
  assert.match(file, new RegExp(`^build/app\\.[a-f0-9]{16}\\.${extension}$`));
  assert(file.endsWith(`.${hash(file).slice(0, 16)}.${extension}`));
  assert(fs.readFileSync("index.html", "utf8").includes(file));
}
assert(bytes("index.html") <= 4096, "HTML entry exceeded 4 KiB budget");
assert.equal(
  assets.fonts.length,
  2,
  "Portable release needs both font subsets",
);
const styles = fs.readFileSync(assets.style, "utf8");
for (const font of assets.fonts) {
  assert.match(
    font,
    /^build\/fonts\/between-serif-(?:latin|headings)-[A-Z0-9]+\.woff2$/,
  );
  assert(
    styles.includes(path.posix.relative("build", font)),
    `Missing CSS reference for ${font}`,
  );
  assert.equal(fs.readFileSync(font).subarray(0, 4).toString(), "wOF2");
}
const startupScriptBytes = bytes(assets.script);
const catalogIndexBytes =
  metafile.outputs["build/app.js"].inputs["build/content-manifest.json"]
    .bytesInOutput;
const startupApplicationBytes = startupScriptBytes - catalogIndexBytes;
const startupCodeBytes =
  bytes("index.html") + startupScriptBytes + bytes(assets.style);
assert(
  startupApplicationBytes <= 160 * 1024,
  "Startup application JS exceeded 160 KiB budget",
);
assert(bytes(assets.style) <= 140 * 1024, "CSS exceeded 140 KiB budget");
assert(startupCodeBytes <= 400 * 1024, "Startup exceeded 400 KiB budget");
const inputs = Object.keys(metafile.inputs);
assert(
  !inputs.some((file) => file.startsWith("data/") || file.endsWith(".png")),
  "Curated payload or artwork was bundled into startup JS",
);
assert(!fs.readFileSync(assets.script, "utf8").includes("data:image/"));

const release = json("build/release-files.json");
const releaseDir = process.argv[2] || "dist";
const subtitles = manifest.catalog.map((chapter) =>
  chapter.audio.replace(/\.mp3$/, ".srt"),
);
const walk = (folder) =>
  fs.readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(folder, entry.name);
    return entry.isDirectory() ? walk(file) : [file];
  });
const expectedFiles = [
  "index.html",
  assets.script,
  assets.style,
  ...assets.fonts,
  "build/content-manifest.json",
  "build/asset-manifest.json",
  "build/release-files.json",
  ...Object.values(desktopArtwork).map((artwork) => artwork.path),
  ...Object.values(manifest.dictionaryShards).map((spec) => spec.path),
  "data/sources.json",
  "docs/CONTENT.md",
  "LICENSE",
  ...Object.values(manifest.chapters).map((spec) => spec.path),
  ...manifest.catalog.map((chapter) => chapter.audio),
  ...subtitles,
  ...walk("docs/licenses").filter((file) => !file.endsWith(".DS_Store")),
];
assert.deepEqual(
  [...release].sort(),
  [...new Set(expectedFiles)].sort(),
  "Release allowlist must contain only current runtime content and provenance",
);
assert.deepEqual(
  walk(releaseDir)
    .map((file) => path.relative(releaseDir, file).split(path.sep).join("/"))
    .sort(),
  [...release].sort(),
  "Portable release contains stale or unlisted files",
);
for (const file of release) {
  assert(!file.startsWith("src/") && !file.startsWith("tests/"));
  assert.equal(
    hash(file),
    hash(path.join(releaseDir, file)),
    `Release copy changed: ${file}`,
  );
}
const summary = {
  entryBytes: bytes("index.html"),
  startupScriptBytes,
  catalogIndexBytes,
  startupApplicationBytes,
  stylesheetBytes: bytes(assets.style),
  fontBytes: Object.fromEntries(
    assets.fonts.map((file) => [file, bytes(file)]),
  ),
  startupCodeBytes,
  alignedWordTimingChapters: Object.keys(wordTimings).length,
  alignedWordTimingSentences: Object.values(wordTimings).reduce(
    (total, entry) =>
      total + entry.sentences.filter((words) => words.length).length,
    0,
  ),
  dictionaryShards: Object.keys(manifest.dictionaryShards).length,
  dictionaryBytes: Object.values(manifest.dictionaryShards).reduce(
    (total, spec) => total + bytes(spec.path),
    0,
  ),
  chapterChunksBytes: Object.values(manifest.chapters).reduce(
    (total, spec) => total + bytes(spec.path),
    0,
  ),
  audioBytes: manifest.catalog.reduce((total, c) => total + bytes(c.audio), 0),
  subtitleBytes: subtitles.reduce((total, file) => total + bytes(file), 0),
  publicationBytes: release.reduce((total, file) => total + bytes(file), 0),
};
fs.mkdirSync("qa/reports", { recursive: true });
fs.writeFileSync(
  "qa/reports/build-report.json",
  JSON.stringify(
    {
      version: 1,
      chapters: chapters.length,
      contentHashesVerified:
        chapters.length + Object.keys(manifest.dictionaryShards).length,
      portableFilesVerified: release.length,
      budgets: {
        htmlBytes: 4096,
        startupApplicationBytes: 160 * 1024,
        startupCodeBytes: 400 * 1024,
        stylesheetBytes: 140 * 1024,
      },
      artwork: desktopArtwork,
      summary,
    },
    null,
    2,
  ) + "\n",
);
console.log(
  `Build passed: ${summary.entryBytes} B entry, ${summary.startupCodeBytes} B startup code, ${release.length} portable files.`,
);
