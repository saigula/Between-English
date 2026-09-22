export function createPractice(ctx) {
  const {
    unit,
    C,
    E,
    record,
    currentUnit,
    currentStep,
    save,
    toast,
    navigate,
    render,
    Player,
  } = ctx;
  function canNext(step, r) {
    if (
      ["choice", "evidence", "recall", "order", "dialogue"].includes(step.type)
    ) {
      if (step.requireSuccess)
        return r.attempts.some((a) => E.evaluate(step, a.value));
      return r.attempts.length > 0 || r.skipped;
    }
    if (step.type === "output")
      return !!r.text.trim() || r.reviewed || r.skipped;
    return true;
  }
  function moveStep(delta) {
    Player.stop();
    ctx.stopTimer();
    const r = record();
    if (delta > 0 && !canNext(currentStep(), r)) return;
    const now = Date.now();
    r.done = delta > 0 || r.done;
    if (delta > 0 && currentStep().type === "output" && r.text.trim()) {
      if (r.firstText === null) r.firstText = r.text;
      if (r.textHistory.at(-1)?.text !== r.text)
        r.textHistory.push({ text: r.text, at: now });
    }
    ctx.state.active.updatedAt = now;
    const u = currentUnit();
    if (
      delta > 0 &&
      (ctx.state.active.repairStepId ||
        ctx.state.active.stepIndex === u.steps.length - 1)
    ) {
      ctx.state.active.status = ctx.state.active.repairStepId
        ? "revisited"
        : "completed";
      ctx.state.active.completedAt = now;
      ctx.state.sessions.push(ctx.state.active);
      if (!ctx.state.active.repairStepId) E.upsertCards(ctx.state, u, now);
      ctx.view.result = ctx.state.active;
      ctx.state.active = null;
      save();
      navigate("result");
      return;
    }
    ctx.state.active.stepIndex = Math.max(
      0,
      Math.min(u.steps.length - 1, ctx.state.active.stepIndex + delta),
    );
    ctx.view.segment = 0;
    ctx.view.choice = null;
    save();
    render();
    window.scrollTo(0, 0);
  }
  function startUnit(id, force = false, repair = null, preview = false) {
    const u = unit(id);
    if (!u) return;
    if (
      ctx.state.active &&
      (ctx.state.active.unitId !== id || repair) &&
      !force
    ) {
      ctx.view.modal = { type: "switch", id, repair };
      render(true);
      return;
    }
    if (ctx.state.active && ctx.state.active.unitId === id && !repair) {
      navigate("practice");
      return;
    }
    const ready = E.readiness(u, ctx.state, C);
    if (
      !repair &&
      !preview &&
      (ready.missing.length || (u.transfer && !ready.eligible))
    ) {
      ctx.view.modal = { type: "readiness", id, ready };
      render(true);
      return;
    }
    if (ctx.state.active) {
      ctx.state.active.status = "paused";
      ctx.state.active.updatedAt = Date.now();
      ctx.state.sessions.push(ctx.state.active);
    }
    ctx.state.active = E.newSession(u);
    if (u.transfer)
      ctx.state.active.transfer = { ...ready, startedAt: Date.now() };
    if (repair) {
      ctx.state.active.stepIndex = u.steps.findIndex(
        (st) => st.id === repair.stepId,
      );
      ctx.state.active.repairStepId = repair.stepId;
      ctx.state.active.sourceSessionId = repair.sessionId;
      // Carry the original draft into a revision revisit, without changing the source session.
      const source = ctx.state.sessions.find((s) => s.id === repair.sessionId);
      for (const step of u.steps.filter((st) => st.draft)) {
        if (source?.records[step.id])
          ctx.state.active.records[step.id] = JSON.parse(
            JSON.stringify(source.records[step.id]),
          );
      }
    }
    E.exposeUnit(ctx.state, u.id, Date.now());
    save();
    navigate("practice", { segment: 0 });
  }
  function resumeSaved(id) {
    const old = ctx.state.sessions.find(
      (s) => s.id === id && s.status === "paused",
    );
    if (!old) return;
    if (ctx.state.active) {
      ctx.state.active.status = "paused";
      ctx.state.active.updatedAt = Date.now();
      ctx.state.sessions.push(ctx.state.active);
    }
    ctx.state.active = {
      ...JSON.parse(JSON.stringify(old)),
      id: E.newSession(unit(old.unitId)).id,
      status: "active",
      sourceSessionId: old.id,
      updatedAt: Date.now(),
    };
    E.exposeUnit(ctx.state, old.unitId, Date.now());
    save();
    navigate("practice", { segment: 0 });
  }
  function submitStep() {
    const st = currentStep(),
      r = record();
    let value;
    if (["choice", "dialogue", "evidence"].includes(st.type))
      value = ctx.view.choice ?? r.attempts.at(-1)?.value;
    else if (st.type === "order") value = r.order;
    else value = r.text;
    if (
      value === null ||
      value === undefined ||
      (typeof value === "string" && !value.trim())
    ) {
      toast("先完成这次尝试。");
      return;
    }
    const ok = E.evaluate(st, value);
    r.attempts.push({
      value: Array.isArray(value) ? value.slice() : value,
      correct: ok,
      at: Date.now(),
      conditions: {
        help: r.help,
        audioComplete: r.audioComplete,
        audioSlow: r.audioSlow,
      },
    });
    if (st.type === "recall" && !ok) r.help = true;
    ctx.state.active.updatedAt = Date.now();
    save();
    render(true);
  }
  return { canNext, moveStep, startUnit, resumeSaved, submitStep };
}
