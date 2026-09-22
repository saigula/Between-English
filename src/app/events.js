export function bindEvents(ctx, groups) {
  const { $, Player, save, render } = ctx;
  const registry = { actions: {}, inputs: {}, changes: {} };
  for (const group of groups)
    for (const type of Object.keys(registry))
      for (const [key, handler] of Object.entries(group[type] || {})) {
        if (registry[type][key]) throw Error("Duplicate " + type + ": " + key);
        registry[type][key] = handler;
      }
  const dispatch = (type, key, target) => {
    const handler = registry[type][key];
    if (handler)
      Promise.resolve(handler(target)).catch((error) => {
        console.error(error);
        ctx.toast("操作未完成，请重试或导出当前记录。");
      });
  };
  document.addEventListener("click", (event) => {
    const el = event.target.closest("[data-action]");
    if (el && !el.disabled) dispatch("actions", el.dataset.action, el);
  });
  document.addEventListener("input", (event) =>
    dispatch("inputs", event.target.dataset.input, event.target),
  );
  document.addEventListener("change", (event) => {
    const t = event.target;
    dispatch(
      "changes",
      t.id === "import-file"
        ? "import-file"
        : t.dataset.check !== undefined
          ? "practice-check"
          : t.dataset.change,
      t,
    );
  });
  document.addEventListener("keydown", (ev) => {
    if (!ctx.view.modal) return;
    if (ev.key === "Escape") {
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
    }
    if (ev.key === "Tab") {
      const nodes = [
        ...$(".modal").querySelectorAll("button,input,textarea,select,a[href]"),
      ].filter((n) => !n.disabled);
      const first = nodes[0],
        last = nodes.at(-1);
      if (ev.shiftKey && document.activeElement === first) {
        ev.preventDefault();
        last?.focus();
      } else if (!ev.shiftKey && document.activeElement === last) {
        ev.preventDefault();
        first?.focus();
      }
    }
  });
  window.addEventListener("pagehide", () => {
    Player.pause();
    save();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      Player.pause();
      save();
    }
  });
  window.addEventListener("beforeunload", save);
}
