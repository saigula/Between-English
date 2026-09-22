export function renderApplication(ctx, keep = false) {
  const {
    $,
    E,
    Player,
    record,
    save,
    saveAssessmentCondition,
    home,
    methods,
    methodPage,
    library,
    setup,
    planPage,
    routesPage,
    reviewPage,
    profilePage,
    resultPage,
    reviewCardPage,
    assessmentReport,
    practice,
    assessment,
    shell,
    modal,
  } = ctx;
  const V = ctx.view,
    S = ctx.state;
  const oldScroll = window.scrollY;
  const focused = document.activeElement,
    focusAction = focused?.dataset?.action,
    focusValue = focused?.dataset?.value,
    focusId = focused?.dataset?.id;
  if (V.modal && !V.modal.returnFocus)
    V.modal.returnFocus = {
      action: focusAction,
      value: focusValue,
      id: focusId,
    };
  document.body.classList.toggle(
    "practice-mode",
    ["practice", "assessment"].includes(V.page),
  );
  const views = {
    home,
    methods,
    method: methodPage,
    library,
    setup,
    plan: planPage,
    routes: routesPage,
    review: reviewPage,
    profile: profilePage,
    result: resultPage,
    "review-card": reviewCardPage,
    "assessment-report": assessmentReport,
  };
  let html = ["practice", "assessment"].includes(V.page)
    ? V.page === "practice"
      ? practice()
      : assessment()
    : shell((views[V.page] || home)());
  $("#app").innerHTML = html + modal();
  document.title =
    ($("#app h1")?.textContent || "多种练法") + " · 句间 Between";
  const aud = $("[data-audio-id]");
  if (aud && Player.id !== aud.dataset.audioId) {
    Player.set(aud.dataset.audioId);
    Player.limit = 1;
  }
  if (aud) {
    const loop = $('[data-change="audio-loop"]');
    if (loop) loop.value = String(Player.limit);
    Player.sync();
  }
  if (V.modal) {
    document
      .querySelectorAll("#app > :not(.modal-wrap)")
      .forEach((n) => (n.inert = true));
  }
  if (V.modal) {
    setTimeout(() => $(".modal button,.modal textarea")?.focus(), 0);
  } else if (!keep) {
    $("h1")?.focus({ preventScroll: true });
  }
  if (keep) {
    window.scrollTo(0, oldScroll);
    if (!V.modal && focusAction) {
      const target = [...document.querySelectorAll("[data-action]")].find(
        (n) =>
          n.dataset.action === focusAction &&
          n.dataset.value === focusValue &&
          n.dataset.id === focusId &&
          !n.disabled,
      );
      target?.focus({ preventScroll: true });
    }
  }
  document.querySelectorAll("[data-help]").forEach((d) =>
    d.addEventListener("toggle", () => {
      if (!d.open) return;
      if (V.page === "practice") {
        const r = record();
        r.help = true;
        E.exposeCards(S, S.active.unitId, Date.now());
        save();
      }
      if (V.page === "assessment") {
        V.assessmentHelp = true;
        saveAssessmentCondition();
      }
    }),
  );
}
