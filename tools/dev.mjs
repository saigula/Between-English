import { pythonExecutable } from "./python.mjs";
import { context } from "esbuild";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { options } from "./bundle.mjs";
execFileSync(pythonExecutable, ["tools/build.py"], {
  stdio: "inherit",
});
const ctx = await context({
  ...options,
  outfile: "build/app.js",
  sourcemap: true,
  plugins: [
    {
      name: "curated-content",
      setup(build) {
        build.onStart(() => {
          execFileSync(pythonExecutable, ["tools/build.py", "--content-only"], {
            stdio: "inherit",
          });
        });
        build.onLoad({ filter: /content-manifest\.json$/ }, async (args) => ({
          contents: await readFile(args.path, "utf8"),
          loader: "json",
          watchFiles: [
            ...[
              "chapters.json",
              "collections.json",
              "dictionary.json",
              "learning-editorial.json",
              "study-explanations.json",
              "timings.json",
              "word-timings.json",
              "sources.json",
            ].map((name) => path.resolve("data", name)),
            path.resolve("tools/study_guides.py"),
            path.resolve("tools/study-patterns.mjs"),
            ...["maple-mist.webp", "rain-window.webp"].map((name) =>
              path.resolve("assets/art", name),
            ),
          ],
        }));
      },
    },
  ],
});
await ctx.watch();
const server = spawn(
  pythonExecutable,
  ["tools/serve.py", ".", "--port", String(Number(process.env.PORT || 8000))],
  {
    stdio: ["ignore", "pipe", "inherit"],
  },
);
server.once("error", (error) => {
  console.error(error);
  process.exit(1);
});
server.once("exit", (code, signal) => {
  if (!signal) process.exit(code ?? 1);
});
const [output] = await once(server.stdout, "data");
const port = Number(output.toString().trim());
console.log(
  `Between development: http://127.0.0.1:${port}/index.dev.html (refresh after edits)`,
);
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, async () => {
    server.kill(signal);
    await ctx.dispose();
    process.exit(0);
  });
