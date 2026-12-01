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
export const heading = (kicker, title, description = "") =>
  `<div class="page-heading"><span class="eyebrow">${kicker}</span><h1 tabindex="-1">${title}</h1>${description ? `<p>${description}</p>` : ""}</div>`;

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

export function playControl(id, paused = true, showLabel = false) {
  const label = paused ? "播放" : "暂停";
  return action(
    "play",
    `${icon("play")}${icon("pause")}${showLabel ? `<span class="play-label">${label}</span>` : ""}`,
    `id="${id}" data-state="${paused ? "paused" : "playing"}" aria-label="${label}"`,
    showLabel
      ? "pill-btn primary play-control"
      : "icon-btn primary play-control",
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
export const panel = (content, extra = "") =>
  `<section class="ui-card" ${extra}>${content}</section>`;
export const navigation = (items, label, kind = "") =>
  `<nav class="${kind}" aria-label="${esc(label)}">${items.map(([to, label, current]) => `<a href="#/${to}" aria-current="${current ? "page" : "false"}">${label}</a>`).join("")}</nav>`;
export const modal = (id, title, content) =>
  `<dialog id="${id}" aria-labelledby="${id}-title"><h2 id="${id}-title">${esc(title)}</h2>${content}</dialog>`;
// 每部作品对应一组传统色；只用于呈现，不表达难度或进度。
export const tone = (chapter) =>
  chapter?.book?.tone === "dianlan" ? "dianlan" : "yanzhi";
export const seal = (text = "句<br>间", extra = "") =>
  `<span class="seal" aria-hidden="true" ${extra}>${text}</span>`;
export const wave = (count = 32, seed = 1) =>
  `<span class="wave" aria-hidden="true">${Array.from({ length: count }, (_, i) => `<i style="--h:${Math.round(28 + 40 * Math.abs(Math.sin((i + seed) * 1.7)) + 28 * Math.abs(Math.sin((i + seed) * 0.43)))};--i:${i}"></i>`).join("")}</span>`;
export const minutes = (seconds) =>
  `${Math.floor(seconds / 60)}<small>分</small>${pad(Math.floor(seconds % 60))}<small>秒</small>`;
