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
  `<button class="${kind}" data-action="${name}" ${extra}>${label}</button>`;
export const routeLink = (to, label, kind = "text-link") =>
  `<a class="${kind}" href="#/${to}">${label}</a>`;
export const heading = (kicker, title, description = "") =>
  `<div class="page-heading"><span class="eyebrow">${kicker}</span><h1 tabindex="-1">${title}</h1>${description ? `<p>${description}</p>` : ""}</div>`;

// Only trusted application templates may supply markup/attributes; text is escaped.
export function icon(name) {
  const paths = {
    arrow: '<path d="M5 12h14m-6-6 6 6-6 6"/>',
    book: '<path d="M12 5v15M3 4c4-1 7 0 9 1 2-1 5-2 9-1v15c-4-1-7 0-9 1-2-1-5-2-9-1Z"/>',
    close: '<path d="m6 6 12 12M6 18 18 6"/>',
  };
  return `<svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.arrow}</svg>`;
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
