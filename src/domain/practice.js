import { evaluate } from "./evaluation.js";
export function sessionAdvice(session, S, C) {
  const u = C.units.find((u) => u.id === session.unitId),
    items = [],
    works = [];
  for (const st of u.steps) {
    if (session.repairStepId && session.repairStepId !== st.id) continue;
    const r = session.records[st.id];
    if (!r) continue;
    const first = r.attempts[0],
      last = r.attempts.at(-1);
    let note = r.skipped
      ? "这一步暂时跳过，可以从这里继续。"
      : last && evaluate(st, last.value) === false
        ? "最后一次回答还未符合本题要求。"
        : first && evaluate(st, first.value) === false
          ? "首次未命中，后来已修正；隔一段时间再试一次。"
          : r.help
            ? "本步使用过帮助；可以撤掉提示再练。"
            : st.requiresAudio &&
                !first?.conditions?.audioComplete &&
                !r.audioComplete
              ? "缺少完整播放条件，本步不作为独立听辨。"
              : "";
    if (note)
      items.push({
        stepId: st.id,
        title: st.title,
        note,
        tip:
          st.explain ||
          st.feedback?.[last?.value] ||
          "先核对题目中的对象、时间和条件，再重新组织回答。",
      });
    if (st.type === "output" && !st.draft && (r.text.trim() || r.reviewed))
      works.push({
        stepId: st.id,
        title: st.title,
        text: r.text,
        checks: r.checks.length,
        total: st.checklist.length,
        oral: !!r.reviewed,
      });
  }
  const cards = S.cards.filter((c) => c.unitId === u.id),
    nextDue = cards.length ? Math.min(...cards.map((c) => c.due)) : null;
  const aid = Object.values(session.records).some(
    (r) =>
      r.help ||
      r.audioSlow ||
      r.attempts.some((a) => a.conditions?.help || a.conditions?.audioSlow),
  );
  const transfer = session.transfer
    ? {
        ...session.transfer,
        independent:
          session.transfer.eligible &&
          !aid &&
          !Object.values(session.records).some((r) => r.skipped),
        assisted: aid,
      }
    : null;
  return { items, works, nextDue, transfer };
}

export function pendingSteps(S, C) {
  const latest = new Map();
  for (const session of S.sessions) {
    const u = C.units.find((u) => u.id === session.unitId);
    if (!u) continue;
    for (const step of u.steps) {
      if (session.repairStepId && session.repairStepId !== step.id) continue;
      const r = session.records[step.id];
      if (!r) continue;
      const last = r.attempts?.at(-1),
        needs = r.skipped || (last && evaluate(step, last.value) === false);
      if (needs)
        latest.set(u.id + ":" + step.id, {
          sessionId: session.id,
          unitId: u.id,
          stepId: step.id,
          title: step.title,
        });
      else if (r.done) latest.delete(u.id + ":" + step.id);
    }
  }
  return [...latest.values()];
}

export function summarize(session, C) {
  const u = C.units.find((x) => x.id === session.unitId);
  let out = { correct: 0, total: 0, assisted: 0, outputs: 0, skips: 0 };
  for (const step of u?.steps || []) {
    if (session.repairStepId && step.id !== session.repairStepId) continue;
    const r = session.records[step.id];
    if (!r) continue;
    if (r.skipped) out.skips++;
    if (step.type === "output" && r.text?.trim()) out.outputs++;
    if (r.attempts.length) {
      let a = r.attempts[0];
      const v = evaluate(step, a.value);
      if (v !== null) {
        out.total++;
        if (v) out.correct++;
        if (
          (a.conditions?.help ?? r.help) ||
          (step.requiresAudio &&
            (!(a.conditions?.audioComplete ?? r.audioComplete) ||
              (a.conditions?.audioSlow ?? r.audioSlow)))
        )
          out.assisted++;
      }
    }
  }
  return out;
}
