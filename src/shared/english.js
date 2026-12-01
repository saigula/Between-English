import { esc } from "./ui.js";
// Pre-resolved lexicon lookup is injected; shared markup has no domain dependency.
export function english(
  text,
  words = [],
  dictionary = {},
  keyFor = (w) => w.toLowerCase(),
  context = {},
) {
  const saved = new Set(words);
  let offset = 0;
  return text
    .split(/([A-Za-z]+(?:[’'][A-Za-z]+)?)/g)
    .map((part, i) => {
      const start = offset;
      offset += part.length;
      if (
        i % 2 === 0 ||
        /\d/.test(text[start - 1] || "") ||
        /\d/.test(text[offset] || "")
      )
        return esc(part);
      const key = keyFor(part),
        annotation = context.at?.(key, start),
        personal = (context.records || []).find((r) => {
          const quoteStart = text.lastIndexOf(r.sourceQuote, start);
          return (
            r.word === key &&
            (r.offset === undefined ||
              r.offset === start + (context.offset || 0)) &&
            quoteStart >= 0 &&
            start < quoteStart + r.sourceQuote.length
          );
        }),
        meaning = personal?.meaning
          ? personal.senseId === `editorial:${annotation?.id}` &&
            personal.meaning === annotation?.meaning
            ? annotation?.inlineMeaning
            : "已选义"
          : saved.has(key)
            ? annotation?.inlineMeaning
            : null,
        collected = saved.has(key) || !!personal;
      return `<span class="word-token ${collected ? "is-vocabulary" : ""}" data-action="word" data-word="${esc(key)}" data-offset="${start + (context.offset || 0)}"${context.chapter ? ` data-chapter="${esc(context.chapter)}" data-paragraph="${context.paragraph}"` : ""}>${meaning ? `<ruby>${esc(part)}<rt title="${esc(personal?.meaning || annotation?.meaning)}">${esc(meaning)}</rt></ruby>` : esc(part)}</span>`;
    })
    .join("");
}
