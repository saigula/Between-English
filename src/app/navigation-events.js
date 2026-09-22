export function createNavigationEvents(ctx) {
  const { $, save, navigate, render } = ctx;
  return {
    actions: {
      home: async (el) => {
        const a = el.dataset.action;

        navigate(a, { filter: "all", goal: "all", level: "all" });
        return;
      },
      methods: async (el) => {
        const a = el.dataset.action;

        navigate(a, { filter: "all", goal: "all", level: "all" });
        return;
      },
      library: async (el) => {
        const a = el.dataset.action;

        navigate(a, { filter: "all", goal: "all", level: "all" });
        return;
      },
      review: async (el) => {
        const a = el.dataset.action;

        navigate(a, { filter: "all", goal: "all", level: "all" });
        return;
      },
      profile: async (el) => {
        const a = el.dataset.action;

        navigate(a, { filter: "all", goal: "all", level: "all" });
        return;
      },
      routes: async (el) => {
        const a = el.dataset.action;

        navigate(a, { filter: "all", goal: "all", level: "all" });
        return;
      },
      nav: async (el) => {
        navigate(el.dataset.page, {
          filter: "all",
          goal: "all",
          level: "all",
        });
        return;
      },
      method: async (el) => {
        const id = el.dataset.id;

        navigate("method", { methodId: id });
        return;
      },
      "select-route": async (el) => {
        const id = el.dataset.id;

        ctx.state.routeId = id;
        save();
        navigate("routes");
        return;
      },
      filter: async (el) => {
        const val = el.dataset.value;

        ctx.view.filter = val;
        ctx.view.pageIndex = 0;
        render(true);
        return;
      },
      "goal-filter": async (el) => {
        const val = el.dataset.value;

        ctx.view.goal = val;
        ctx.view.pageIndex = 0;
        render(true);
        return;
      },
      "next-page": async (el) => {
        const a = el.dataset.action;

        ctx.view.pageIndex += a === "next-page" ? 1 : -1;
        render();
        window.scrollTo(0, 0);
        return;
      },
      "prev-page": async (el) => {
        const a = el.dataset.action;

        ctx.view.pageIndex += a === "next-page" ? 1 : -1;
        render();
        window.scrollTo(0, 0);
        return;
      },
      about: async (el) => {
        const a = el.dataset.action;

        ctx.view.modal = { type: a };
        render(true);
        return;
      },
      feedback: async (el) => {
        const a = el.dataset.action;

        ctx.view.modal = { type: a };
        render(true);
        return;
      },
      "close-modal": async (el) => {
        const focus = ctx.view.modal?.returnFocus;
        ctx.view.modal = null;
        ctx.pendingImport = null;
        render(true);
        if (focus?.action)
          [...document.querySelectorAll("[data-action]")]
            .find(
              (n) =>
                n.dataset.action === focus.action &&
                n.dataset.id === focus.id &&
                n.dataset.value === focus.value,
            )
            ?.focus();
        return;
      },
    },
    inputs: {
      search: async (t) => {
        const k = "search";

        if (k === "search") {
          ctx.view.search = t.value;
          ctx.view.pageIndex = 0;
          const pos = t.selectionStart;
          render(true);
          const inp = $('[data-input="search"]');
          inp?.focus();
          inp?.setSelectionRange(pos, pos);
        }
      },
    },
    changes: {
      "level-filter": async (t) => {
        const k = "level-filter";

        if (k === "level-filter") {
          ctx.view.level = t.value;
          ctx.view.pageIndex = 0;
          render(true);
        }
      },
      "method-filter": async (t) => {
        const k = "method-filter";

        if (k === "method-filter") {
          ctx.view.filter = t.value;
          ctx.view.pageIndex = 0;
          render(true);
        }
      },
    },
  };
}
