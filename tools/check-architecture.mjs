import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { parse } from "acorn";
const walk = (dir) =>
  fs
    .readdirSync(dir, { withFileTypes: true })
    .flatMap((e) =>
      e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)],
    );
const files = walk("src").filter((p) => p.endsWith(".js")),
  graph = new Map();
for (const file of files) {
  const source = fs.readFileSync(file, "utf8"),
    tree = parse(source, { ecmaVersion: "latest", sourceType: "module" }),
    deps = [];
  const layer = file.split("/")[1];
  for (const node of tree.body) {
    if (!node.source) continue;
    const spec = node.source.value;
    if (spec === "virtual:audio-catalog") {
      assert(
        file === "src/infrastructure/audio/catalog.js",
        "Virtual audio belongs to its infrastructure adapter",
      );
      continue;
    }
    assert(spec.startsWith("."), `${file}: runtime package imports forbidden`);
    const target = path.normalize(path.join(path.dirname(file), spec));
    assert(fs.existsSync(target), `${file}: missing ${target}`);
    deps.push(target);
    const dest = target.split("/")[1];
    if (layer === "domain")
      assert(dest === "domain", `${file}: domain may only depend on domain`);
    if (layer === "shared")
      assert(
        dest === "shared",
        `${file}: shared UI may not depend on features`,
      );
    if (layer === "infrastructure")
      assert(
        !["app", "features"].includes(dest),
        `${file}: infrastructure cannot depend on app/features`,
      );
    if (layer === "features") {
      assert(dest !== "app", `${file}: feature cannot import app`);
      if (dest === "features")
        assert(
          target.split("/")[2] === file.split("/")[2],
          `${file}: cross-feature import must be composed by app`,
        );
    }
  }
  if (layer === "domain")
    assert(
      !/\b(?:window|document|localStorage|fetch|XMLHttpRequest)\b/.test(source),
      `${file}: pure domain violated`,
    );
  assert(
    !/root\.BETWEEN_|window\.BETWEEN_(?:UI|PLAYER|STORAGE|CATALOG|PROFILE|REVIEW|PRACTICE)/.test(
      source,
    ),
    `${file}: legacy global coupling`,
  );
  graph.set(
    file,
    deps.filter((d) => d.endsWith(".js")),
  );
}
const visited = new Set();
function visit(file, stack = []) {
  assert(
    !stack.includes(file),
    `Circular import: ${[...stack, file].join(" -> ")}`,
  );
  if (visited.has(file)) return;
  for (const dep of graph.get(file) || []) visit(dep, [...stack, file]);
  visited.add(file);
}
for (const file of files) visit(file);
fs.mkdirSync("qa/reports", { recursive: true });
fs.writeFileSync(
  "qa/reports/architecture-report.json",
  JSON.stringify(
    {
      modules: files.length,
      cycles: 0,
      checks: [
        "imports resolve",
        "no runtime package imports",
        "pure domain",
        "layer direction",
        "no cross-feature imports",
        "no legacy global coupling",
      ],
      dependencies: Object.fromEntries(graph),
    },
    null,
    2,
  ),
);
console.log(`Architecture passed: ${files.length} modules, no import cycles.`);
