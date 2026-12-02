import { activeSentence } from "../../domain/learning.js";
import {
  wordTimingsForSentence,
  timingWords,
} from "../../domain/word-timings.js";
import { esc } from "../../shared/ui.js";

export function subtitleWords(text, chapter, paragraph, sourceOffset) {
  let cursor = 0;
  const words = timingWords(text).map(({ w, offset }) => {
    const leading = esc(text.slice(cursor, offset));
    cursor = offset + w.length;
    let partOffset = sourceOffset + offset;
    const content =
      sourceOffset < 0
        ? esc(w)
        : w
            .split(/(\p{L}[\p{L}\p{M}]*(?:[’']\p{L}[\p{L}\p{M}]*)?)/gu)
            .map((part, index) => {
              const start = partOffset;
              partOffset += part.length;
              return index % 2
                ? `<span class="word-token" data-action="word" data-word="${esc(part.toLowerCase())}" data-chapter="${esc(chapter)}" data-paragraph="${paragraph}" data-offset="${start}">${esc(part)}</span>`
                : esc(part);
            })
            .join("");
    return `${leading}<span class="w" aria-hidden="true">${content}</span>`;
  });
  return `<span aria-hidden="true">${words.join("")}${esc(text.slice(cursor))}</span>`;
}

export function alignCurrentSubtitle(stream, smooth = false) {
  if (stream.querySelector(".is-peeking")) return;
  const next = stream.querySelector(".sent-card.is-current");
  if (!next) return;
  const group =
    stream.dataset.mode === "bilingual"
      ? next.closest(".subtitle-paragraph") || next
      : next;
  const container = stream.getBoundingClientRect();
  const heading = group.getBoundingClientRect();
  if (heading.top >= container.top && heading.bottom <= container.bottom)
    return;
  stream.scrollTo({
    top: stream.scrollTop + heading.top - container.top - 8,
    behavior: smooth ? "smooth" : "instant",
  });
}

export function createSubtitlePlayback(position) {
  let stream, chapter, cards, current, words, timings, lastParagraph;
  let frame = null;
  let playing = false;
  let past = -1;
  let now = -1;

  function paint(time, follow) {
    const sentence = chapter.timing?.sentences?.[current];
    const index =
      sentence && time >= sentence.start && time < sentence.end
        ? current
        : activeSentence(chapter, time);
    if (index !== current) {
      cards[current]?.classList.remove("is-current");
      for (const word of words)
        word.classList.remove("w--past", "w--now", "w--next");
      current = index;
      const next = cards[index];
      next?.classList.add("is-current");
      words = next ? [...next.querySelectorAll(".w")] : [];
      timings = wordTimingsForSentence(chapter, index);
      past = -1;
      now = -1;
      if (next) {
        if (
          follow &&
          (stream.dataset.mode !== "bilingual" ||
            lastParagraph !== next.dataset.paragraph)
        ) {
          alignCurrentSubtitle(
            stream,
            !matchMedia("(prefers-reduced-motion: reduce)").matches,
          );
        }
        lastParagraph = next.dataset.paragraph;
      }
    }
    if (!timings.length || timings.length !== words.length) return;
    const forward = timings.findIndex((word) => time < word.end);
    const pastCount = forward === -1 ? words.length : forward;
    const nowIndex =
      forward >= 0 && time >= timings[forward].start ? forward : -1;
    if (pastCount === past && nowIndex === now) return;
    past = pastCount;
    now = nowIndex;
    words.forEach((word, i) => {
      word.classList.toggle("w--past", i < past);
      word.classList.toggle("w--now", i === now);
      word.classList.toggle("w--next", i >= past && i !== now);
    });
  }

  function request() {
    if (frame !== null || !playing) return;
    frame = requestAnimationFrame(() => {
      frame = null;
      if (!stream?.isConnected) return;
      paint(position(), true);
      request();
    });
  }

  return {
    attach(next, lesson) {
      if (frame !== null) cancelAnimationFrame(frame);
      frame = null;
      playing = false;
      stream = next;
      chapter = lesson;
      cards = next ? [...next.querySelectorAll(".sent-card")] : [];
      current = cards.findIndex((card) =>
        card.classList.contains("is-current"),
      );
      // Let the first paint set words for the pre-rendered current sentence.
      if (current >= 0) cards[current].classList.remove("is-current");
      current = -1;
      words = [];
      timings = [];
      lastParagraph = undefined;
    },
    sync(status, follow = true) {
      if (!stream?.isConnected || status.chapter?.id !== chapter.id) return;
      playing = !status.paused;
      paint(status.position, playing && follow);
      if (!playing && frame !== null) {
        cancelAnimationFrame(frame);
        frame = null;
      }
      request();
    },
  };
}
