export function createReviewEvents(ctx) {
  const { E, save, toast, navigate, render } = ctx;
  return {
    actions: {
      "review-tab": async (el) => {
        const val = el.dataset.value;

        ctx.view.tab = val;
        ctx.view.pageIndex = 0;
        render();
        return;
      },
      "review-card": async (el) => {
        const id = el.dataset.id;

        const c = ctx.state.cards.find((x) => x.id === id);
        ctx.view.review = {
          id,
          text: "",
          help: false,
          early: c.due > Date.now(),
          result: null,
        };
        navigate("review-card");
        return;
      },
      "review-reveal": async (el) => {
        ctx.view.review.help = true;
        const c = ctx.state.cards.find((x) => x.id === ctx.view.review.id);
        c.lastExposure = Date.now();
        c.due = Math.max(c.due, Date.now() + E.DAY);
        save();
        render(true);
        return;
      },
      "review-submit": async (el) => {
        if (!ctx.view.review.text.trim()) {
          toast("先写出一次尝试，或回到列表稍后再练。");
          return;
        }
        const idx = ctx.state.cards.findIndex(
          (x) => x.id === ctx.view.review.id,
        );
        const r = E.review(
          ctx.state.cards[idx],
          ctx.view.review.text,
          ctx.view.review.help,
          Date.now(),
        );
        ctx.state.cards[idx] = r.card;
        ctx.state.reviewLog.push(r.event);
        ctx.view.review.result = r.event;
        save();
        render(true);
        return;
      },
      "session-report": async (el) => {
        const id = el.dataset.id;

        ctx.view.result = ctx.state.sessions.find((x) => x.id === id);
        E.exposeUnit(ctx.state, ctx.view.result.unitId, Date.now());
        save();
        navigate("result");
        return;
      },
    },
    inputs: {
      "review-answer": async (t) => {
        const k = "review-answer";

        if (k === "review-answer") {
          ctx.view.review.text = t.value;
        }
      },
    },
    changes: {},
  };
}
