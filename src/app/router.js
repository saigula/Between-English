export function parseRoute(hash, catalog) {
  const [path, query = ""] = hash.replace(/^#\/?/, "").split("?");
  const [name = "library", id] = path.split("/");
  const params = new URLSearchParams(query);
  if (["catalog", "library"].includes(name))
    return {
      name,
      topic: ["fantasy", "fable", "love"].includes(params.get("topic"))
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
      collection: ["alice", "wilde"].includes(params.get("collection"))
        ? params.get("collection")
        : "all",
      length: ["short", "medium", "long"].includes(params.get("length"))
        ? params.get("length")
        : "all",
      q: (params.get("q") || "").slice(0, 120),
      started: params.get("started") === "yes",
    };
  if (name === "notebook")
    return {
      name,
      view: ["notes", "attempts"].includes(params.get("view"))
        ? params.get("view")
        : "clips",
    };
  if (["library", "about", "ui", "welcome"].includes(name) || !name)
    return { name: name || "welcome" };
  if (["room", "story"].includes(name) && catalog.some((c) => c.id === id)) {
    const raw = params.get("passage");
    const passage = raw !== null && /^\d+$/.test(raw) ? Number(raw) : null;
    return { name, id, passage };
  }
  return { name: "missing" };
}
