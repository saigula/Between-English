import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as E from "../../src/domain/index.js";
import { createStorage } from "../../src/infrastructure/persistence/storage.js";
const R = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const C = JSON.parse(fs.readFileSync(path.join(R, "data/content.json")));
let results = [];
function test(name, fn) {
  fn();
  results.push({ name, passed: true });
}
test("12 distinct methods, 54 unique units", () => {
  assert.equal(C.methods.length, 12);
  assert.equal(C.units.length, 54);
  assert.equal(new Set(C.units.map((x) => x.id)).size, 54);
});
test("All content answer indices and forms valid", () => {
  for (const u of C.units) {
    assert(C.methods.some((m) => m.id === u.method));
    for (const s of u.steps) {
      if (s.answers)
        for (const n of s.answers)
          assert(n >= 0 && n < (s.options || s.sentences).length);
      if (s.targets)
        assert(s.targets.every((t) => typeof t === "string" && t.trim()));
    }
  }
});
test("Open outputs never machine graded", () => {
  for (const type of ["output", "shadow", "analysis", "listen"])
    assert.equal(E.evaluate({ type }, "excellent words"), null);
});
test("Target form normalization does not ignore negation", () => {
  assert(
    E.evaluate({ type: "recall", targets: ["I am ready."] }, " i AM ready! "),
  );
  assert(
    !E.evaluate(
      { type: "recall", targets: ["I am ready."] },
      "I am not ready.",
    ),
  );
});
test("Multiple valid dialogue responses accepted", () => {
  const s = C.units.find((u) => u.id === "dialogue-1").steps[1];
  assert(E.evaluate(s, 0));
  assert(E.evaluate(s, 1));
  assert(!E.evaluate(s, 2));
});
test("Order matches prescribed demonstration only", () => {
  const s = C.units.find((u) => u.id === "writing-1").steps[2];
  assert(E.evaluate(s, [0, 1, 2]));
  assert(!E.evaluate(s, [1, 0, 2]));
});
test("196 level-goal-focus combinations produce distinct compatible methods", () => {
  for (const l of [0, 1, 2, 3])
    for (const g of C.goals)
      for (const focus of ["balanced", ...C.skills.map((x) => x.id)]) {
        const p = E.recommend({ level: l, goal: g.id, focus, minutes: 15 }, C);
        assert.notEqual(p.main, p.side);
        assert(C.methods.find((m) => m.id === p.main).levels.includes(l));
      }
});
test("Goals do not all lead to listening", () => {
  for (const [goal, level, expected] of [
    ["travel", 1, "dialogue"],
    ["work", 2, "writing"],
    ["exam", 2, "scan"],
    ["general", 0, "sound"],
  ])
    assert.equal(
      E.recommend({ level, goal, focus: "balanced", minutes: 15 }, C).main,
      expected,
    );
});
test("Expressed priority changes method", () => {
  for (const focus of ["writing", "listening"]) {
    const p = E.recommend({ level: 2, goal: "general", focus, minutes: 15 }, C);
    assert.equal(C.methods.find((m) => m.id === p.main).skill, focus);
  }
});
test("Listening assistance and partial playback excluded", () => {
  let t = {
    formId: "A",
    answers: {
      "A-1": { value: 1, audioComplete: true, help: true },
      "A-2": { value: 0, audioComplete: false },
      "A-3": { value: 2, audioComplete: true, slow: true },
    },
  };
  let x = E.assessmentStats(t, C);
  assert.equal(x.listening.n, 0);
  assert.equal(x.listening.ratio, null);
  assert.equal(x.listening.assisted, 3);
});
test("Missing score is unknown not zero", () =>
  assert.equal(
    E.assessmentStats({ formId: "A", answers: {} }, C).reading.ratio,
    null,
  ));
test("Scores recomputed from actual response", () =>
  assert.equal(
    E.assessmentStats(
      { formId: "A", answers: { "A-5": { value: 1 }, "A-6": { value: 2 } } },
      C,
    ).reading.ratio,
    0.5,
  ));
