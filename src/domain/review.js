import { DAY } from "./constants.js";
import { normal } from "./evaluation.js";
export function upsertCards(S, unit, now) {
  for (const [i, c] of (unit.cards || []).entries()) {
    const id = unit.id + ":card:" + i;
    const prev = S.cards.find((x) => x.id === id);
    if (prev) {
      prev.lastExposure = now;
      prev.due = Math.max(prev.due, now + DAY);
    } else
      S.cards.push({
        id,
        unitId: unit.id,
        cue: c.cue,
        target: c.target,
        targets: c.targets || [c.target],
        stage: 0,
        due: now + DAY,
        lastExposure: now,
      });
  }
}

export function review(card, value, help, now) {
  let ok = (card.targets || [card.target]).some(
    (t) => normal(t) === normal(value),
  );
  const eligible = now >= card.due && now - card.lastExposure >= DAY && !help;
  let stage = eligible
    ? ok
      ? Math.min((card.stage || 0) + 1, 3)
      : 0
    : card.stage || 0;
  return {
    card: {
      ...card,
      stage,
      lastExposure: now,
      due: eligible
        ? now + [1, 3, 7, 14][stage] * DAY
        : Math.max(card.due, now + DAY),
    },
    event: {
      id: card.id,
      at: now,
      ok,
      help,
      eligible,
      value: String(value).slice(0, 2000),
    },
  };
}

export function exposeCards(S, unitId, now) {
  for (const c of S.cards.filter((c) => c.unitId === unitId)) {
    c.lastExposure = now;
    c.due = Math.max(c.due, now + DAY);
  }
}
