import { audioPlugin } from "./audio-plugin.mjs";
import { build } from "esbuild";
import { mkdir, writeFile } from "node:fs/promises";
export const options = {
  entryPoints: ["src/main.js"],
  bundle: true,
  plugins: [audioPlugin],
  format: "iife",
  platform: "browser",
  target: ["es2022"],
  loader: { ".mp3": "dataurl" },
  charset: "utf8",
  legalComments: "none",
  metafile: true,
};
if (process.argv[1]?.endsWith("bundle.mjs")) {
  await mkdir("build", { recursive: true });
  const result = await build({
    ...options,
    outfile: "build/app.js",
    sourcemap: "external",
  });
  await writeFile(
    "build/metafile.json",
    JSON.stringify(result.metafile, null, 2),
  );
}
