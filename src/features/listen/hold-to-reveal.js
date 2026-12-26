export function bindBlindHold(root) {
  let held = null;
  let released = null;

  function clear() {
    if (!held) return;
    clearTimeout(held.timer);
    held.paragraph.classList.remove("is-peeking");
    held = null;
  }

  root.addEventListener("pointerdown", (event) => {
    released = null;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if (!event.isPrimary) {
      clear();
      return;
    }
    clear();
    const paragraph = event.target.closest(
      "#listen-stream.is-blind .subtitle-paragraph",
    );
    if (!paragraph || event.target.closest("button")) return;
    const { pointerId, clientX, clientY } = event;
    const delay = event.pointerType === "touch" ? 330 : 180;
    held = {
      paragraph,
      pointerId,
      clientX,
      clientY,
      timer: setTimeout(() => {
        if (paragraph.isConnected) paragraph.classList.add("is-peeking");
      }, delay),
    };
  });

  root.addEventListener("pointermove", (event) => {
    if (held?.pointerId !== event.pointerId) return;
    if (
      Math.hypot(event.clientX - held.clientX, event.clientY - held.clientY) >
      10
    ) {
      released = held.paragraph;
      clear();
    }
  });

  function finish(event) {
    if (held?.pointerId !== event.pointerId) return;
    if (
      event.type === "pointerup" &&
      held.paragraph.classList.contains("is-peeking")
    )
      released = held.paragraph;
    clear();
  }

  for (const type of ["pointerup", "pointercancel", "lostpointercapture"])
    root.addEventListener(type, finish);

  // A press-and-hold release can synthesize a click on the word beneath the pointer.
  root.addEventListener(
    "click",
    (event) => {
      if (!released?.contains(event.target) || event.detail === 0) return;
      released = null;
      event.preventDefault();
      event.stopPropagation();
    },
    true,
  );
}
