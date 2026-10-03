// Page-scoped effects: no audio, persistence, timers or global animation loop.
export function mountWelcome(root) {
  const controller = new AbortController();
  const options = { signal: controller.signal };
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const scene = root.querySelector(".portal-scene");
  const journey = root.querySelector(".paper-journey");
  const object = root.querySelector(".journey-object");
  const steps = [...root.querySelectorAll("[data-journey-step]")];
  let frame = 0;
  function update() {
    frame = 0;
    const target = innerHeight * 0.57;
    let index = 0;
    for (const step of steps) {
      if (step.getBoundingClientRect().top <= target)
        index = Number(step.dataset.journeyStep);
    }
    object.dataset.scene = index;
    root.querySelector("#journey-count").textContent = `0${index + 1} / 04`;
    root
      .querySelectorAll("[data-journey-go]")
      .forEach((b) =>
        b.setAttribute(
          "aria-pressed",
          String(Number(b.dataset.journeyGo) === index),
        ),
      );
    const rect = journey.getBoundingClientRect();
    const progress = Math.max(
      0,
      Math.min(
        1,
        (innerHeight * 0.6 - rect.top) /
          Math.max(1, rect.height - innerHeight * 0.4),
      ),
    );
    journey.style.setProperty("--journey-progress", progress);
    const hero = root.querySelector(".portal-hero").getBoundingClientRect();
    scene.style.setProperty(
      "--scroll-depth",
      reduced.matches ? 0 : Math.max(0, Math.min(1, -hero.top / innerHeight)),
    );
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(update);
  }
  window.addEventListener("scroll", schedule, { ...options, passive: true });
  window.addEventListener("resize", schedule, options);
  reduced.addEventListener(
    "change",
    () => {
      scene.style.setProperty("--tilt-x", "0deg");
      scene.style.setProperty("--tilt-y", "0deg");
      schedule();
    },
    options,
  );
  scene.addEventListener(
    "pointermove",
    (e) => {
      if (reduced.matches || e.pointerType !== "mouse") return;
      const r = scene.getBoundingClientRect();
      scene.style.setProperty(
        "--tilt-y",
        `${((e.clientX - r.left) / r.width - 0.5) * 9}deg`,
      );
      scene.style.setProperty(
        "--tilt-x",
        `${-((e.clientY - r.top) / r.height - 0.5) * 7}deg`,
      );
    },
    options,
  );
  scene.addEventListener(
    "pointerleave",
    () => {
      scene.style.setProperty("--tilt-x", "0deg");
      scene.style.setProperty("--tilt-y", "0deg");
    },
    options,
  );
  root.addEventListener(
    "click",
    (e) => {
      const scroll = e.target.closest("[data-landing-scroll]");
      const tab = e.target.closest("[data-journey-go]");
      if (scroll || tab) {
        const target = tab ? steps[Number(tab.dataset.journeyGo)] : steps[0];
        target.scrollIntoView({
          behavior: reduced.matches ? "instant" : "smooth",
          block: "center",
        });
        target.focus({ preventScroll: true });
      }
      const reveal = e.target.closest("[data-landing-reveal]");
      if (reveal) {
        const original = root.querySelector(".memory-original");
        original.hidden = !original.hidden;
        reveal.setAttribute("aria-expanded", String(!original.hidden));
        reveal.textContent = original.hidden ? "看看原文 ↗" : "收起原文 ↑";
      }
    },
    options,
  );
  update();
  return () => {
    controller.abort();
    cancelAnimationFrame(frame);
  };
}
