export function normal(v) {
  return String(v ?? "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[.,!?;:，。！？；："]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function evaluate(step, value) {
  if (["choice", "dialogue", "evidence"].includes(step.type))
    return Number.isInteger(value) && step.answers.includes(value);
  if (step.type === "recall")
    return (
      typeof value === "string" &&
      step.targets.some((t) => normal(t) === normal(value))
    );
  if (step.type === "order")
    return (
      Array.isArray(value) &&
      value.length === step.order.length &&
      value.every((n, i) => n === step.order[i])
    );
  return null; // Never grade an open response, audio practice, or self-report.
}
