// Local presentation only: browsing recommendations never starts audio or saves progress.
// 书斋的触感：在卡片或按钮上按下，留下一滴晕开的墨。
function mountInk(root, signal) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  root.addEventListener(
    "pointerdown",
    (e) => {
      const host = e.target.closest(
        ".shelf-card, .editor-pick, .study-hub .button, .fan-rib",
      );
      if (!host) return;
      const box = host.getBoundingClientRect();
      const drop = document.createElement("span");
      drop.className = "ink-drop";
      drop.setAttribute("aria-hidden", "true");
      drop.style.left = `${e.clientX - box.left}px`;
      drop.style.top = `${e.clientY - box.top}px`;
      host.append(drop);
      drop.addEventListener("animationend", () => drop.remove(), {
        once: true,
      });
    },
    { signal, passive: true },
  );
}

// 折扇轮播：五片扇骨即导航；自动翻页，指向、聚焦、切到后台或减少动态效果时停下。
export function mountLibrary(root) {
  const page = new AbortController();
  const signal = page.signal;
  mountInk(root, signal);
  const carousel = root.querySelector("[data-library-carousel]");
  if (!carousel) return () => page.abort();
  const track = carousel.querySelector("[data-carousel-track]");
  const slides = [...carousel.querySelectorAll("[data-carousel-slide]")];
  const ribs = [...carousel.querySelectorAll("[data-carousel-go]")];
  const pause = carousel.querySelector("[data-carousel-pause]");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const hasContinue = !!root.querySelector(".discovery-resume .primary");
  let index = 0,
    timer = 0,
    held = false,
    stopped = reduced.matches;
  function update(next) {
    index = Math.max(0, Math.min(slides.length - 1, next));
    carousel.style.setProperty("--active", String(index));
    slides.forEach((slide, i) => {
      const active = i === index;
      if (!active && slide.contains(document.activeElement))
        track.focus({ preventScroll: true });
      slide.dataset.active = String(active);
      slide.inert = !active;
      slide.setAttribute("aria-hidden", String(!active));
      const link = slide.querySelector("[data-recommendation-listen]");
      link?.classList.toggle("primary", active && !hasContinue);
      link?.classList.toggle("secondary", !active || hasContinue);
    });
    ribs.forEach((rib, i) => {
      rib.setAttribute("aria-current", String(i === index));
      rib.style.setProperty("--d", String(i - index));
    });
    carousel.querySelector("[data-carousel-status]").textContent =
      `${index + 1} / ${slides.length}`;
    carousel.querySelector('[data-carousel-step="-1"]').disabled = index === 0;
    carousel.querySelector('[data-carousel-step="1"]').disabled =
      index === slides.length - 1;
  }
  function schedule() {
    clearTimeout(timer);
    pause.setAttribute("aria-pressed", String(stopped));
    pause.textContent = stopped ? "自动播放" : "暂停";
    pause.setAttribute("aria-label", stopped ? "继续自动轮播" : "暂停自动轮播");
    if (stopped || held || document.hidden) return;
    timer = setTimeout(() => {
      update((index + 1) % slides.length);
      schedule();
    }, 5200);
  }
  const go = (next) => {
    update(next);
    schedule();
  };
  carousel.addEventListener(
    "click",
    (event) => {
      const step = event.target.closest("[data-carousel-step]");
      const rib = event.target.closest("[data-carousel-go]");
      if (step) go(index + Number(step.dataset.carouselStep));
      if (rib) go(Number(rib.dataset.carouselGo));
      if (event.target.closest("[data-carousel-pause]")) {
        stopped = !stopped;
        schedule();
      }
    },
    { signal },
  );
  track.addEventListener(
    "keydown",
    (event) => {
      if (event.target !== track) return;
      const next = {
        ArrowLeft: index - 1,
        ArrowRight: index + 1,
        Home: 0,
        End: slides.length - 1,
      }[event.key];
      if (next !== undefined) {
        event.preventDefault();
        go(next);
      }
    },
    { signal },
  );
  // Hovering or focusing anywhere in the carousel holds the current page.
  const hold = (value) => () => {
    held = value;
    schedule();
  };
  carousel.addEventListener("pointerenter", hold(true), { signal });
  carousel.addEventListener("pointerleave", hold(false), { signal });
  carousel.addEventListener("focusin", hold(true), { signal });
  carousel.addEventListener(
    "focusout",
    (e) => {
      if (!carousel.contains(e.relatedTarget)) hold(false)();
    },
    { signal },
  );
  document.addEventListener("visibilitychange", schedule, { signal });
  reduced.addEventListener(
    "change",
    () => {
      stopped = reduced.matches || stopped;
      schedule();
    },
    { signal },
  );
  update(0);
  schedule();
  return () => {
    page.abort();
    clearTimeout(timer);
  };
}

// 万卷：数字从零数到实际数量；只是呈现，不写任何记录。
export function mountCatalog(root) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return () => {};
  const frames = [];
  for (const el of root.querySelectorAll("[data-count]")) {
    const target = Number(el.dataset.count);
    const start = performance.now();
    const tick = (now) => {
      const t = Math.min(1, (now - start) / 900);
      el.textContent = String(Math.round(target * (1 - (1 - t) ** 3)));
      if (t < 1) frames.push(requestAnimationFrame(tick));
    };
    frames.push(requestAnimationFrame(tick));
  }
  return () => frames.forEach(cancelAnimationFrame);
}