test("Exhausted forms marked familiar", () => {
  assert(!E.chooseForm({ seenForms: {} }, C).familiar);
  assert(E.chooseForm({ seenForms: { A: 1, B: 1, C: 1 } }, C).familiar);
});
test("First response preserved after correction", () => {
  const u = C.units.find((u) => u.id === "grammar-1"),
    s = E.newSession(u, 10);
  s.records[u.steps[0].id] = {
    ...E.newRecord(),
    attempts: [{ value: 0 }, { value: 1 }],
  };
  assert.equal(E.summarize(s, C).correct, 0);
});
test("Repeated unit does not duplicate review cards", () => {
  let s = E.fresh(0),
    u = C.units.find((u) => u.id === "chunks-1");
  E.upsertCards(s, u, 0);
  const n = s.cards.length;
  E.upsertCards(s, u, 100);
  assert.equal(s.cards.length, n);
  assert.equal(s.cards[0].due, E.DAY + 100);
});
test("Early recall is not delayed evidence", () => {
  const r = E.review(
    { target: "hello", stage: 0, due: E.DAY, lastExposure: 0 },
    "hello",
    false,
    100,
  );
  assert(!r.event.eligible);
  assert.equal(r.card.stage, 0);
});
test("Due independent recall advances schedule", () => {
  const r = E.review(
    { target: "hello", stage: 0, due: E.DAY, lastExposure: 0 },
    "hello",
    false,
    2 * E.DAY,
  );
  assert(r.event.eligible);
  assert.equal(r.card.due, 5 * E.DAY);
});
test("Help and recent exposure disqualify independent recall", () => {
  const c = { target: "hello", stage: 0, due: E.DAY, lastExposure: 0 };
  assert(!E.review(c, "hello", true, 2 * E.DAY).event.eligible);
  assert(
    !E.review({ ...c, lastExposure: 2 * E.DAY - 10 }, "hello", false, 2 * E.DAY)
      .event.eligible,
  );
});
test("Failed delayed recall shortens interval", () => {
  const r = E.review(
    { target: "hello", stage: 3, due: E.DAY, lastExposure: 0 },
    "goodbye",
    false,
    3 * E.DAY,
  );
  assert.equal(r.card.stage, 0);
  assert.equal(r.card.due, 4 * E.DAY);
});
test("Old schemas not silently migrated", () =>
  assert.throws(() => E.validateState({ schema: 2 }, C)));
