import { SLEEP_MINUTES } from "../domain/playback.js";

export const PRACTICE_KEY = "between_practice_v1";

export function createPracticeStore(storage) {
  let data = { sentences: [], sleepMinutes: 0 };
  let raw = null;
  let blocked = false;
  try {
    raw = storage.getItem(PRACTICE_KEY);
    if (raw !== null) {
      const saved = JSON.parse(raw);
      if (
        !Array.isArray(saved?.sentences) ||
        saved.sentences.length > 500 ||
        saved.sentences.some(
          (item) =>
            !item ||
            typeof item.id !== "string" ||
            typeof item.chapter !== "string" ||
            typeof item.text !== "string" ||
            !item.text.trim() ||
            item.text.length > 500,
        ) ||
        !SLEEP_MINUTES.includes(saved.sleepMinutes)
      )
        throw Error("Invalid writing practice data");
      data = saved;
    }
  } catch {
    blocked = true;
  }

  function persist(next) {
    if (blocked) return false;
    try {
      if (storage.getItem(PRACTICE_KEY) !== raw) {
        blocked = true;
        return false;
      }
      const serialized = JSON.stringify(next);
      storage.setItem(PRACTICE_KEY, serialized);
      data = next;
      raw = serialized;
      return true;
    } catch {
      return false;
    }
  }

  return {
    get sentences() {
      return data.sentences;
    },
    get sleepMinutes() {
      return data.sleepMinutes;
    },
    addSentence({ chapter, pattern, text, createdAt }) {
      const clean = String(text || "")
        .trim()
        .slice(0, 500);
      if (!clean || data.sentences.length >= 500) return null;
      const entry = {
        id: `${chapter}-${createdAt}-${data.sentences.length}`,
        chapter,
        pattern: String(pattern || "").slice(0, 120),
        text: clean,
        createdAt,
      };
      return persist({ ...data, sentences: [entry, ...data.sentences] })
        ? entry
        : null;
    },
    removeSentence(id) {
      return persist({
        ...data,
        sentences: data.sentences.filter((entry) => entry.id !== id),
      });
    },
    setSleepMinutes(minutes) {
      if (!SLEEP_MINUTES.includes(minutes)) return false;
      return persist({ ...data, sleepMinutes: minutes });
    },
  };
}
