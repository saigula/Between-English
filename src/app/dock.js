// 浮动播放器：唯一的 #player 节点。听读室里嵌入左栏（手机沉到页面底部），
// 离开时放回页面上浮动。移动同一节点，播放与监听都不中断。
// 这里只管位置、收起、拖动、页脚让位与音量显示；播放本身由 infrastructure/player 负责。
export function createDock($) {
  let closed = false,
    collapsed = false,
    dockPos = null,
    tokenPos = null,
    tipTimer;
  function showVolume(state) {
    if (!state) return;
    const quiet = state.muted || state.volume === 0;
    $("mute").setAttribute("aria-pressed", String(quiet));
    $("mute").setAttribute("aria-label", quiet ? "取消静音" : "静音");
    $("mute").textContent = quiet ? "取消静音" : "静音";
    $("player").dataset.quiet = String(quiet);
    $("volume").value = String(state.muted ? 0 : state.volume);
  }
  // 播放器浮在页面上，页脚末行只为真正挡住它的部分让位：
  // 播放器靠在一侧且旁边还放得下一行字，就把字挪到旁边；否则才垫出播放器本身的高度。
  function fitFooter() {
    const dock = $("player");
    const fine = document.querySelector(".footer-fine");
    const body = document.body.style;
    for (const name of ["--fine-l", "--fine-r", "--dock-pad"])
      body.removeProperty(name);
    if (dock.hidden || dock.parentElement !== $("app") || !fine) return;
    const d = dock.getBoundingClientRect();
    const f = fine.getBoundingClientRect();
    if (
      d.bottom < innerHeight - 18 - f.height ||
      d.right < f.left ||
      d.left > f.right
    )
      return;
    // 收起的小像只占一角：窄屏上旁边留得下一百多像素就让字绕开，
    // 不再为它垫出整条空白。
    const room = collapsed ? 120 : 220;
    if (d.left - f.left >= room)
      body.setProperty("--fine-r", `${Math.ceil(f.right - d.left + 12)}px`);
    else if (f.right - d.right >= room)
      body.setProperty("--fine-l", `${Math.ceil(d.right - f.left + 12)}px`);
    else
      body.setProperty("--dock-pad", `${Math.ceil(innerHeight - d.top + 8)}px`);
  }
  // 浮动播放器可以按住把手拖到任何位置；只在听读室之外生效。
  // 展开的播放条与收起的小像各记各的位置，切换时互不挪动。
  function place() {
    const dock = $("player");
    const pos = collapsed ? tokenPos : dockPos;
    fitFooter();
    if (!pos || dock.parentElement !== $("app")) {
      dock.style.removeProperty("left");
      dock.style.removeProperty("top");
      dock.classList.remove("is-moved");
      return;
    }
    const box = dock.getBoundingClientRect();
    const x = Math.max(8, Math.min(innerWidth - box.width - 8, pos.x));
    const y = Math.max(8, Math.min(innerHeight - box.height - 8, pos.y));
    const style = getComputedStyle(dock);
    dock.style.left = `${x - parseFloat(style.marginLeft || 0)}px`;
    dock.style.top = `${y - parseFloat(style.marginTop || 0)}px`;
    dock.classList.add("is-moved");
    fitFooter();
  }
  // 收起：书斋卷成奏折，行舟化作系在岸边的小船；点一下再展开。
  function collapse(on) {
    collapsed = on;
    $("loop-tip").hidden = true;
    $("player").classList.toggle("is-collapsed", on);
    $("player")
      .querySelectorAll("details[open]")
      .forEach((d) => (d.open = false));
    place();
    (on ? $("dock-token") : $("dock-collapse")).focus({ preventScroll: true });
  }
  function close() {
    closed = true;
    $("player").hidden = true;
    document.body.classList.remove("has-player");
  }
  function showTip(text, event, anchor) {
    const box = anchor.getBoundingClientRect();
    const tip = $("loop-tip");
    tip.textContent = text;
    tip.style.left = `${Math.round(event.clientX || box.left + box.width / 2)}px`;
    tip.style.top = `${Math.round(event.clientY || box.top)}px`;
    tip.hidden = false;
    tip.classList.remove("is-shown");
    void tip.offsetWidth;
    tip.classList.add("is-shown");
    clearTimeout(tipTimer);
    tipTimer = setTimeout(() => (tip.hidden = true), 1400);
  }
  function park() {
    if ($("player").parentElement !== $("app"))
      $("app").insertBefore($("player"), $("toast"));
    place();
  }
  function seat() {
    const slot = $("main").querySelector(".room-transport");
    if (slot && $("player").parentElement !== slot) {
      slot.append($("player"));
      place();
    }
  }
  new ResizeObserver(fitFooter).observe($("player"));
  // 音量与播放工具一次只开一个；点到别处就合上。
  $("player").addEventListener(
    "toggle",
    (e) => {
      if (e.target.open)
        $("player")
          .querySelectorAll("details[open]")
          .forEach((d) => d !== e.target && (d.open = false));
    },
    true,
  );
  const swallow = (e) => {
    e.stopPropagation();
    e.preventDefault();
  };
  // 按住播放器任意空白处都能拖动；按钮、进度条、音量与链接照常使用。
  // 收起后的小像本身就是把手：移动超过 4 像素算拖动，否则松手即展开。
  $("player").addEventListener("pointerdown", (e) => {
    const dock = $("player");
    if (
      dock.parentElement !== $("app") ||
      e.button !== 0 ||
      (e.target.closest(
        "button, a, input, select, summary, label, .player-options",
      ) &&
        !e.target.closest(".dock-token"))
    )
      return;
    const box = dock.getBoundingClientRect();
    const start = { x: e.clientX, y: e.clientY };
    const dx = e.clientX - box.left;
    const dy = e.clientY - box.top;
    let dragging = false;
    const move = (ev) => {
      if (!dragging) {
        if (Math.hypot(ev.clientX - start.x, ev.clientY - start.y) < 4) return;
        dragging = true;
        dock.classList.add("is-dragging");
      }
      ev.preventDefault();
      const at = { x: ev.clientX - dx, y: ev.clientY - dy };
      if (collapsed) tokenPos = at;
      else dockPos = at;
      place();
    };
    const end = () => {
      // 拖动后紧跟的那次 click 不算展开。
      if (dragging) {
        addEventListener("click", swallow, true);
        setTimeout(() => removeEventListener("click", swallow, true));
      }
      dock.classList.remove("is-dragging");
      removeEventListener("pointermove", move);
      removeEventListener("pointerup", end);
      removeEventListener("pointercancel", end);
    };
    addEventListener("pointermove", move);
    addEventListener("pointerup", end);
    addEventListener("pointercancel", end);
  });
  addEventListener("resize", place);
  return {
    showVolume,
    fitFooter,
    place,
    collapse,
    close,
    showTip,
    park,
    seat,
    reopen: () => (closed = false),
    get closed() {
      return closed;
    },
  };
}
