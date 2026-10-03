import { pythonExecutable } from "./python.mjs";
import { context } from "esbuild";
import { execFileSync } from "node:child_process";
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
              "timings.json",
              "sources.json",
            ].map((name) => path.resolve("data", name)),
            path.resolve("assets/art/listening-portal.png"),
          ],
        }));
      },
    },
  ],
});
await ctx.watch();
const { port } = await ctx.serve({
  servedir: ".",
  host: "127.0.0.1",
  port: Number(process.env.PORT || 8000),
});
console.log(
  `Between development: http://127.0.0.1:${port}/index.dev.html (refresh after edits)`,
);
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, async () => {
    await ctx.dispose();
    process.exit(0);
  });
