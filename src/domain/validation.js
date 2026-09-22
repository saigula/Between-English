import { fresh, newRecord } from "./state.js";
import { recommend } from "./recommendation.js";
import { evaluate } from "./evaluation.js";
export function validateState(raw, C) {
  if (!raw || raw.schema !== 3)
    throw Error("请选择句间 0.3 导出的文件。旧版记录不会自动换算。");
  if (new TextEncoder().encode(JSON.stringify(raw)).length > 12e6)
    throw Error("存档过大。");
  const out = fresh();
  for (const key of [
    "sessions",
    "assessments",
    "cards",
    "reviewLog",
    "feedback",
    "planHistory",
  ]) {
    if (raw[key] !== undefined && !Array.isArray(raw[key]))
      throw Error("存档中的 " + key + " 必须是列表。");
  }
  const finite = (v) => Number.isFinite(v) && v >= 0 && v < 8640000000000000;
  const text = (v, n = 12000) => (typeof v === "string" ? v.slice(0, n) : "");
  if (raw.profile) {
    let p = raw.profile;
    if (
      !C.levels.some((x) => x.id === p.level) ||
      !C.goals.some((x) => x.id === p.goal) ||
      !(p.focus === "balanced" || C.skills.some((x) => x.id === p.focus)) ||
      ![5, 10, 15, 25].includes(p.minutes)
    )
      throw Error("学习档案字段无效。");
    out.profile = {
      level: p.level,
      goal: p.goal,
      focus: p.focus,
      minutes: p.minutes,
    };
  }
  if (raw.plan) {
    if (
      !C.methods.some((x) => x.id === raw.plan.main) ||
      !C.methods.some((x) => x.id === raw.plan.side)
    )
      throw Error("方法不存在。");
    out.plan = {
      ...recommend(out.profile, C),
      main: raw.plan.main,
      side: raw.plan.side,
    };
  }
  function cleanSession(v) {
    const u = C.units.find((x) => x.id === v.unitId);
    if (
      !u ||
      !finite(v.startedAt) ||
      !Number.isInteger(v.stepIndex) ||
      v.stepIndex < 0 ||
      v.stepIndex >= u.steps.length
    )
      throw Error("练习记录不匹配。");
    let y = {
      id: text(v.id, 120),
      unitId: u.id,
      method: u.method,
      startedAt: v.startedAt,
      updatedAt: finite(v.updatedAt) ? v.updatedAt : v.startedAt,
      status: ["active", "paused", "completed", "revisited"].includes(v.status)
        ? v.status
        : "paused",
      stepIndex: v.stepIndex,
      records: {},
      contentRevision: Number.isInteger(v.contentRevision)
        ? v.contentRevision
        : 1,
      sourceSessionId: text(v.sourceSessionId, 120),
    };
    if (v.transfer) {
      const t = v.transfer;
      y.transfer = {
        eligible: !!t.eligible,
        startedAt: finite(t.startedAt) ? t.startedAt : v.startedAt,
        due: finite(t.due) ? t.due : null,
        priorExposure: finite(t.priorExposure) ? t.priorExposure : null,
        missing: Array.isArray(t.missing)
          ? t.missing.filter((id) => C.units.some((u) => u.id === id))
          : [],
        familiar: !!t.familiar,
      };
    }
    if (v.repairStepId) {
      if (!u.steps.some((st) => st.id === v.repairStepId))
        throw Error("待练步骤不存在。");
      y.repairStepId = v.repairStepId;
      y.sourceSessionId = text(v.sourceSessionId, 120);
    }
    if (finite(v.completedAt)) y.completedAt = v.completedAt;
    for (const step of u.steps) {
      let r = v.records?.[step.id];
      if (!r) continue;
      let z = newRecord();
      z.text = text(r.text);
      z.note = text(r.note);
      z.firstText =
        typeof r.firstText === "string"
          ? text(r.firstText)
          : r.done && step.type === "output"
            ? text(r.text)
            : null;
      if (r.textHistory !== undefined && !Array.isArray(r.textHistory))
        throw Error("作品历史必须是列表。");
      z.textHistory = (r.textHistory || []).map((t) => ({
        text: text(t.text),
        at: finite(t.at) ? t.at : 0,
      }));
      if (r.attempts !== undefined && !Array.isArray(r.attempts))
        throw Error("尝试记录必须是列表。");
      for (const k of [
        "help",
        "revealed",
        "done",
        "skipped",
        "audioSlow",
        "reviewed",
      ])
        z[k] = !!r[k];
      z.checks = Array.isArray(r.checks)
        ? r.checks.filter((x) => Number.isInteger(x) && x >= 0 && x < 10)
        : [];
      z.order = Array.isArray(r.order)
        ? r.order.filter(
            (x) =>
              Number.isInteger(x) && x >= 0 && x < (step.blocks?.length || 0),
          )
        : [];
      for (const k of ["audioStarts", "audioComplete", "practiceCount"])
        z[k] = Number.isFinite(r[k]) ? Math.min(100000, Math.max(0, r[k])) : 0;
      z.attempts = (r.attempts || []).map((a) => {
        const vv = Array.isArray(a.value)
          ? a.value.slice(0, 20)
          : typeof a.value === "string"
            ? text(a.value)
            : a.value;
        return {
          value: vv,
          correct: evaluate(step, vv),
          at: finite(a.at) ? a.at : 0,
          ...(a.conditions
            ? {
                conditions: {
                  help: !!a.conditions.help,
                  audioComplete: Number.isFinite(a.conditions.audioComplete)
                    ? Math.max(0, a.conditions.audioComplete)
                    : 0,
                  audioSlow: !!a.conditions.audioSlow,
                },
              }
            : {}),
        };
      });
      y.records[step.id] = z;
    }
    return y;
  }
  out.sessions = (raw.sessions || []).map(cleanSession);
  out.active = raw.active ? cleanSession(raw.active) : null;
  for (const f of C.forms)
    if (finite(raw.seenForms?.[f.id]))
      out.seenForms[f.id] = raw.seenForms[f.id];
  function cleanTest(t) {
    const f = C.forms.find((x) => x.id === t.formId);
    if (!f) throw Error("短测卷不存在。");
    let a = {
      id: text(t.id, 100),
      formId: f.id,
      startedAt: finite(t.startedAt) ? t.startedAt : 0,
      endedAt: finite(t.endedAt) ? t.endedAt : 0,
      index: Math.max(0, Math.min(11, Number.isInteger(t.index) ? t.index : 0)),
      status: t.status === "completed" ? "completed" : "active",
      familiar: !!t.familiar,
      answers: {},
      conditions: {},
      draft:
        t.draft && typeof t.draft === "object"
          ? {
              value:
                typeof t.draft.value === "number"
                  ? t.draft.value
                  : text(t.draft.value, 2000),
              index: t.draft.index,
            }
          : null,
    };
    for (const q of f.items) {
      const c = t.conditions?.[q.id];
      if (c)
        a.conditions[q.id] = {
          help: !!c.help,
          audioComplete: !!c.audioComplete,
          slow: !!c.slow,
        };
      let x = t.answers?.[q.id];
      if (!x) continue;
      a.answers[q.id] = {
        value: typeof x.value === "number" ? x.value : text(x.value, 2000),
        skip: !!x.skip,
        help: !!x.help,
        audioComplete: !!x.audioComplete,
        slow: !!x.slow,
      };
    }
    return a;
  }
  out.assessments = (raw.assessments || []).map(cleanTest);
  out.assessment = raw.assessment ? cleanTest(raw.assessment) : null;
  for (const c of raw.cards || []) {
    const u = C.units.find((x) => x.id === c.unitId);
    let i = u?.cards?.findIndex((_, j) => c.id === u.id + ":card:" + j);
    if (i === undefined || i < 0) throw Error("复习卡不存在。");
    if (!finite(c.due) || !finite(c.lastExposure))
      throw Error("复习时间无效。");
    out.cards.push({
      id: c.id,
      unitId: u.id,
      cue: u.cards[i].cue,
      target: u.cards[i].target,
      targets: u.cards[i].targets || [u.cards[i].target],
      stage: Math.min(3, Math.max(0, Number.isInteger(c.stage) ? c.stage : 0)),
      due: c.due,
      lastExposure: c.lastExposure,
    });
  }
  out.reviewLog = (raw.reviewLog || []).map((x) => ({
    id: text(x.id, 120),
    at: finite(x.at) ? x.at : 0,
    value: text(x.value, 2000),
    ok: !!x.ok,
    help: !!x.help,
    eligible: !!x.eligible,
  }));
  out.feedback = (raw.feedback || []).map((x) => ({
    at: finite(x.at) ? x.at : 0,
    text: text(x.text, 5000),
  }));
  out.planHistory = (raw.planHistory || []).map((x) => ({
    at: finite(x.at) ? x.at : 0,
    main: text(x.main, 50),
    side: text(x.side, 50),
    reason: text(x.reason, 500),
  }));
  out.routeId = (C.routes || []).some((r) => r.id === raw.routeId)
    ? raw.routeId
    : null;
  out.exposures = {};
  for (const [id, ex] of Object.entries(raw.exposures || {})) {
    if (C.units.some((u) => u.id === id) && finite(ex.first) && finite(ex.last))
      out.exposures[id] = {
        first: ex.first,
        last: ex.last,
        opens: Number.isInteger(ex.opens) ? Math.max(1, ex.opens) : 1,
      };
  }
  // Old 0.3 sessions are real exposure too; absence of the new field never makes them unseen.
  for (const session of [
    ...out.sessions,
    ...(out.active ? [out.active] : []),
  ]) {
    const id = session.unitId,
      ex = out.exposures[id];
    out.exposures[id] = {
      first: Math.min(ex?.first ?? session.startedAt, session.startedAt),
      last: Math.max(ex?.last || 0, session.updatedAt),
      opens: ex?.opens || 1,
    };
  }
  out.lastExportAt = finite(raw.lastExportAt) ? raw.lastExportAt : null;
  out.createdAt = finite(raw.createdAt) ? raw.createdAt : Date.now();
  out.settings = {
    rate: [0.75, 1, 1.25].includes(raw.settings?.rate) ? raw.settings.rate : 1,
  };
  return out;
}
