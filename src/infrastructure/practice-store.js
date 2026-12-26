import { SLEEP_MINUTES, SPEEDS } from "../domain/playback.js";

export const PRACTICE_KEY = "between_practice_v1";

const SUB_MODES = ["blind", "en", "bilingual"];
const LANGUAGES = ["en", "bilingual"];

const defaults = () => ({
  sentences: [],
  sleepMinutes: 0,
  sleepUntil: null,
  subMode: "en",
  rate: 1,
  wholeLoop: true,
  originalLanguage: "en",
  reciteLanguage: "en",
});

export function createPracticeStore(storage, now = () => Date.now()) {
  let data = defaults();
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
        !SLEEP_MINUTES.includes(saved.sleepMinutes) ||
        (saved.sleepUntil !== undefined &&
          saved.sleepUntil !== null &&
          (!Number.isFinite(saved.sleepUntil) || saved.sleepUntil < 0)) ||
        (saved.subMode !== undefined && !SUB_MODES.includes(saved.subMode)) ||
        (saved.rate !== undefined && !SPEEDS.includes(saved.rate)) ||
        (saved.wholeLoop !== undefined &&
          typeof saved.wholeLoop !== "boolean") ||
        (saved.originalLanguage !== undefined &&
          !LANGUAGES.includes(saved.originalLanguage)) ||
        (saved.reciteLanguage !== undefined &&
          !LANGUAGES.includes(saved.reciteLanguage))
      )
        throw Error("Invalid writing practice data");
      data = { ...defaults(), ...saved };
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

  function activeSleepRemaining() {
    if (
      !data.sleepMinutes ||
      typeof data.sleepUntil !== "number" ||
      !Number.isFinite(data.sleepUntil)
    )
      return 0;
    return Math.max(0, data.sleepUntil - now());
  }

  return {
    get sentences() {
      return data.sentences;
    },
    get sleepMinutes() {
      return activeSleepRemaining() > 0 ? data.sleepMinutes : 0;
    },
    get sleepRemainingMs() {
      return activeSleepRemaining();
    },
    get subMode() {
      return data.subMode;
    },
    get rate() {
      return data.rate;
    },
    get wholeLoop() {
      return data.wholeLoop;
    },
    get originalLanguage() {
      return data.originalLanguage;
    },
    get reciteLanguage() {
      return data.reciteLanguage;
    },
    removeSentence(id) {
      return persist({
        ...data,
        sentences: data.sentences.filter((entry) => entry.id !== id),
      });
    },
    setSleepMinutes(minutes) {
      if (!SLEEP_MINUTES.includes(minutes)) return false;
      return persist({
        ...data,
        sleepMinutes: minutes,
        sleepUntil: minutes > 0 ? now() + minutes * 60_000 : null,
      });
    },
    setSubMode(mode) {
      if (!SUB_MODES.includes(mode)) return false;
      return persist({ ...data, subMode: mode });
    },
    setRate(rate) {
      if (!SPEEDS.includes(rate)) return false;
      return persist({ ...data, rate });
    },
    setWholeLoop(enabled) {
      if (typeof enabled !== "boolean") return false;
      return persist({ ...data, wholeLoop: enabled });
    },
    setLanguage(kind, language) {
      if (
        !["originalLanguage", "reciteLanguage"].includes(kind) ||
        !LANGUAGES.includes(language)
      )
        return false;
      return persist({ ...data, [kind]: language });
    },
  };
}
