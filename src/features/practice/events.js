export function createPracticeEvents(ctx) {
  const {
    $,
    tm,
    E,
    A,
    record,
    currentStep,
    save,
    toast,
    navigate,
    render,
    practiceFooter,
    moveStep,
    startUnit,
    resumeSaved,
    submitStep,
    Player,
  } = ctx;
  return {
    actions: {
      "repair-step": async (el) => {
        const id = el.dataset.id;

        const source = ctx.state.sessions.find((s) => s.id === id);
        if (source)
          startUnit(source.unitId, false, {
            sessionId: id,
            stepId: el.dataset.step,
          });
        return;
      },
      "start-preview": async (el) => {
        const id = el.dataset.id;

        startUnit(id, true, null, true);
        return;
      },
      "resume-saved": async (el) => {
        const id = el.dataset.id;

        const old = ctx.state.sessions.find(
          (s) => s.id === id && s.status === "paused",
        );
        if (!old) return;
        if (ctx.state.active) {
          ctx.view.modal = { type: "resume-saved", id };
          render(true);
          return;
        }
        resumeSaved(id);
        return;
      },
      "resume-saved-confirm": async (el) => {
        const id = el.dataset.id;

        resumeSaved(id);
        return;
      },
      start: async (el) => {
        const id = el.dataset.id;

        startUnit(id);
        return;
      },
      "switch-confirm": async (el) => {
        const id = el.dataset.id;

        startUnit(id, true, ctx.view.modal?.repair);
        return;
      },
      resume: async (el) => {
        if (ctx.state.active) navigate("practice", { segment: 0 });
        return;
      },
      "pause-session": async (el) => {
        ctx.state.active.updatedAt = Date.now();
        save();
        navigate("home");
        return;
      },
      "step-next": async (el) => {
        moveStep(1);
        return;
      },
      "step-back": async (el) => {
        moveStep(-1);
        return;
      },
      choose: async (el) => {
        const val = el.dataset.value;

        ctx.view.choice = Number(val);
        render(true);
        return;
      },
      submit: async (el) => {
        submitStep();
        return;
      },
      "skip-step": async (el) => {
        const r = record();
        r.skipped = true;
        r.done = true;
        save();
        moveStep(1);
        return;
      },
      "oral-done": async (el) => {
        record().reviewed = true;
        save();
        render(true);
        return;
      },
      "dialogue-help": async (el) => {
        record().help = true;
        ctx.view.choice = currentStep().answers[0];
        save();
        render(true);
        toast("示范已选中，读一遍后再确认。");
        return;
      },
      "recall-help": async (el) => {
        record().help = true;
        record().revealed = true;
        E.exposeCards(ctx.state, ctx.state.active.unitId, Date.now());
        save();
        render(true);
        return;
      },
      "order-add": async (el) => {
        const val = el.dataset.value;

        record().order.push(Number(val));
        save();
        render(true);
        return;
      },
      "order-remove": async (el) => {
        const val = el.dataset.value;

        record().order = record().order.filter((x) => x !== Number(val));
        save();
        render(true);
        return;
      },
      "order-reset": async (el) => {
        record().order = [];
        save();
        render(true);
        return;
      },
      "segment-next": async (el) => {
        const a = el.dataset.action;

        ctx.view.segment += a === "segment-next" ? 1 : -1;
        Player.set(currentStep().audio);
        render(true);
        return;
      },
      "segment-prev": async (el) => {
        const a = el.dataset.action;

        ctx.view.segment += a === "segment-next" ? 1 : -1;
        Player.set(currentStep().audio);
        render(true);
        return;
      },
      "segment-play": async (el) => {
        const st = currentStep(),
          bounds = A[st.audio]?.segments[ctx.view.segment];
        if (bounds) {
          Player.set(st.audio, bounds.start, bounds.end);
          Player.limit = 1;
          await Player.play();
        }
        return;
      },
      practiced: async (el) => {
        record().practiceCount = (record().practiceCount || 0) + 1;
        save();
        render(true);
        return;
      },
      "timer-start": async (el) => {
        clearInterval(ctx.timer.id);
        ctx.timer.started = Date.now();
        const tick = () => {
          const t = $("[data-timer]");
          if (t) t.textContent = tm((Date.now() - ctx.timer.started) / 1000);
        };
        tick();
        ctx.timer.id = setInterval(tick, 500);
        return;
      },
      "timer-stop": async (el) => {
        clearInterval(ctx.timer.id);
        const t = $("[data-timer]");
        if (t) t.textContent = "已关闭计时";
        return;
      },
    },
    inputs: {
      answer: async (t) => {
        const k = "answer";

        if (k === "answer" && ctx.state.active) {
          record().text = t.value.slice(0, 12000);
          save();
          const foot = $(".practice-footer");
          if (foot) foot.innerHTML = practiceFooter();
        }
      },
      note: async (t) => {
        const k = "note";

        if (k === "note" && ctx.state.active) {
          record().note = t.value.slice(0, 12000);
          save();
        }
      },
    },
    changes: {
      "practice-check": async (t) => {
        if (t.dataset.check !== undefined && ctx.state.active) {
          const n = Number(t.dataset.check),
            r = record();
          r.checks = t.checked
            ? [...new Set([...r.checks, n])]
            : r.checks.filter((x) => x !== n);
          save();
        }
      },
    },
  };
}
