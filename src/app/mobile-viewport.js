const phoneLayout =
  "(any-pointer: coarse) and (max-width: 768px), (hover: none) and (pointer: coarse) and (max-height: 500px)";
const textEntry =
  'input:is([type="search"], [type="text"], :not([type])), textarea, [contenteditable="true"]';

export function bindMobileViewport() {
  const viewport = window.visualViewport;
  if (!viewport) return;

  const root = document.documentElement;
  const phone = matchMedia(phoneLayout);
  let frame = 0;
  let layoutWidth = 0;
  let restingHeight = 0;
  let lastEditor = null;
  let lastHeight = 0;
  let lastOffset = 0;

  function editor() {
    const element = document.activeElement;
    return element?.matches(textEntry) && !element.readOnly ? element : null;
  }

  function revealEditor(field, top, height) {
    const scrollport = field.closest("#study-body, #main");
    if (!scrollport) return field.scrollIntoView({ block: "nearest" });
    const area = scrollport.getBoundingClientRect();
    const upper = Math.max(top, area.top);
    const lower = Math.min(top + height, area.bottom);
    const form = field.closest("#sentence-note-form");
    const formBounds = form?.getBoundingClientRect();
    const padding = 8;
    const bounds =
      formBounds && formBounds.height + padding * 2 <= lower - upper
        ? formBounds
        : field.getBoundingClientRect();
    if (bounds.bottom > lower - padding)
      scrollport.scrollTop += bounds.bottom - lower + padding;
    else if (bounds.top < upper + padding)
      scrollport.scrollTop += bounds.top - upper - padding;
  }

  function sync() {
    frame = 0;
    if (!phone.matches || Math.abs(viewport.scale - 1) > 0.01) {
      delete root.dataset.softKeyboard;
      layoutWidth = 0;
      return;
    }

    const activeEditor = editor();
    const { height, offsetTop } = viewport;
    if (root.clientWidth !== layoutWidth) {
      layoutWidth = root.clientWidth;
      restingHeight = Math.max(height, window.innerHeight);
    }

    // Safari can resize only the visible viewport, while Chromium can resize both.
    const previous = root.dataset.softKeyboard;
    const contraction = Math.max(restingHeight, window.innerHeight) - height;
    const keyboardOpen = (activeEditor || previous) && contraction >= 96;

    if (keyboardOpen) {
      const mode = height < 340 ? "compact" : "open";
      root.dataset.softKeyboard = mode;
      if (
        activeEditor &&
        (mode !== previous ||
          activeEditor !== lastEditor ||
          height !== lastHeight ||
          offsetTop !== lastOffset)
      )
        revealEditor(activeEditor, offsetTop, height);
    } else {
      delete root.dataset.softKeyboard;
      if (!activeEditor) restingHeight = height;
      if ((!activeEditor || previous) && (window.scrollY || offsetTop > 1)) {
        window.scrollTo(0, 0);
      }
    }
    lastEditor = activeEditor;
    lastHeight = height;
    lastOffset = offsetTop;
  }

  function scheduleSync() {
    if (!frame) frame = requestAnimationFrame(sync);
  }

  viewport.addEventListener("resize", scheduleSync);
  viewport.addEventListener("scroll", scheduleSync);
  window.addEventListener("resize", scheduleSync);
  window.addEventListener("pageshow", scheduleSync);
  document.addEventListener("focusin", scheduleSync);
  document.addEventListener("focusout", scheduleSync);
  document.addEventListener("click", (event) => {
    if (
      root.dataset.softKeyboard &&
      event.pointerType === "touch" &&
      !event.target.closest?.(`${textEntry}, button, a, label, select, summary`)
    ) {
      editor()?.blur();
    }
  });
  sync();
}
