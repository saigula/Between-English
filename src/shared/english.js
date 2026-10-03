import { esc } from "./ui.js";
// Pre-resolved lexicon lookup is injected; shared markup has no domain dependency.
export function english(
  text,
  words = [],
  dictionary = {},
  keyFor = (w) => w.toLowerCase(),
) {
  const saved = new Set(words);
  return text
    .split(/([A-Za-z]+(?:[’'][A-Za-z]+)?)/g)
    .map((part, i) => {
      if (i % 2 === 0) return esc(part);
      const key = keyFor(part),
        entry = Object.hasOwn(dictionary, key) ? dictionary[key] : null;
      return `<button type="button" class="word-token ${saved.has(key) ? "is-vocabulary" : ""}" data-action="word" data-word="${esc(key)}" aria-label="${esc(part)}，查看释义">${saved.has(key) ? `<ruby>${esc(part)}<rt>${esc(entry?.short || "暂无释义")}</rt></ruby>` : esc(part)}</button>`;
    })
    .join("");
}
