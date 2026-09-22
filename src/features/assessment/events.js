export function createAssessmentEvents(ctx) {
  const {
    $,
    C,
    E,
    save,
    navigate,
    render,
    nextAssessment,
    resetAssVars,
    saveAssessmentCondition,
  } = ctx;
  return {
    actions: {
      "assessment-start": async (el) => {
        if (!ctx.state.assessment) {
          const chosen = E.chooseForm(ctx.state, C);
          ctx.state.seenForms[chosen.form.id] = Date.now();
          ctx.state.assessment = {
            id: "t-" + Date.now(),
            formId: chosen.form.id,
            index: 0,
            answers: {},
            familiar: chosen.familiar,
            startedAt: Date.now(),
            status: "active",
          };
        }
        resetAssVars();
        if (
          ctx.state.assessment.interruptedIndex === ctx.state.assessment.index
        )
          ctx.view.assessmentHelp = true;
        save();
        navigate("assessment");
        return;
      },
      "assessment-pause": async (el) => {
        saveAssessmentCondition();
        save();
        navigate("profile");
        return;
      },
      "assess-choose": async (el) => {
        const val = el.dataset.value;

        ctx.view.assessmentChoice = Number(val);
        saveAssessmentCondition();
        render(true);
        return;
      },
      "assess-next": async (el) => {
        nextAssessment();
        return;
      },
      "assess-skip": async (el) => {
        nextAssessment(true);
        return;
      },
      "assessment-report": async (el) => {
        const id = el.dataset.id;

        ctx.view.report =
          ctx.state.assessments.find((x) => x.id === id) ||
          ctx.state.assessments.at(-1);
        navigate("assessment-report");
        return;
      },
    },
    inputs: {
      "assessment-answer": async (t) => {
        const k = "assessment-answer";

        if (k === "assessment-answer") {
          ctx.view.assessmentText = t.value.slice(0, 2000);
          saveAssessmentCondition();
          const b = $('[data-action="assess-next"]');
          if (b) b.disabled = !t.value.trim();
        }
      },
    },
    changes: {},
  };
}
