// 墨墨的互动：眼睛看向指针（或最后一次触碰处），点一下转一圈。
// 一个全局监听器，只读取可见的角色；不写存储、不碰音频。
export function mountMascots(root = document) {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let frame = 0,
    x = innerWidth / 2,
    y = innerHeight / 3;
  function look() {
    frame = 0;
    for (const el of root.querySelectorAll("[data-momo]")) {
      const box = el.getBoundingClientRect();
      if (!box.width || box.bottom < 0 || box.top > innerHeight) continue;
      const dx = x - (box.left + box.width / 2);
      const dy = y - (box.top + box.height * 0.55);
      const d = Math.max(1, Math.hypot(dx, dy));
      const reach = Math.min(1, d / 160);
      el.style.setProperty("--lx", ((dx / d) * reach).toFixed(2));
      el.style.setProperty("--ly", ((dy / d) * reach).toFixed(2));
    }
  }
  const follow = (e) => {
    x = e.clientX;
    y = e.clientY;
    if (!frame && !reduced.matches) frame = requestAnimationFrame(look);
  };
  addEventListener("pointermove", follow, { passive: true });
  addEventListener("pointerdown", follow, { passive: true });
  root.addEventListener("click", (e) => {
    const momo = e.target.closest?.("[data-momo]");
    if (!momo || reduced.matches) return;
    momo.classList.remove("is-poked");
    void momo.offsetWidth;
    momo.classList.add("is-poked");
    momo.addEventListener(
      "animationend",
      () => momo.classList.remove("is-poked"),
      { once: true },
    );
  });
}
