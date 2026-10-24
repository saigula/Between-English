// 把审核过的内容与纯领域逻辑导出到 miniprogram/，供微信开发者工具直接打开。
// 运行：npm run export:miniprogram。生成的文件不要手改，改源数据后重新导出。
// 音频不进小程序包（主包 2 MB 上限），只写清单；实际地址由 miniprogram/config.js 的 CDN 前缀拼出。
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";

const OUT = "miniprogram";
const HEADER =
  "// 由 tools/export-miniprogram.mjs 生成，请勿手改；改 data/ 或 src/domain/ 后重新导出。\n";
const json = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const write = (file, text) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
};
const module = (value) =>
  `${HEADER}export default ${JSON.stringify(value, null, 1)};\n`;

const chapters = json("data/chapters.json");
const collections = json("data/collections.json");
const timings = json("data/timings.json");
const editorial = json("data/learning-editorial.json");
const sources = json("data/sources.json");
const recordings = Object.fromEntries(sources.recordings.map((r) => [r.id, r]));

// 目录：只放元数据，正文按篇放进 content/，打开听读室时再 require。
const catalog = chapters.map((c) => ({
  id: c.id,
  number: c.number,
  title: c.title,
  titleZh: c.titleZh,
  description: c.description,
  collection: c.collection,
  duration: c.duration,
  difficulty: c.difficulty,
  tone: c.tone,
  topic: c.topic,
  paragraphCount: c.paragraphs.length,
  audio: path.basename(c.audio),
}));
write(
  `${OUT}/data/catalog.js`,
  module({
    collections: collections.map(
      ({ id, label, title, titleEn, description }) => ({
        id,
        label,
        title,
        titleEn,
        description,
      }),
    ),
    catalog,
  }),
);

for (const c of chapters) {
  const meanings = json(`data/meanings/${c.id}.json`).paragraphs;
  const timing = timings[c.id];
  const learning = editorial[c.id];
  write(
    `${OUT}/data/content/${c.id}.js`,
    module({
      id: c.id,
      paragraphs: c.paragraphs,
      meanings,
      timing: {
        paragraphs: timing.paragraphs,
        sentences: timing.sentences,
      },
      learning: {
        summary: learning.summary,
        groups: learning.groups.map((g, i) => ({
          ...g,
          start: timing.groups[i]?.start ?? null,
          end: timing.groups[i]?.end ?? null,
        })),
        passages: learning.passages.map(
          ({ paragraph, title, rationale, structure, listening, phrases }) => ({
            paragraph,
            title,
            rationale,
            structure,
            listening,
            phrases,
          }),
        ),
      },
    }),
  );
}

// 小程序不支持按变量 require，给每篇正文生成一个静态索引。
const ident = (id) => `c_${id.replace(/\W/g, "_")}`;
write(
  `${OUT}/data/content/index.js`,
  HEADER +
    chapters
      .map((c) => `import ${ident(c.id)} from "./${c.id}.js";\n`)
      .join("") +
    `export default {\n${chapters.map((c) => `  "${c.id}": ${ident(c.id)},\n`).join("")}};\n`,
);

// 音频清单：文件名、字节、哈希与字幕，供上传 CDN 与校验；不含地址本身。
const audio = chapters.map((c) => {
  const file = c.audio;
  const bytes = fs.readFileSync(file);
  const r = recordings[c.id];
  return {
    id: c.id,
    file: path.basename(file),
    subtitles: r?.subtitles ? path.basename(r.subtitles) : null,
    bytes: bytes.length,
    sha256: createHash("sha256").update(bytes).digest("hex"),
    duration: c.duration,
    reader: r?.reader || c.reader,
    licenseStatement: r?.licenseStatement || null,
    regionCaveat: r?.regionCaveat || null,
  };
});
write(
  `${OUT}/data/audio-manifest.json`,
  JSON.stringify(
    {
      note: "音频不随小程序包发布。把 assets/audio/listening 下列出的文件上传到 CDN，再在 miniprogram/config.js 填写 AUDIO_BASE。",
      totalBytes: audio.reduce((n, a) => n + a.bytes, 0),
      files: audio,
    },
    null,
    1,
  ) + "\n",
);

// 纯领域逻辑与 Web 版共用：原样复制，只加生成说明。
for (const name of ["session", "learning", "library", "commute"])
  write(
    `${OUT}/domain/${name}.js`,
    HEADER + fs.readFileSync(`src/domain/${name}.js`, "utf8"),
  );

const size = (dir) =>
  fs
    .readdirSync(dir, { withFileTypes: true })
    .reduce(
      (n, e) =>
        n +
        (e.isDirectory()
          ? size(path.join(dir, e.name))
          : fs.statSync(path.join(dir, e.name)).size),
      0,
    );
const total = size(OUT);
console.log(
  `Exported ${chapters.length} chapters to ${OUT}/ (${(total / 1024).toFixed(0)} KiB package, audio ${(audio.reduce((n, a) => n + a.bytes, 0) / 1e6).toFixed(1)} MB on CDN).`,
);
if (total > 2 * 1024 * 1024)
  throw Error(
    "miniprogram/ exceeds the 2 MB main-package limit; move content into subpackages",
  );
