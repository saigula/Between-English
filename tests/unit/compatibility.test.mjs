import assert from "node:assert/strict";
import fs from "node:fs";
import { validateState } from "../../src/domain/validation.js";
const fixture = JSON.parse(
  fs.readFileSync(
    new URL("../fixtures/schema3-before-modules.json", import.meta.url),
  ),
);
const content = JSON.parse(
  fs.readFileSync(new URL("../../data/content.json", import.meta.url)),
);
const originalNow = Date.now;
try {
  Date.now = () => fixture.now;
  assert.deepEqual(validateState(fixture.input, content), fixture.expected);
} finally {
  Date.now = originalNow;
}
console.log(
  "Schema-3 compatibility passed: pre-migration snapshot preserves original evidence, work, cards and draft.",
);
