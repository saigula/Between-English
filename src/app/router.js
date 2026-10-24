import { TOPICS } from "../domain/library.js";

export function parseRoute(hash, catalog) {
  const [path, query = ""] = hash.replace(/^#\/?/, "").split("?");
  const [name = "library", id] = path.split("/");
  const params = new URLSearchParams(query);
  if (["catalog", "library"].includes(name))
    return {
      name,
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
      view: params.get("view") === "covers" ? "covers" : "list",
    };
  if (name === "notebook")
    return {
      name,
      view: ["words", "notes", "attempts"].includes(params.get("view"))
        ? params.get("view")
        : "clips",
    };
  if (name === "commute") {
    if (!id) return { name };
    if (catalog.some((c) => c.id === id)) return { name, id };
    return { name: "missing" };
  }
  if (["ui", "colors"].includes(name)) return { name: "colors" };
  if (["library", "about", "welcome"].includes(name) || !name)
    return { name: name || "welcome" };
  if (["room", "story"].includes(name) && catalog.some((c) => c.id === id)) {
    const readIndex = (key) => {
      const raw = params.get(key);
      return raw !== null &&
        /^(0|[1-9]\d*)$/.test(raw) &&
        Number.isSafeInteger(Number(raw))
        ? Number(raw)
        : null;
    };
    const stage = readIndex("stage");
    return {
      name,
      id,
      passage: readIndex("passage"),
      paragraph: readIndex("paragraph"),
      stage: stage !== null && stage < 4 ? stage : null,
      review: params.get("review") === "yes",
    };
  }
  return { name: "missing" };
}
