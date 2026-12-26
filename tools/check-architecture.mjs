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
const appSources = files
  .filter((file) => file.startsWith("src/app/"))
  .map((file) => fs.readFileSync(file, "utf8"))
  .join("\n");
const handledActions = new Set(["word"]);
for (const [, name] of appSources.matchAll(/act === "([a-z0-9-]+)"/g))
  handledActions.add(name);
const unhandledActions = [...emittedActions].filter(
  (name) => !handledActions.has(name),
);
assert.deepEqual(
  unhandledActions,
  [],
  `Unhandled data-action in views: ${unhandledActions.join(", ")}`,
);
// Check source before esbuild's minification and color rewrites.
const tokenFile = "src/styles/tokens.css";
const cssFiles = walk("src/styles").filter((file) => file.endsWith(".css"));
const documents = walk("src").filter((file) => file.endsWith(".html"));
const declarations = (css) =>
  Array.from(
    css
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .matchAll(/(?:^|[;{])\s*([a-z-][\w-]*)\s*:\s*([^;{}]+)(?=[;}])/gi),
    ([, name, value]) => [name, value.trim()],
  );
const colorLiteral =
  /(?:#|%23)(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{4}|[0-9a-f]{3})(?![0-9a-z_-])|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|device-cmyk)\s*\(/i;
const colorKeywords =
  /\b(?:aliceblue|antiquewhite|aqua|aquamarine|azure|beige|bisque|black|blanchedalmond|blue|blueviolet|brown|burlywood|cadetblue|chartreuse|chocolate|coral|cornflowerblue|cornsilk|crimson|cyan|darkblue|darkcyan|darkgoldenrod|darkgr[ae]y|darkgreen|darkkhaki|darkmagenta|darkolivegreen|darkorange|darkorchid|darkred|darksalmon|darkseagreen|darkslateblue|darkslategr[ae]y|darkturquoise|darkviolet|deeppink|deepskyblue|dimgr[ae]y|dodgerblue|firebrick|floralwhite|forestgreen|fuchsia|gainsboro|ghostwhite|gold|goldenrod|gr[ae]y|green|greenyellow|honeydew|hotpink|indianred|indigo|ivory|khaki|lavender|lavenderblush|lawngreen|lemonchiffon|lightblue|lightcoral|lightcyan|lightgoldenrodyellow|lightgr[ae]y|lightgreen|lightpink|lightsalmon|lightseagreen|lightskyblue|lightslategr[ae]y|lightsteelblue|lightyellow|lime|limegreen|linen|magenta|maroon|mediumaquamarine|mediumblue|mediumorchid|mediumpurple|mediumseagreen|mediumslateblue|mediumspringgreen|mediumturquoise|mediumvioletred|midnightblue|mintcream|mistyrose|moccasin|navajowhite|navy|oldlace|olive|olivedrab|orange|orangered|orchid|palegoldenrod|palegreen|paleturquoise|palevioletred|papayawhip|peachpuff|peru|pink|plum|powderblue|purple|rebeccapurple|red|rosybrown|royalblue|saddlebrown|salmon|sandybrown|seagreen|seashell|sienna|silver|skyblue|slateblue|slategr[ae]y|snow|springgreen|steelblue|tan|teal|thistle|tomato|turquoise|violet|wheat|white|whitesmoke|yellow|yellowgreen|Canvas|CanvasText|ButtonFace|ButtonText|ButtonBorder|Field|FieldText|GrayText|Highlight|HighlightText|LinkText|VisitedText|ActiveText|AccentColor|AccentColorText|Mark|MarkText|SelectedItem|SelectedItemText)\b/i;
const fontSize =
  /^var\(--fs-[0-5]\)$|^clamp\(var\(--fs-[0-5]\),\s*[\d.]+(?:vw|cqi),\s*var\(--fs-[0-5]\)\)$|^(?:inherit|100%)$/;
const colorValue =
  /^(?:--|color$|background|border(?!-radius)|box-shadow|text-shadow|text-decoration|outline|fill|stroke|mask|accent-color|caret-color)/;
for (const file of cssFiles) {
  for (const [name, value] of declarations(fs.readFileSync(file, "utf8"))) {
    const literals = value
      .replace(/var\(--[\w-]+\)/g, "")
      .replace(/url\([^)]+\)/g, "");
    if (file !== tokenFile) {
      assert(
        !colorLiteral.test(value) &&
          !(colorValue.test(name) && colorKeywords.test(literals)),
        `${file}: use a color token in ${name}: ${value}`,
      );
    }
    if (name === "font-size") {
      assert(
        fontSize.test(value),
        `${file}: use a font size token with a 13px minimum: ${value}`,
      );
    }
    if (name === "font") {
      assert(
        /^var\(--fs-[0-5]\)(?:\/\S+)?\s+var\(--font-[\w-]+\)$|^inherit$/.test(
          value,
        ),
        `${file}: font shorthand must use size and family tokens: ${value}`,
      );
    }
    if (/^--fs-\d+$/.test(name)) {
      assert(
        /^\d*\.?\d+rem$/.test(value) && Number.parseFloat(value) * 16 >= 13,
        `${file}: ${name} is below 13px at the default root size`,
      );
    }
    if (/\/(desktop|phone)\.css$/.test(file)) {
      assert(
        !colorValue.test(name) ||
          name.startsWith("--") ||
          name.startsWith("border-radius"),
        `${file}: keep surface styles in the shared CSS (${name})`,
      );
    }
  }
}
for (const file of [...files, ...documents]) {
  const source = fs.readFileSync(file, "utf8");
  assert(
    !/\bstyle\s*=|\.style\b|\[\s*["']style["']\s*\]|setAttribute\s*\(\s*["']style["']/i.test(
      source,
    ),
    `${file}: inline styles must move to CSS classes`,
  );
  assert(
    !colorLiteral.test(source),
    `${file}: color literals belong in ${tokenFile}`,
  );
  for (const [, value] of source.matchAll(
    /\b(?:fill|stroke|color)\s*=\s*["']([^"']+)["']/gi,
  ))
    assert(
      !colorKeywords.test(value),
      `${file}: use a color token for ${value}`,
    );
}

const css = fs.readFileSync(tokenFile, "utf8");
assert(
  !/\blight-dark\s*\(/i.test(css),
  `${tokenFile}: avoid light-dark() for Safari 15 / iOS 15 WebView compatibility`,
);
const lightPalette = new Map(
  declarations(`{${css.match(/:root\s*\{([^}]+)\}/s)[1]}}`),
);
const darkOverrides = new Map(
  declarations(
    `{${css.match(/:root\[data-theme="dark"\]\s*\{([^}]+)\}/s)[1]}}`,
  ),
);
const systemDarkBlock = css.match(
  /@media\s*\(prefers-color-scheme:\s*dark\)\s*\{\s*:root:not\(\[data-theme="light"\]\)\s*\{([^}]+)\}/s,
);
assert(
  systemDarkBlock,
  `${tokenFile}: missing prefers-color-scheme dark tokens`,
);
const systemDarkOverrides = new Map(declarations(`{${systemDarkBlock[1]}}`));
for (const [key, value] of darkOverrides) {
  if (key.startsWith("--")) {
    assert.equal(
      systemDarkOverrides.get(key),
      value,
      `${tokenFile}: system dark token ${key} differs from [data-theme="dark"]`,
    );
  }
}
const darkPalette = new Map([...lightPalette, ...darkOverrides]);
const palettes = [lightPalette, darkPalette];

function argumentsOf(value) {
  const args = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < value.length; i++) {
    if (value[i] === "(") depth++;
    if (value[i] === ")") depth--;
    if (value[i] === "," && depth === 0) {
      args.push(value.slice(start, i).trim());
      start = i + 1;
    }
  }
  return [...args, value.slice(start).trim()];
}

function rgbFor(value, tokens, scheme, stack = []) {
  if (/^#[\da-f]{6}$/i.test(value)) {
    return [1, 3, 5].map(
      (i) => Number.parseInt(value.slice(i, i + 2), 16) / 255,
    );
  }
  const [, fn, content] = value.match(/^([a-z-]+)\(([\s\S]*)\)$/i) || [];
  if (fn === "var") {
    assert(
      tokens.has(content) && !stack.includes(content),
      `Unknown or circular token ${content}`,
    );
    return rgbFor(tokens.get(content), tokens, scheme, [...stack, content]);
  }
  if (fn === "light-dark")
    return rgbFor(argumentsOf(content)[scheme], tokens, scheme, stack);
  if (fn === "color-mix") {
    const [space, a, b] = argumentsOf(content);
    const [, second, percent] = b.match(/^(.*)\s+([\d.]+)%$/s) || [];
    assert(
      space === "in srgb" && second && Number(percent) <= 100,
      `Unsupported contrast color mix: ${value}`,
    );
    const weight = Number(percent) / 100;
    const next = rgbFor(second, tokens, scheme, stack);
    return rgbFor(a, tokens, scheme, stack).map(
      (c, i) => c * (1 - weight) + next[i] * weight,
    );
  }
  throw Error(`Unsupported contrast color: ${value}`);
}

function luminance(color) {
  const linear = (c) =>
    c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  const [r, g, b] = color.map(linear);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

let weakestText = Infinity;
let weakestBorder = Infinity;
const libraryStyles = fs.readFileSync("src/styles/library.css", "utf8");
const boardStyles = new Map(
  declarations(libraryStyles.match(/\.board-choice\s*\{([^}]+)\}/)[1]).filter(
    ([key]) => key.startsWith("--board-"),
  ),
);
for (const [scheme, mode] of ["light", "dark"].entries()) {
  const palette = palettes[scheme];
  function contrast(foreground, background, threshold, tokens = palette) {
    const get = (token) => luminance(rgbFor(`var(${token})`, tokens, scheme));
    const a = get(foreground);
    const b = get(background);
    const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    assert(
      ratio >= threshold,
      `Contrast ${mode} ${foreground} on ${background}: ${ratio.toFixed(2)}:1 < ${threshold}:1`,
    );
    if (threshold === 4.5) weakestText = Math.min(weakestText, ratio);
    else weakestBorder = Math.min(weakestBorder, ratio);
  }
  for (const surface of [
    "--paper",
    "--panel",
    "--chrome",
    "--index-paper",
    "--paper-shade",
    "--seal-wash",
    "--difficulty-lighter",
    "--difficulty-layered",
    "--difficulty-challenging",
  ]) {
    for (const foreground of ["--ink", "--ink-2", "--muted", "--seal"])
      contrast(foreground, surface, 4.5);
    for (const border of ["--line-strong", "--seal"])
      contrast(border, surface, 3);
  }
  for (const seal of ["--seal", "--seal-hover"])
    contrast("--on-seal", seal, 4.5);
  for (const surface of ["--panel", "--index-paper"])
    contrast("--index-ink", surface, 4.5);
  contrast("--paper", "--ink", 4.5);
  for (const toneFill of ["--tone-dianlan-fill", "--tone-yanzhi-fill"]) {
    const tokens = new Map([...palette, ["--tone-fill", `var(${toneFill})`]]);
    contrast("--on-tone", "--tone-fill", 4.5, tokens);
    contrast("--tone-fill", "--panel", 3, tokens);
  }
  const boardColors = [
    "--tone-dianlan",
    "--tone-yanzhi",
    ...[...palette.keys()].filter((key) => key.startsWith("--board-")),
  ];
  for (const pigment of boardColors) {
    const tokens = new Map([
      ...palette,
      ...boardStyles,
      ["--board-pigment", `var(${pigment})`],
    ]);
    for (const surface of ["--board-wash", "--board-active-wash"]) {
      contrast("--ink", surface, 4.5, tokens);
      contrast("--muted", surface, 4.5, tokens);
    }
    contrast("--line-strong", "--board-wash", 3, tokens);
    contrast("--seal", "--board-active-wash", 3, tokens);
  }
}

const uiDoc = "docs/UI-SYSTEM.md";
const markdown = fs.readFileSync(uiDoc, "utf8");
function existingPath(candidate, relativeTo) {
  const file = candidate.split("#")[0];
  if (!file || /^(?:\w+:|\/\/)/.test(file)) return;
  const decoded = decodeURIComponent(file);
  const target = path.resolve(relativeTo, decoded);
  assert(
    fs.existsSync(target),
    `${uiDoc}: missing documented path ${candidate}`,
  );
}
for (const [, link] of markdown.matchAll(/\]\(([^)]+)\)/g))
  existingPath(link.replace(/^<|>$/g, ""), path.dirname(uiDoc));
for (const [, code] of markdown.matchAll(/`([^`\n]+)`/g)) {
  if (/^(?:[\w.-]+\/)+[\w./-]+$/.test(code))
    existingPath(code, code.startsWith(".") ? path.dirname(uiDoc) : ".");
}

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
        "single color source and responsive layout-only styles",
        "no inline styles and 13px minimum font sizes",
        "light and dark text and control contrast",
        "UI documentation paths resolve",
      ],
      contrast: {
        minimumText: weakestText,
        minimumControlBorder: weakestBorder,
      },
      dependencies: Object.fromEntries(graph),
    },
    null,
    2,
  ),
);
console.log(
  `Architecture passed: ${files.length} modules, ${emittedActions.size} actions verified, no import cycles.`,
);
console.log(
  `UI styles passed: text ≥ ${weakestText.toFixed(2)}:1, control borders ≥ ${weakestBorder.toFixed(2)}:1 across both themes.`,
);
