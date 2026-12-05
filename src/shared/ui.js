export const esc = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (x) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        x
      ],
  );
export const time = (n) =>
  `${Math.floor((n || 0) / 60)}:${String(Math.floor((n || 0) % 60)).padStart(2, "0")}`;
export const pad = (n) => String(n).padStart(2, "0");
export const action = (name, label, extra = "", kind = "button") =>
  `<button type="button" class="${kind}" data-action="${name}" ${extra}>${label}</button>`;
export const routeLink = (to, label, kind = "text-link") =>
  `<a class="${kind}" href="#/${to}">${label}</a>`;
// Only trusted application templates may supply markup/attributes; text is escaped.
const iconPaths = {
  arrow: '<path d="M5 12h14m-6-6 6 6-6 6"/>',
  back: '<path d="m14 6-6 6 6 6"/>',
  book: '<path d="M12 5v15M3 4c4-1 7 0 9 1 2-1 5-2 9-1v15c-4-1-7 0-9 1-2-1-5-2-9-1Z"/>',
  bookmark: '<path d="M6 4h12v16l-6-4-6 4z"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  headphones:
    '<path d="M4 13V11a8 8 0 0 1 16 0v2M4 13h2a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a1 1 0 0 1-1-1zm16 0h-2a2 2 0 0 0-2 2v3a2 2 0 0 0 2 2h1a1 1 0 0 0 1-1z"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/>',
  list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
  moon: '<path d="M20 15.4A8.8 8.8 0 0 1 8.6 4 8.8 8.8 0 1 0 20 15.4Z"/>',
  next: '<path d="m7 6 9 6-9 6zM19 6v12"/>',
  notebook:
    '<rect x="6" y="3" width="14" height="18" rx="2"/><path d="M4 7h4m-4 5h4m-4 5h4m4-9h4m-4 4h4"/>',
  pause: '<path d="M8 6v12M16 6v12" stroke-width="3"/>',
  pen: '<path d="m4 20 5-1 11-11-4-4L5 15l-1 5Zm10-14 4 4"/>',
  play: '<path d="m8 5 11 7-11 7z" fill="currentColor" stroke="none"/>',
  previous: '<path d="m17 6-9 6 9 6zM5 6v12"/>',
  search: '<circle cx="10.5" cy="10.5" r="5.5"/><path d="m15 15 4 4"/>',
  settings: '<path d="M5 6h14M5 12h14M5 18h14M9 4v4m6 2v4m-5 2v4"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M19 5l-1.4 1.4M6.4 17.6 5 19"/>',
};

export function icon(name) {
  return `<svg class="ui-icon icon-${name}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${iconPaths[name] || iconPaths.arrow}</svg>`;
}

export function sentenceStep(direction) {
  const previous = direction === "prev";
  return action(
    `${direction}-sentence`,
    icon(previous ? "previous" : "next"),
    `aria-label="${previous ? "上一句" : "下一句"}"`,
    "icon-btn",
  );
}

export function favoriteControl(chapter, state) {
  const saved = state.favorites?.includes(chapter.id) || false;
  const label = saved ? "取消收藏" : "收藏篇目";
  return action(
    "toggle-favorite",
    icon("bookmark"),
    `aria-label="${label} ${esc(chapter.titleZh)}" title="${label}" aria-pressed="${saved}" data-chapter="${esc(chapter.id)}"`,
    "icon-btn favorite-control",
  );
}

export function playControl(
  id,
  paused = true,
  showLabel = false,
  primary = true,
) {
  const label = paused ? "播放" : "暂停";
  return action(
    "play",
    `${icon("play")}${icon("pause")}${showLabel ? `<span class="play-label">${label}</span>` : ""}`,
    `id="${id}" data-state="${paused ? "paused" : "playing"}" aria-label="${label}"`,
    `${showLabel ? "pill-btn" : "icon-btn"} play-control${primary ? " primary" : ""}`,
  );
}

export function updatePlayControl(button, paused) {
  const state = paused ? "paused" : "playing";
  if (!button || button.dataset.state === state) return;
  const label = paused ? "播放" : "暂停";
  button.dataset.state = state;
  button.setAttribute("aria-label", label);
  const text = button.querySelector(".play-label");
  if (text) text.textContent = label;
}
export const textArea = (id, value, placeholder, extra = "") =>
  `<textarea class="ui-input" id="${id}" maxlength="20000" placeholder="${esc(placeholder)}" ${extra}>${esc(value)}</textarea>`;
export const modal = (id, title, content) =>
  `<dialog id="${id}" aria-labelledby="${id}-title"><h2 id="${id}-title">${esc(title)}</h2>${content}</dialog>`;
