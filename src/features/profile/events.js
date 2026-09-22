export function createProfileEvents(ctx) {
  const { C, E, save, toast, navigate, render } = ctx;
  return {
    actions: {
      setup: async (el) => {
        navigate("setup", {
          profileStep: 0,
          draft: ctx.state.profile
            ? { ...ctx.state.profile }
            : { level: null, goal: null, focus: "balanced", minutes: 15 },
        });
        return;
      },
      "profile-level": async (el) => {
        const val = el.dataset.value;

        ctx.view.draft.level = Number(val);
        render(true);
        return;
      },
      "profile-goal": async (el) => {
        const val = el.dataset.value;

        ctx.view.draft.goal = val;
        render(true);
        return;
      },
      "profile-focus": async (el) => {
        const val = el.dataset.value;

        ctx.view.draft.focus = val;
        render(true);
        return;
      },
      "profile-time": async (el) => {
        const val = el.dataset.value;

        ctx.view.draft.minutes = Number(val);
        render(true);
        return;
      },
      "profile-prev": async (el) => {
        ctx.view.profileStep--;
        render();
        return;
      },
      "profile-next": async (el) => {
        if (ctx.view.profileStep < 2) {
          ctx.view.profileStep++;
          render();
          window.scrollTo(0, 0);
        } else {
          ctx.state.profile = { ...ctx.view.draft };
          ctx.view.candidate = E.recommend(
            ctx.state.profile,
            C,
            ctx.state.assessments.at(-1),
          );
          save();
          navigate("plan");
        }
        return;
      },
      plan: async (el) => {
        ctx.view.candidate = E.recommend(
          ctx.state.profile,
          C,
          ctx.state.assessments.at(-1),
        );
        navigate(ctx.state.profile ? "plan" : "setup");
        return;
      },
      "apply-plan": async (el) => {
        ctx.state.routeId = null;
        ctx.state.plan =
          ctx.view.candidate ||
          ctx.state.plan ||
          E.recommend(ctx.state.profile, C);
        ctx.state.planHistory.push({
          at: Date.now(),
          main: ctx.state.plan.main,
          side: ctx.state.plan.side,
          reason: ctx.state.plan.source,
        });
        save();
        navigate("home");
        return;
      },
      "set-method": async (el) => {
        const id = el.dataset.id;

        if (!ctx.state.profile) {
          toast("先选择基础与用途，再保留主练法。");
          navigate("setup");
          return;
        }
        let p = E.recommend(ctx.state.profile, C, ctx.state.assessments.at(-1));
        ctx.state.routeId = null;
        ctx.state.plan = {
          ...p,
          main: id,
          side: p.main === id ? p.side : p.main,
        };
        ctx.state.planHistory.push({
          at: Date.now(),
          main: id,
          side: ctx.state.plan.side,
          reason: "学习者主动选择",
        });
        save();
        toast("主练法已更新。");
        navigate("home");
        return;
      },
      reconsider: async (el) => {
        if (!ctx.state.profile) {
          navigate("setup");
          return;
        }
        ctx.view.candidate = E.recommend(
          ctx.state.profile,
          C,
          ctx.state.assessments.at(-1),
        );
        navigate("plan");
        return;
      },
    },
    inputs: {},
    changes: {},
  };
}
