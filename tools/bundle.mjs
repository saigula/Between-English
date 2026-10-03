import { build } from "esbuild";
import { mkdir, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
export const options = {
  entryPoints: ["src/main.js"],
  bundle: true,
  format: "iife",
  platform: "browser",
  target: ["es2022"],
  charset: "utf8",
  legalComments: "none",
  metafile: true,
};
if (process.argv[1]?.endsWith("bundle.mjs")) {
  await mkdir("build", { recursive: true });
  const result = await build({
    ...options,
    outfile: "build/app.js",
    minify: true,
    write: false,
  });
  const assets = { version: 1 };
  for (const output of result.outputFiles) {
    const extension = output.path.endsWith(".css") ? "css" : "js";
    const digest = createHash("sha256")
      .update(output.contents)
      .digest("hex")
      .slice(0, 16);
    const path = `build/app.${digest}.${extension}`;
    await writeFile(path, output.contents);
    await writeFile(`build/app.${extension}`, output.contents);
    assets[extension === "js" ? "script" : "style"] = path;
  }
  await writeFile(
    "build/asset-manifest.json",
    JSON.stringify(assets, null, 2) + "\n",
  );
  await writeFile(
    "build/metafile.json",
    JSON.stringify(result.metafile, null, 2),
  );
}
