export function fresh(now = Date.now()) {
  return {
    schema: 3,
    profile: null,
    plan: null,
    active: null,
    sessions: [],
    assessments: [],
    assessment: null,
    seenForms: {},
    cards: [],
    reviewLog: [],
    planHistory: [],
    feedback: [],
    routeId: null,
    exposures: {},
    lastExportAt: null,
    settings: { rate: 1 },
    createdAt: now,
  };
}

export function newSession(unit, now = Date.now()) {
  return {
    id: "s-" + now + "-" + Math.random().toString(36).slice(2, 7),
    unitId: unit.id,
    method: unit.method,
    startedAt: now,
    updatedAt: now,
    stepIndex: 0,
    status: "active",
    records: {},
    contentRevision: unit.contentRevision || 1,
  };
}

export function newRecord() {
  return {
    text: "",
    note: "",
    attempts: [],
    help: false,
    revealed: false,
    checks: [],
    audioStarts: 0,
    audioComplete: 0,
    audioSlow: false,
    done: false,
    skipped: false,
    order: [],
    firstText: null,
    textHistory: [],
  };
}
