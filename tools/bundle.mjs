import { build } from "esbuild";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";

const compactManifestPlugin = {
  name: "compact-manifest",
  setup(b) {
    b.onLoad({ filter: /build\/content-manifest\.json$/ }, async (args) => {
      const m = JSON.parse(await readFile(args.path, "utf8"));
      const pool = [];
      const intern = (v) => {
        let i = pool.indexOf(v);
        if (i < 0) {
          i = pool.length;
          pool.push(v);
        }
        return i;
      };
      const rows = m.catalog.map((c) => {
        const audioOk = c.audio === `assets/audio/listening/${c.id}.mp3`;
        const row = [
          c.id,
          c.number,
          c.title,
          c.titleZh,
          c.description,
          intern(c.collection),
          c.duration,
          audioOk ? "" : c.audio,
          intern(c.reader),
          intern(c.tone),
          intern(c.topic),
          intern(c.difficulty),
          c.difficultyNote,
          c.paragraphCount,
          c.sentenceCount,
          c.textSha256,
        ];
        if (c.preview !== undefined) row.push(c.preview);
        return row;
      });
      const digests = Object.fromEntries(
        Object.entries(m.chapters).map(([id, spec]) => [
          id,
          spec.key.slice(`chapter:${id}:`.length),
        ]),
      );
      const dictDigests = Object.fromEntries(
        Object.entries(m.dictionaryShards || {}).map(([letter, spec]) => [
          letter,
          spec.key.slice(`dict:${letter}:`.length),
        ]),
      );
      const rest = {
        version: m.version,
        legacyCatalog: m.legacyCatalog,
        collections: m.collections,
        desktopBackdrops: m.desktopBackdrops,
      };
      const contents = `const P=${JSON.stringify(pool)};
const R=${JSON.stringify(rows)};
const D=${JSON.stringify(digests)};
const DS=${JSON.stringify(dictDigests)};
const M=${JSON.stringify(rest)};
M.catalog=R.map(r=>{const c={id:r[0],number:r[1],title:r[2],titleZh:r[3],description:r[4],collection:P[r[5]],duration:r[6],audio:r[7]||"assets/audio/listening/"+r[0]+".mp3",reader:P[r[8]],tone:P[r[9]],topic:P[r[10]],difficulty:P[r[11]],difficultyNote:r[12],paragraphCount:r[13],sentenceCount:r[14],textSha256:r[15]};if(r.length>16)c.preview=r[16];return c;});
M.chapters=Object.fromEntries(Object.entries(D).map(([id,d])=>[id,{path:"build/content/"+id+"."+d+".js",key:"chapter:"+id+":"+d}]));
M.dictionaryShards=Object.fromEntries(Object.entries(DS).map(([k,d])=>[k,{path:"build/content/dict-"+k+"."+d+".js",key:"dict:"+k+":"+d}]));
export default M;`;
      return { contents, loader: "js" };
    });
  },
};

export const options = {
  entryPoints: ["src/main.js"],
  bundle: true,
  format: "iife",
  platform: "browser",
  target: ["es2022"],
  charset: "utf8",
  legalComments: "none",
  metafile: true,
  loader: { ".woff2": "file" },
  assetNames: "fonts/[name]-[hash]",
  plugins: [compactManifestPlugin],
};
if (process.argv[1]?.endsWith("bundle.mjs")) {
  await mkdir("build", { recursive: true });
  const result = await build({
    ...options,
    outfile: "build/app.js",
    minify: true,
    write: false,
  });
  const assets = { version: 1, fonts: [] };
  for (const output of result.outputFiles) {
    if (output.path.endsWith(".woff2")) {
      await mkdir(path.dirname(output.path), { recursive: true });
      await writeFile(output.path, output.contents);
      assets.fonts.push(
        path.relative(process.cwd(), output.path).split(path.sep).join("/"),
      );
      continue;
    }
    const extension = output.path.endsWith(".css") ? "css" : "js";
    const digest = createHash("sha256")
      .update(output.contents)
      .digest("hex")
      .slice(0, 16);
    const filename = `build/app.${digest}.${extension}`;
    await writeFile(filename, output.contents);
    await writeFile(`build/app.${extension}`, output.contents);
    assets[extension === "js" ? "script" : "style"] = filename;
  }
  assets.fonts.sort();
  await writeFile(
    "build/asset-manifest.json",
    JSON.stringify(assets, null, 2) + "\n",
  );
  await writeFile(
    "build/metafile.json",
    JSON.stringify(result.metafile, null, 2),
  );
}
