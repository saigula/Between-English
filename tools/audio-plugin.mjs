import fs from "node:fs/promises";
import path from "node:path";
// The manifests and original MP3s are authoritative. No checked-in Base64 copies.
export const audioPlugin = {
  name: "prebuilt-audio",
  setup(build) {
    build.onResolve({ filter: /^virtual:audio-catalog$/ }, () => ({
      path: "catalog",
      namespace: "prebuilt-audio",
    }));
    build.onLoad({ filter: /.*/, namespace: "prebuilt-audio" }, async () => {
      const manifests = [
        "data/audio-base-manifest.json",
        "data/audio-extra-manifest.json",
      ];
      const rows = Object.assign(
        {},
        ...(await Promise.all(
          manifests.map(async (p) => JSON.parse(await fs.readFile(p, "utf8"))),
        )),
      );
      const ids = Object.keys(rows);
      return {
        loader: "js",
        resolveDir: process.cwd(),
        watchFiles: manifests.map((p) => path.resolve(p)),
        contents:
          ids
            .map(
              (id, i) =>
                `import clip${i} from ${JSON.stringify("./assets/audio/" + id + ".mp3")};`,
            )
            .join("\n") +
          `\nconst metadata=${JSON.stringify(rows)};const clips={${ids.map((id, i) => `${JSON.stringify(id)}:clip${i}`).join(",")}};export default Object.fromEntries(Object.entries(metadata).map(([id,meta])=>[id,{...meta,src:clips[id]}]));`,
      };
    });
  },
};
