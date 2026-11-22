import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import path from "node:path";
import assert from "node:assert/strict";
import { build } from "esbuild";

const root = fileURLToPath(new URL("../", import.meta.url));
const web = path.join(root, "mobile/www");
const manifest = JSON.parse(
  await readFile(path.join(root, "build/content-manifest.json"), "utf8"),
);
assert(
  manifest.catalog.length > 0,
  "Build the Web release first: npm run verify",
);
await rm(web, { recursive: true, force: true });
await cp(path.join(root, "dist"), web, { recursive: true });
await build({
  entryPoints: [path.join(root, "mobile/bootstrap.js")],
  outfile: path.join(web, "native.js"),
  bundle: true,
  format: "iife",
  target: ["chrome109", "safari15"],
  minify: true,
});
const html = await readFile(path.join(web, "index.html"), "utf8");
await writeFile(
  path.join(web, "index.html"),
  // Let the native window consume status bar/cutout insets around the Web layout.
  html
    .replace(", viewport-fit=cover", "")
    .replace("</head>", '<script src="native.js"></script></head>'),
);
const audio = [];
for (const chapter of manifest.catalog) {
  const bytes = await readFile(path.join(web, chapter.audio));
  audio.push({
    id: chapter.id,
    path: chapter.audio,
    bytes: bytes.length,
    sha256: createHash("sha256").update(bytes).digest("hex"),
  });
}
await mkdir(path.join(root, "mobile/artifacts"), { recursive: true });
await writeFile(
  path.join(root, "mobile/artifacts/bundled-content.json"),
  JSON.stringify(
    {
      chapters: audio.length,
      audioBytes: audio.reduce((n, file) => n + file.bytes, 0),
      networkAudio: false,
      files: audio,
    },
    null,
    2,
  ) + "\n",
);
console.log(
  `Mobile offline assets prepared: ${audio.length} bundled recordings.`,
);
