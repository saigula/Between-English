function compareChapterNumber(a, b) {
  return (
    (a.collection || "").localeCompare(b.collection || "") ||
    a.number - b.number ||
    a.id.localeCompare(b.id)
  );
}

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
          ? c.duration <= SHORT_SECONDS
          : length === "medium"
            ? c.duration > SHORT_SECONDS && c.duration <= LONG_SECONDS
            : c.duration > LONG_SECONDS)) &&
      (!query ||
        `${c.title} ${c.titleZh} ${c.book?.author || ""} ${c.book?.title || ""}`
          .toLocaleLowerCase()
          .includes(query)),
  );
  return result.sort((a, b) => {
    const durationOrder =
      sort === "shortest"
        ? a.duration - b.duration
        : sort === "longest"
          ? b.duration - a.duration
          : 0;
    return durationOrder || compareChapterNumber(a, b);
  });
}
export function startedChapters(catalog, state) {
  const chapters = catalog.filter((c) => state.sessions[c.id]);
  return chapters.sort((a, b) =>
    a.id === state.active ? -1 : b.id === state.active ? 1 : 0,
  );
}

export function reviewPassages(catalog, state, limit = 3) {
  const saved = catalog.flatMap((c) =>
    Object.entries(state.sessions[c.id]?.drafts || {})
      .filter(([, draft]) => draft.first !== null)
      .map(([paragraph]) => ({ chapter: c.id, paragraph: Number(paragraph) })),
  );
  const seen = new Set();
  return [...saved, ...state.clips, ...(state.wordContexts || [])]
    .filter(({ chapter, paragraph }) => {
      const key = `${chapter}:${paragraph}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, limit);
}

// 时长分档按实际 270 篇音频分布（中位数约 4 分钟）：3 分钟内、3–5 分钟、5 分钟以上。
export const SHORT_SECONDS = 180;
export const LONG_SECONDS = 300;
export const LENGTHS = {
  short: "3 分钟内",
  medium: "3–5 分钟",
  long: "5 分钟以上",
};

// 体裁取自各篇制作说明的虚构状态，不代表难度或学习效果。
export const TOPICS = {
  true: "真人真事",
  fiction: "原创故事",
  explainer: "知识解释",
  myth: "神话重述",
};
// 编辑标签描述素材的阅读负担，不代表学习者的能力等级。
export const DIFFICULTIES = {
  lighter: "简单",
  layered: "较难",
  challenging: "困难",
};

// 九大板块：音频与内容只按 C01–C09 归类；时长与难度只在万卷里作筛选条件。
export function boards(catalog, collections) {
  return collections.map((board) => ({
    ...board,
    chapters: catalog.filter((c) => c.collection === board.id),
  }));
}
