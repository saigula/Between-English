import { pythonExecutable } from "./python.mjs";
import { context } from "esbuild";
import { execFileSync } from "node:child_process";
import { options } from "./bundle.mjs";
execFileSync(pythonExecutable, ["tools/build.py"], {
  stdio: "inherit",
});
const ctx = await context({
  ...options,
  outfile: "build/app.js",
  sourcemap: true,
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
