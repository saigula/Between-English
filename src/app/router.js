import { TOPICS } from "../domain/library.js";

const VALID_STUDY_TABS = new Set(["read", "original", "recite", "words"]);

export function parseRoute(hash, catalog) {
  const [path, query = ""] = hash.replace(/^#\/?/, "").split("?");
  const [rawName, id] = path.split("/");
  const name = rawName || "welcome";
  const params = new URLSearchParams(query);

  if (["library", "catalog", "welcome"].includes(name)) {
    const page = Number(params.get("page"));
    return {
      name,
      page: Number.isSafeInteger(page) && page > 0 ? page : 1,
      topic: Object.hasOwn(TOPICS, params.get("topic") || "")
        ? params.get("topic")
        : "all",
      difficulty: ["lighter", "layered", "challenging"].includes(
        params.get("difficulty"),
      )
        ? params.get("difficulty")
        : "all",
      sort: ["shortest", "longest"].includes(params.get("sort"))
        ? params.get("sort")
        : "default",
      collection: catalog.some((c) => c.collection === params.get("collection"))
        ? params.get("collection")
        : "all",
      length: ["short", "medium", "long"].includes(params.get("length"))
        ? params.get("length")
        : "all",
      q: (params.get("q") || "").slice(0, 120),
      started: params.get("started") === "yes",
    };
  }

  if (name === "notebook") {
    const chapter = params.get("chapter");
    return {
      name: "notebook",
      view: [
        "marks",
        "words",
        "favorites",
        "recitations",
        "clips",
        "notes",
        "attempts",
      ].includes(params.get("view"))
        ? params.get("view")
        : "marks",
      q: (params.get("q") || "").slice(0, 80),
      recall: params.get("recall") === "yes",
      saved: params.get("saved") === "yes",
      chapter:
        chapter &&
        chapter.length <= 80 &&
        /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(chapter)
          ? chapter
          : null,
    };
  }

  if (["about", "colors", "ui"].includes(name)) {
    return { name: "about" };
  }

  if (["listen", "commute"].includes(name)) {
    if (!id) {
      return { name: "listen", id: catalog[0]?.id || null };
    }
    if (catalog.some((c) => c.id === id)) {
      return { name: "listen", id };
    }
    return { name: "missing" };
  }

  if (["study", "room", "story"].includes(name)) {
    if (!id) return { name: "library" };
    if (!catalog.some((c) => c.id === id)) return { name: "missing" };
    const readIndex = (key) => {
      const raw = params.get(key);
      return raw !== null &&
        /^(0|[1-9]\d*)$/.test(raw) &&
        Number.isSafeInteger(Number(raw))
        ? Number(raw)
        : null;
    };
    const paragraph = readIndex("paragraph");
    const passage = readIndex("passage");
    const raw = params.get("tab");
    const rawTab = ["transfer", "dialogue"].includes(raw)
      ? "read"
      : raw === "retell"
        ? "recite"
        : raw === "notes"
          ? "original"
          : raw;
    const stage = params.get("stage");
    const tab = VALID_STUDY_TABS.has(rawTab)
      ? rawTab
      : stage === "3"
        ? "recite"
        : null;
    return {
      name: "study",
      id,
      paragraph,
      passage,
      sentence: readIndex("sentence"),
      tab,
    };
  }

  return { name: "missing" };
}
