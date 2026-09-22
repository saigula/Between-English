import { DAY } from "./constants.js";
import { exposeCards } from "./review.js";
export function readiness(unit, S, C, now = Date.now()) {
  const spec = unit.transfer;
  const required = spec?.requires || unit.prerequisites || [];
  const completed = S.sessions.filter((x) => x.status === "completed");
  const missing = required.filter(
    (id) => !completed.some((x) => x.unitId === id),
  );
  const baseTimes = required.flatMap((id) => [
    ...completed
      .filter((x) => x.unitId === id)
      .map((x) => x.completedAt || x.updatedAt),
    S.exposures?.[id]?.last || 0,
  ]);
  const basis = Math.max(0, ...baseTimes);
  const prior = Math.max(
    S.exposures?.[unit.id]?.last || 0,
    ...S.sessions
      .filter((x) => x.unitId === unit.id)
      .map((x) => x.updatedAt || x.startedAt),
    S.active?.unitId === unit.id ? S.active.startedAt : 0,
  );
  const due = spec && basis ? basis + spec.delayDays * DAY : null;
  return {
    missing,
    due,
    priorExposure: prior || null,
    familiar: !!prior,
    eligible: !!spec && !missing.length && !!due && now >= due && !prior,
    basis,
  };
}

export function exposeUnit(S, id, now) {
  S.exposures = S.exposures || {};
  const old = S.exposures[id];
  S.exposures[id] = {
    first: old?.first || now,
    last: now,
    opens: (old?.opens || 0) + 1,
  };
  exposeCards(S, id, now);
}

export function routeProgress(route, S, C, now = Date.now()) {
  const done = new Set(
    S.sessions.filter((s) => s.status === "completed").map((s) => s.unitId),
  );
  const units = route.units.map((id) => C.units.find((u) => u.id === id));
  const stages = units.map((u) => ({
    unit: u,
    complete: done.has(u.id),
    ...readiness(u, S, C, now),
  }));
  return {
    units,
    stages,
    completed: units.filter((u) => done.has(u.id)).length,
    next: units.find((u) => !done.has(u.id)) || null,
  };
}
