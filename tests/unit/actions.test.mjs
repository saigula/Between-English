import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { parse } from "acorn";
import { createNavigationEvents } from "../../src/app/navigation-events.js";
import { createProfileEvents } from "../../src/features/profile/events.js";
import { createPracticeEvents } from "../../src/features/practice/events.js";
import { createAssessmentEvents } from "../../src/features/assessment/events.js";
import { createAudioEvents } from "../../src/features/audio/events.js";
import { createReviewEvents } from "../../src/features/review/events.js";
import { createDataEvents } from "../../src/features/data/events.js";
const registry = { actions: new Set(), inputs: new Set(), changes: new Set() };
for (const create of [
  createNavigationEvents,
  createProfileEvents,
  createPracticeEvents,
  createAssessmentEvents,
  createAudioEvents,
  createReviewEvents,
  createDataEvents,
]) {
  for (const [type, handlers] of Object.entries(create({})))
    for (const key of Object.keys(handlers)) {
      assert(!registry[type].has(key), `Duplicate ${type}: ${key}`);
      registry[type].add(key);
    }
}
const files = (dir) =>
  fs
    .readdirSync(dir, { withFileTypes: true })
    .flatMap((e) =>
      e.isDirectory()
        ? files(path.join(dir, e.name))
        : [path.join(dir, e.name)],
    );
let checked = 0;
for (const file of files("src").filter(
  (p) => p.endsWith(".js") && !p.endsWith("events.js"),
)) {
  const text = fs.readFileSync(file, "utf8");
  for (const match of text.matchAll(/data-(action|input|change)="([\w-]+)"/g)) {
    const type = { action: "actions", input: "inputs", change: "changes" }[
      match[1]
    ];
    assert(
      registry[type].has(match[2]),
      `${file}: unhandled ${match[1]} ${match[2]}`,
    );
    checked++;
  }
  const walk = (node) => {
    if (!node || typeof node !== "object") return;
    if (
      node.type === "CallExpression" &&
      node.callee.name === "btn" &&
      typeof node.arguments[1]?.value === "string"
    ) {
      assert(
        registry.actions.has(node.arguments[1].value),
        `${file}: unhandled btn ${node.arguments[1].value}`,
      );
      checked++;
    }
    for (const value of Object.values(node))
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === "object") walk(value);
  };
  walk(parse(text, { ecmaVersion: "latest", sourceType: "module" }));
}
for (const key of [
  "setup",
  "start",
  "submit",
  "resume-saved",
  "assessment-start",
  "import-confirm",
  "reset-confirm",
  "audio-toggle",
])
  assert(registry.actions.has(key), `Missing core action ${key}`);
console.log(
  `Action contracts passed: ${registry.actions.size} actions, ${checked} static UI bindings.`,
);
