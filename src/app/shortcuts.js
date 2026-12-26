const EDITING_TARGET =
  'input, textarea, select, [contenteditable="true"], dialog[open]';

export function bindShortcuts({
  getRoute,
  hasChapter,
  togglePlay,
  jumpPlayback,
  stepSentence,
  toggleSentenceRepeat,
  toggleBookmark,
  cycleSubMode,
}) {
  document.addEventListener("keydown", (e) => {
    if (e.defaultPrevented) return;
    if (e.key === "Escape") {
      const options = e.target.closest?.("#listen-options[open]");
      if (!options) return;
      e.preventDefault();
      options.open = false;
      options.querySelector("summary")?.focus();
      return;
    }

    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target.closest?.(EDITING_TARGET)) return;
    if (document.querySelector("dialog[open]")) return;

    const route = getRoute();
    const inPractice =
      route && ["listen", "study"].includes(route.name) && hasChapter();
    if (!inPractice) return;

    if (e.key === " " || e.code === "Space") {
      if (e.target.closest?.("button, a[href], summary")) return;
      e.preventDefault();
      togglePlay();
      return;
    }

    if (e.key === "ArrowLeft") {
      e.preventDefault();
      if (e.shiftKey) stepSentence(-1);
      else jumpPlayback(-10);
      return;
    }

    if (e.key === "ArrowRight") {
      e.preventDefault();
      if (e.shiftKey) stepSentence(1);
      else jumpPlayback(10);
      return;
    }

    if (e.key === "[") {
      e.preventDefault();
      stepSentence(-1);
      return;
    }

    if (e.key === "]") {
      e.preventDefault();
      stepSentence(1);
      return;
    }

    if (route.name !== "listen") return;
    const key = e.key.toLowerCase();
    if (key === "r") {
      e.preventDefault();
      toggleSentenceRepeat();
    } else if (key === "m") {
      e.preventDefault();
      toggleBookmark();
    } else if (key === "b") {
      e.preventDefault();
      cycleSubMode();
    }
  });
}
