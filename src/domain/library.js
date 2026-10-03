export function filterChapters(
  catalog,
  {
    collection = "all",
    length = "all",
    q = "",
    topic = "all",
    difficulty = "all",
    sort = "default",
  } = {},
) {
  const query = q.trim().toLocaleLowerCase();
  const result = catalog.filter(
    (c) =>
      (collection === "all" || c.collection === collection) &&
      (topic === "all" || c.topic === topic) &&
      (difficulty === "all" || c.difficulty === difficulty) &&
      (length === "all" ||
        (length === "short"
          ? c.duration <= 900
          : length === "medium"
            ? c.duration > 900 && c.duration <= 1200
            : c.duration > 1200)) &&
      (!query ||
        `${c.title} ${c.titleZh} ${c.book?.author || ""} ${c.book?.title || ""}`
          .toLocaleLowerCase()
          .includes(query)),
  );
  return sort === "shortest"
    ? result.sort((a, b) => a.duration - b.duration)
    : sort === "longest"
      ? result.sort((a, b) => b.duration - a.duration)
      : result;
}
export function startedChapters(catalog, state) {
  const chapters = catalog.filter((c) => state.sessions[c.id]);
  return chapters.sort((a, b) =>
    a.id === state.active ? -1 : b.id === state.active ? 1 : 0,
  );
}

export const TOPICS = {
  fantasy: "奇幻冒险",
  fable: "寓言 · 人性",
  love: "诗意 · 爱情",
};
export const DIFFICULTIES = {
  lighter: "相对轻量",
  layered: "需要细读",
  challenging: "语言挑战",
};
