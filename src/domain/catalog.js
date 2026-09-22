export function materialStatus(u, profile, sessions = []) {
  const repeated = sessions.some(
    (s) => s.unitId === u.id && s.status === "completed",
  );
  const mismatch = !!profile && u.level !== profile.level;
  const goalMismatch = !!profile && u.goal !== profile.goal;
  const notes = [];
  if (repeated) notes.push("这是已完成材料的同题复练。");
  if (mismatch) notes.push("这是其他基础的体验样本，与自述基础不完全匹配。");
  if (goalMismatch) notes.push("这是其他用途的情境样本，可自行选择是否尝试。");
  return { repeated, mismatch, goalMismatch, note: notes.join("") };
}

export function pickUnit(method, profile, sessions, C) {
  const p = profile || { level: 1, goal: "general" },
    done = new Set(
      sessions.filter((x) => x.status === "completed").map((x) => x.unitId),
    );
  const units = C.units.filter((u) => u.method === method),
    fresh = units.filter((u) => !done.has(u.id));
  return (fresh.length ? fresh : units).slice().sort((a, b) => {
    const distance = (u) => Math.abs(u.level - p.level);
    return (
      distance(a) - distance(b) ||
      Number(b.goal === p.goal) - Number(a.goal === p.goal) ||
      Number(b.origin === "original-v03") - Number(a.origin === "original-v03")
    );
  })[0];
}
