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
function importSources(node) {
  if (!node || typeof node !== "object") return [];
  const own =
    node.type === "ImportDeclaration" ||
    node.type === "ExportAllDeclaration" ||
    node.type === "ExportNamedDeclaration" ||
    node.type === "ImportExpression"
      ? node.source
      : null;
  return [...(own ? [own] : []), ...Object.values(node).flatMap(importSources)];
}
function checkImport(file, spec) {
  assert(
    typeof spec === "string" && spec.startsWith("."),
    `${file}: imports must use literal relative paths`,
  );
  const target = path.normalize(path.join(path.dirname(file), spec));
  assert(fs.existsSync(target), `${file}: missing ${target}`);
  const layer = file.split("/")[1];
  const dest = target.startsWith("src/") ? target.split("/")[1] : null;
  if (["domain", "shared"].includes(layer))
    assert(dest === layer, `${file}: ${layer} may only depend on ${layer}`);
  if (layer === "app")
    assert(
      ["app", "features", "infrastructure", "domain", "shared"].includes(dest),
      `${file}: content and platform access must go through infrastructure`,
    );
  if (layer === "infrastructure")
    assert(
      ["infrastructure", "domain"].includes(dest) ||
        target.startsWith("data/") ||
        target.startsWith("assets/") ||
        target === "build/content-manifest.json",
      `${file}: infrastructure may depend on domain, local content and its generated manifest only`,
    );
  if (layer === "features") {
    assert(
      ["domain", "shared", "features"].includes(dest),
      `${file}: features may depend on domain, shared and their own feature only`,
    );
    if (dest === "features")
      assert(
        target.split("/")[2] === file.split("/")[2],
        `${file}: cross-feature import must be composed by app`,
      );
  }
  return target;
}
// Keep nested dynamic imports and re-exports subject to the same boundaries.
const importProbe = parse(
  'import "./a.js"; export { value } from "./b.js"; async function load(){ return import("./c.js") }',
  { ecmaVersion: "latest", sourceType: "module" },
);
assert.deepEqual(
  importSources(importProbe).map((n) => n.value),
  ["./a.js", "./b.js", "./c.js"],
);
const dynamicProbe = parse("async function load(name){ return import(name) }", {
  ecmaVersion: "latest",
  sourceType: "module",
});
assert.throws(() =>
  checkImport("src/app/bootstrap.js", importSources(dynamicProbe)[0].value),
);
for (const [file, spec] of [
  ["src/features/room/views.js", "../../infrastructure/player.js"],
  ["src/features/room/views.js", "../notebook/views.js"],
  ["src/infrastructure/storage.js", "../shared/ui.js"],
  ["src/infrastructure/storage.js", "../../build/app.js"],
  ["src/shared/ui.js", "../domain/session.js"],
  ["src/domain/session.js", "../infrastructure/storage.js"],
])
  assert.throws(() => checkImport(file, spec));
for (const file of files) {
  const source = fs.readFileSync(file, "utf8"),
    tree = parse(source, { ecmaVersion: "latest", sourceType: "module" }),
    deps = [];
  const layer = file.split("/")[1];
  for (const node of importSources(tree))
    deps.push(checkImport(file, node.type === "Literal" ? node.value : null));
  if (layer === "domain")
    assert(
      !/\b(?:window|document|localStorage|fetch|XMLHttpRequest|Date)\b/.test(
        source,
      ),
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
const reachable = new Set();
function mark(file) {
  if (reachable.has(file)) return;
  reachable.add(file);
  for (const dep of graph.get(file) || []) mark(dep);
}
mark("src/main.js");
for (const file of files)
  assert(reachable.has(file), `Unreachable source module: ${file}`);
for (const old of [
  "data/content.json",
  "src/features/assessment",
  "src/features/practice",
  "src/domain/recommendation.js",
  "tools/audio-plugin.mjs",
])
  assert(!fs.existsSync(old), `Legacy entry remains: ${old}`);
const emittedActions = new Set();
for (const file of files) {
  const source = fs.readFileSync(file, "utf8");
  for (const [, name] of source.matchAll(/data-action="([a-z0-9-]+)"/g))
    emittedActions.add(name);
  for (const [, name] of source.matchAll(/\baction\(\s*["']([a-z0-9-]+)["']/g))
    emittedActions.add(name);
}
const bootSource = fs.readFileSync("src/app/bootstrap.js", "utf8");
const handledActions = new Set(["word", "seek-sentence"]);
for (const [, name] of bootSource.matchAll(/act === "([a-z0-9-]+)"/g))
  handledActions.add(name);
const unhandledActions = [...emittedActions].filter(
  (name) => !handledActions.has(name),
);
assert.deepEqual(
  unhandledActions,
  [],
  `Unhandled data-action in views: ${unhandledActions.join(", ")}`,
);
fs.mkdirSync("qa/reports", { recursive: true });
fs.writeFileSync(
  "qa/reports/architecture-report.json",
  JSON.stringify(
    {
      modules: files.length,
      cycles: 0,
      actionsVerified: emittedActions.size,
      checks: [
        "imports resolve",
        "no runtime package imports",
        "pure domain",
        "layer direction",
        "no cross-feature imports",
        "literal dynamic imports and re-exports respect boundaries",
        "no legacy global coupling",
        "all source modules reachable",
        "no legacy curriculum entries",
        "all static data-actions have handlers",
      ],
      dependencies: Object.fromEntries(graph),
    },
    null,
    2,
  ),
);
console.log(
  `Architecture passed: ${files.length} modules, ${emittedActions.size} actions verified, no import cycles.`,
);
