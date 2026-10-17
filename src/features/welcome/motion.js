// Page-scoped effects: no audio, persistence or global animation loop.
// Doors open on hover or focus; touch screens open each door as it scrolls into view.
export function mountWelcome(root) {
  const doors = [...root.querySelectorAll("[data-door]")];
  if (!doors.length || !("IntersectionObserver" in window)) return () => {};
  const touch = matchMedia("(hover: none)");
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries)
        entry.target.classList.toggle(
          "is-open",
          touch.matches && entry.intersectionRatio > 0.55,
        );
    },
    { threshold: [0, 0.55, 1] },
  );
  doors.forEach((door) => observer.observe(door));
  return () => observer.disconnect();
}
