import { assessmentStats } from "./assessment.js";
const base = {
  general: ["reading", "chunks", "intensive"],
  school: ["grammar", "reading", "shadow"],
  exam: ["scan", "grammar", "reading", "writing"],
  travel: ["dialogue", "chunks", "sound"],
  settle: ["dialogue", "reading", "scan"],
  work: ["writing", "retell", "dialogue", "intensive"],
  media: ["extensive", "reading", "reason"],
};
export function recommend(profile, C, assessment = null) {
  const p = profile || {
      level: 1,
      goal: "general",
      focus: "balanced",
      minutes: 15,
    },
    scores = {},
    why = {};
  const pref =
    p.level === 0 && p.focus === "balanced"
      ? ["sound", "chunks", "grammar"]
      : base[p.goal] || base.general;
  const stat =
    assessment?.status === "completed" ? assessmentStats(assessment, C) : null;
  for (const m of C.methods) {
    if (!m.levels.includes(p.level) || !C.units.some((u) => u.method === m.id))
      continue;
    let score = 2;
    let reasons = [];
    const at = pref.indexOf(m.id);
    if (at >= 0) {
      score += 9 - at * 2;
      reasons.push("贴近你选择的使用用途");
    }
    if (p.focus === m.skill) {
      score += 14;
      reasons.push("对应你现在最想练的能力");
    }
    if (m.secondary.includes(p.focus)) {
      score += 3;
    }
    if (m.minutes <= p.minutes) score += 2;
    if (stat) {
      const dim = {
        listening: "listening",
        reading: "reading",
        grammar: "structure",
        vocabulary: "structure",
      }[m.skill];
      if (
        dim &&
        stat[dim]?.ratio !== null &&
        stat[dim]?.n >= 3 &&
        stat[dim].ratio < 0.5
      ) {
        score += 6;
        reasons.push("最近短测在这个方向有可复查的困难");
      }
      if (
        m.id === "sound" &&
        stat.reading.n >= 3 &&
        stat.listening.n >= 3 &&
        stat.reading.ratio !== null &&
        stat.listening.ratio !== null &&
        stat.reading.ratio - stat.listening.ratio >= 0.3
      ) {
        score += 7;
        reasons.push("本次读文比听辨顺利，可试声音对照");
      }
    }
    scores[m.id] = score;
    why[m.id] = reasons.length ? reasons : ["作为当前基础的另一种练习方式"];
  }
  const ranked = Object.keys(scores).sort(
    (a, b) =>
      scores[b] - scores[a] ||
      C.methods.findIndex((x) => x.id === a) -
        C.methods.findIndex((x) => x.id === b),
  );
  let main = ranked[0] || "chunks";
  let side =
    ranked.find(
      (id) =>
        id !== main &&
        C.methods.find((x) => x.id === id).skill !==
          C.methods.find((x) => x.id === main).skill,
    ) ||
    ranked[1] ||
    "reading";
  return {
    main,
    side,
    reasons: why[main],
    source:
      stat && Object.values(stat).some((x) => x.ratio !== null)
        ? "自述与有效短测样本"
        : "基础、用途与练习意愿（自述）",
    level: p.level,
    createdAt: Date.now(),
  };
}
