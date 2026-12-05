import test from "node:test";
import assert from "node:assert/strict";
import { parseRoute } from "../../src/app/router.js";
import { validStudyPoints } from "../../src/domain/study-guide.js";

test("old expression links open the unified points while preserving their paragraph anchor", () => {
  const catalog = [{ id: "c01-01" }];
  for (const legacy of ["transfer", "dialogue"]) {
    const route = parseRoute(
      `#/study/c01-01?tab=${legacy}&paragraph=2`,
      catalog,
    );
    assert.equal(route.tab, "read");
    assert.equal(route.paragraph, 2);
  }
});

test("study points require distinct original quotations and source glosses", () => {
  const examples = Array.from(
    { length: 15 },
    (_, n) => `The test word ${n + 1}.`,
  );
  const paragraphs = [examples.join(" ")];
  const meanings = ["这里用作一个词汇测试。"];
  const points = examples.map((example) => ({
    paragraph: 0,
    kind: "vocabulary",
    quote: example,
    example,
    meaning: "词汇",
  }));
  assert(validStudyPoints(points, paragraphs, meanings, "lighter"));
  assert(!validStudyPoints(points.slice(1), paragraphs, meanings, "lighter"));
  assert(
    !validStudyPoints(
      [...points.slice(1), points[1]],
      paragraphs,
      meanings,
      "lighter",
    ),
  );
  for (const invalid of [
    { quote: "another article" },
    { meaning: "另一个义项" },
    { transfer: { en: "In another example." } },
  ]) {
    assert(
      !validStudyPoints(
        [{ ...points[0], ...invalid }, ...points.slice(1)],
        paragraphs,
        meanings,
        "lighter",
      ),
    );
  }
});
