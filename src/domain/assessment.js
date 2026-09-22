import { normal } from "./evaluation.js";
export function assessmentStats(run, C) {
  const f = C.forms.find((f) => f.id === run?.formId);
  let result = {};
  for (const dim of ["listening", "reading", "structure", "recall"]) {
    const items = f?.items.filter((x) => x.dimension === dim) || [];
    let n = 0,
      k = 0,
      assisted = 0;
    for (const it of items) {
      const r = run.answers?.[it.id];
      if (!r || r.skip) continue;
      if (dim === "listening" && (!r.audioComplete || r.help || r.slow)) {
        assisted++;
        continue;
      }
      let correct =
        it.type === "choice"
          ? r.value === it.answer
          : it.answer.some((x) => normal(x) === normal(r.value));
      n++;
      if (correct) k++;
    }
    result[dim] = { n, k, assisted, ratio: n >= 2 ? k / n : null };
  }
  return result;
}

export function chooseForm(S, C) {
  const f = C.forms.find((f) => !S.seenForms[f.id]);
  return { form: f || C.forms[0], familiar: !f };
}
