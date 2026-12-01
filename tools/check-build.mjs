import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createHash } from "node:crypto";

const json = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const hash = (file) =>
  createHash("sha256").update(fs.readFileSync(file)).digest("hex");
const bytes = (file) => fs.statSync(file).size;
const manifest = json("build/content-manifest.json");
const assets = json("build/asset-manifest.json");
const metafile = json("build/metafile.json");
const artwork = json("build/art-manifest.json");
const chapters = json("data/chapters.json");
const editorial = json("data/learning-editorial.json");
const timings = json("data/timings.json");
assert.equal(manifest.version, 1);
assert.deepEqual(manifest.collections, json("data/collections.json"));
assert.deepEqual(
  manifest.legacyCatalog,
  json("data/legacy-chapter-bounds.json").chapters,
);
assert.equal(artwork.version, 2);
assert.match(
  artwork.publishedPath,
  /^build\/art\/listening-portal\.[a-f0-9]{16}\.webp$/,
);
assert.equal(artwork.sourcePath, "assets/art/listening-portal.png");
assert.equal(artwork.sourceSha256, hash(artwork.sourcePath));
assert.equal(artwork.publishedSha256, hash(artwork.publishedPath));
assert(
  artwork.publishedPath.endsWith(
    `.${artwork.publishedSha256.slice(0, 16)}.webp`,
  ),
);
assert.equal(artwork.sourceBytes, bytes(artwork.sourcePath));
assert.equal(artwork.publishedBytes, bytes(artwork.publishedPath));
assert(artwork.pixelEquality, "Artwork must preserve source RGBA pixels");
assert.match(artwork.rgbaSha256, /^[a-f0-9]{64}$/);
const sourceImage = fs.readFileSync(artwork.sourcePath);
assert.deepEqual(artwork.dimensions, [
  sourceImage.readUInt32BE(16),
  sourceImage.readUInt32BE(20),
]);
assert.equal(artwork.resize, "lanczos");
assert.deepEqual(
  artwork.variants.map((variant) => variant.width),
  [480, 800, 1200],
);
for (const variant of artwork.variants) {
  assert.match(
    variant.path,
    new RegExp(
      `^build/art/listening-portal-${variant.width}\\.[a-f0-9]{16}\\.webp$`,
    ),
  );
  assert.equal(variant.sha256, hash(variant.path));
  assert(variant.path.endsWith(`.${variant.sha256.slice(0, 16)}.webp`));
  assert.equal(variant.bytes, bytes(variant.path));
  assert.equal(
    variant.height,
    Math.round((variant.width * artwork.dimensions[1]) / artwork.dimensions[0]),
  );
  assert(
    variant.resizedPixelEquality,
    "Responsive artwork must match reference resized pixels",
  );
  assert.match(variant.rgbaSha256, /^[a-f0-9]{64}$/);
  assert(
    variant.bytes <= { 480: 204800, 800: 563200, 1200: 1228800 }[variant.width],
    "Responsive artwork exceeded its size budget",
  );
}
assert.deepEqual(manifest.art, {
  src: artwork.variants[1].path,
  srcset: artwork.variants
    .map((variant) => `${variant.path} ${variant.width}w`)
    .join(", "),
  width: artwork.dimensions[0],
  height: artwork.dimensions[1],
});
const desktopArtwork = {
  "library-cover": manifest.libraryCover,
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
  assert.deepEqual(payload, {
    id: chapter.id,
    paragraphs,
    meanings: json(`data/meanings/${chapter.id}.json`).paragraphs,
    meaningSource: {
      kind: "project-paragraph-meaning",
      textSha256: timings[chapter.id].textSha256,
    },
    timing: timings[chapter.id],
    learning: {
      ...editorial[chapter.id],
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
  "build/content-manifest.json",
  "build/asset-manifest.json",
  "build/art-manifest.json",
  "build/release-files.json",
  artwork.publishedPath,
  ...artwork.variants.map((variant) => variant.path),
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
  startupCodeBytes,
  portalFullImageBytes: bytes(artwork.publishedPath),
  portalResponsiveImages: artwork.variants.map(({ width, bytes, path }) => ({
    width,
    bytes,
    path,
  })),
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
      artwork,
      summary,
    },
    null,
    2,
  ) + "\n",
);
console.log(
  `Build passed: ${summary.entryBytes} B entry, ${summary.startupCodeBytes} B startup code, ${release.length} portable files.`,
);