test("Unknown methods and units rejected", () => {
  assert.throws(() =>
    E.validateState(
      { ...E.fresh(), plan: { main: "unknown", side: "chunks" } },
      C,
    ),
  );
  assert.throws(() =>
    E.validateState({ ...E.fresh(), sessions: [{ unitId: "missing" }] }, C),
  );
});
test("Imported target rebuilt from content", () => {
  const s = E.fresh(),
    u = C.units.find((u) => u.id === "chunks-1");
  E.upsertCards(s, u, 100);
  s.cards[0].target = "tampered";
  assert.equal(E.validateState(s, C).cards[0].target, u.cards[0].target);
});
test("Imported correctness not trusted", () => {
  const s = E.fresh(),
    u = C.units.find((u) => u.id === "grammar-1"),
    run = E.newSession(u, 10);
  run.records[u.steps[0].id] = {
    ...E.newRecord(),
    attempts: [{ value: 0, correct: true, at: 20 }],
  };
  s.active = run;
  assert.equal(
    E.validateState(s, C).active.records[u.steps[0].id].attempts[0].correct,
    false,
  );
});
test("Fresh state has no personal assumptions or progress", () => {
  const s = E.fresh();
  assert.equal(s.profile, null);
  assert.equal(s.sessions.length, 0);
  assert.equal(s.assessments.length, 0);
});
test("Unseen units win over an already completed goal match", () => {
  const p = { level: 1, goal: "travel" },
    first = E.pickUnit("dialogue", p, [], C);
  assert.equal(first.id, "dialogue-1");
  assert.equal(
    E.pickUnit("dialogue", p, [{ unitId: first.id, status: "completed" }], C)
      .id,
    "dialogue-2",
  );
});
test("Fallback materials and exhausted content are explicitly labeled", () => {
  const u = E.pickUnit("writing", { level: 3, goal: "work" }, [], C);
  assert(E.materialStatus(u, { level: 3 }, []).mismatch);
  assert(
    E.materialStatus(u, { level: 3 }, [{ unitId: u.id, status: "completed" }])
      .repeated,
  );
});
test("Long histories and first attempts survive validation without truncation", () => {
  let s = E.fresh(),
    u = C.units[0];
  s.sessions = Array.from({ length: 520 }, (_, i) => ({
    ...E.newSession(u, i),
    id: "s" + i,
  }));
  s.sessions[0].records[u.steps[0].id] = {
    ...E.newRecord(),
    attempts: Array.from({ length: 120 }, (_, i) => ({ value: 0, at: i })),
  };
  s.reviewLog = Array.from({ length: 1100 }, (_, i) => ({
    id: "r" + i,
    at: i,
    value: "hello",
  }));
  s.assessments = Array.from({ length: 55 }, (_, i) => ({
    id: "t" + i,
    formId: "A",
    answers: {},
  }));
  const x = E.validateState(s, C);
  assert.equal(x.sessions.length, 520);
  assert.equal(x.sessions[0].id, "s0");
  assert.equal(x.sessions[0].records[u.steps[0].id].attempts.length, 120);
  assert.equal(x.reviewLog.length, 1100);
  assert.equal(x.assessments.length, 55);
});
test("Routes have real unique units and move only after full sessions", () => {
  for (const r of C.routes) {
    assert.equal(new Set(r.units).size, r.units.length);
    assert.equal(r.outcomes.length, r.units.length);
    assert(r.units.every((id) => C.units.some((u) => u.id === id)));
    let s = E.fresh();
    assert.equal(E.routeProgress(r, s, C).next.id, r.units[0]);
    s.sessions = [{ unitId: r.units[0], status: "revisited" }];
    assert.equal(E.routeProgress(r, s, C).completed, 0);
    s.sessions[0].status = "completed";
    assert.equal(E.routeProgress(r, s, C).next.id, r.units[1]);
  }
});
test("Revisiting a pending step preserves original evidence and clears pending", () => {
  const u = C.units.find((u) => u.id === "grammar-1"),
    st = u.steps[0],
    s = E.fresh(),
    original = E.newSession(u, 1);
  original.status = "completed";
  original.records[st.id] = { ...E.newRecord(), done: true, skipped: true };
  s.sessions.push(original);
  assert.equal(E.pendingSteps(s, C).length, 1);
  let retry = E.newSession(u, 2);
  retry.status = "revisited";
  retry.repairStepId = st.id;
  retry.sourceSessionId = original.id;
  retry.records[st.id] = {
    ...E.newRecord(),
    done: true,
    attempts: [{ value: st.answers[0], at: 3 }],
  };
  s.sessions.push(retry);
  assert.equal(E.pendingSteps(s, C).length, 0);
  assert(s.sessions[0].records[st.id].skipped);
  const x = E.validateState(s, C);
  assert.equal(x.sessions[1].repairStepId, st.id);
  assert.equal(x.sessions[1].status, "revisited");
});
test("Malformed saved state is protected and quota failures are visible", () => {
  let value = "{broken",
    fail = false;
  const storage = {
    getItem: () => value,
    setItem: (k, v) => {
      if (fail) throw Error("quota");
      value = v;
    },
  };
  const store = createStorage({
    key: "test",
    engine: E,
    content: C,
    storage: () => storage,
  });
  store.load();
  assert(store.blocked);
  assert.equal(store.save(E.fresh()), false);
  assert.equal(value, "{broken");
  assert(store.replace(E.fresh()));
  assert(!store.blocked);
  fail = true;
  assert.equal(store.save(E.fresh()), false);
  assert(store.message.includes("无法保存"));
});
test("Corrected reading evidence points to the observed outcome, not its proposed cause", () => {
  const st = C.units.find((u) => u.id === "reading-1").steps[2];
  assert.equal(st.answers[0], 4);
  assert(st.sentences[4].startsWith("More students"));
});
test("Course transfers require completed prerequisites, elapsed time and an unseen target", () => {
  const u = C.units.find((u) => u.id === "travel-transfer-1"),
    S = E.fresh(1);
  assert(E.readiness(u, S, C, 3 * E.DAY).missing.length > 0);
  for (const id of u.transfer.requires) {
    const run = E.newSession(
      C.units.find((u) => u.id === id),
      1,
    );
    run.status = "completed";
    run.completedAt = E.DAY;
    run.updatedAt = E.DAY;
    S.sessions.push(run);
  }
  assert(!E.readiness(u, S, C, E.DAY + 100).eligible);
  assert(E.readiness(u, S, C, 2 * E.DAY).eligible);
  E.exposeUnit(S, u.id, 2 * E.DAY);
  assert(!E.readiness(u, S, C, 5 * E.DAY).eligible);
  assert(E.readiness(u, S, C, 5 * E.DAY).familiar);
});
test("Revisiting prerequisite material restarts the transfer delay", () => {
  const u = C.units.find((u) => u.id === "work-transfer-2"),
    S = E.fresh(1);
  S.sessions = u.transfer.requires.map((id) => ({
    ...E.newSession(
      C.units.find((u) => u.id === id),
      1,
    ),
    status: "completed",
    completedAt: 2,
    updatedAt: 2,
  }));
  assert(E.readiness(u, S, C, 4 * E.DAY).eligible);
  E.exposeUnit(S, u.transfer.requires[0], 4 * E.DAY);
  assert(!E.readiness(u, S, C, 5 * E.DAY).eligible);
  assert(E.readiness(u, S, C, 7 * E.DAY).eligible);
});
test("First-attempt listening conditions do not change after later playback or help", () => {
  const u = C.units.find((u) => u.id === "sound-1"),
    st = u.steps[0],
    s = E.newSession(u, 1);
  s.records[st.id] = {
    ...E.newRecord(),
    audioComplete: 2,
    help: false,
    attempts: [
      {
        value: 0,
        conditions: { help: false, audioComplete: 0, audioSlow: false },
      },
    ],
  };
  assert.equal(E.summarize(s, C).assisted, 1);
  s.records[st.id].attempts[0].conditions.audioComplete = 1;
  s.records[st.id].help = true;
  assert.equal(E.summarize(s, C).assisted, 0);
});
test("Import preserves immutable work, attempt conditions and assessment draft", () => {
  const S = E.fresh(),
    u = C.units.find((u) => u.id === "writing-1");
  S.active = E.newSession(u, 100);
  S.active.records[u.steps[0].id] = {
    ...E.newRecord(),
    text: "edited",
    firstText: "original",
    textHistory: [{ text: "original", at: 101 }],
  };
  S.assessment = {
    formId: "A",
    index: 0,
    answers: {},
    conditions: {},
    draft: { index: 0, value: 1 },
  };
  const x = E.validateState(S, C);
  assert.equal(x.active.records[u.steps[0].id].firstText, "original");
  assert.equal(x.assessment.draft.value, 1);
});
test("Review accepts every authored equivalent target form", () => {
  const u = C.units.find((u) => u.id === "chunks-2"),
    S = E.fresh();
  E.upsertCards(S, u, 0);
  assert(
    E.review(
      S.cards[0],
      "As long as you save it first, you can close the file.",
      false,
      2 * E.DAY,
    ).event.ok,
  );
});
test("Legacy sessions remain familiar even without the exposure map", () => {
  const S = E.fresh(),
    u = C.units.find((u) => u.id === "travel-transfer-1");
  delete S.exposures;
  S.sessions = [E.newSession(u, 100)];
  const clean = E.validateState(S, C);
  assert(E.readiness(u, clean, C, 5 * E.DAY).familiar);
});
test("Malformed collections are rejected rather than silently erased", () => {
  for (const key of ["sessions", "reviewLog", "cards", "assessments"])
    assert.throws(() => E.validateState({ ...E.fresh(), [key]: {} }, C));
});
test("Course open expression is never scored or counted as a complete unit during repair", () => {
  const u = C.units.find((u) => u.id === "travel-writing-1"),
    S = E.fresh(),
    run = E.newSession(u, 1),
    st = u.steps.at(-1);
  run.repairStepId = st.id;
  run.status = "revisited";
  run.records[st.id] = {
    ...E.newRecord(),
    text: "Please help me check in.",
    done: true,
  };
  S.sessions.push(run);
  assert.equal(E.evaluate(st, run.records[st.id].text), null);
  assert.equal(E.routeProgress(C.routes[0], S, C).completed, 0);
  assert.equal(E.sessionAdvice(run, S, C).works.length, 1);
});
fs.writeFileSync(
  path.join(R, "qa/reports/engine-report.json"),
  JSON.stringify({ passed: results.length, results }, null, 2),
);
console.log(results.length + " engine checks passed");
