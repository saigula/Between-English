// 由 tools/export-miniprogram.mjs 生成，请勿手改；改 data/ 或 src/domain/ 后重新导出。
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

// 时长分档按实际音频秒数：短篇约 2–5 分钟，长篇约 6–9 分钟。
export const SHORT_SECONDS = 300;
export const LONG_SECONDS = 450;
export const LENGTHS = {
  short: "5 分钟内",
  medium: "5–7.5 分钟",
  long: "7.5 分钟以上",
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

export const EDITOR_RECOMMENDATIONS = [
  {
    chapter: "c02-19",
    reason:
      "一张全家福里多出一只手套。线索在揭底前都已交代，适合先整篇听，再回头找线索。",
  },
  {
    chapter: "c09-01",
    reason:
      "《山海经》寥寥几笔的精卫，加上后人的三种读法；篇幅短，句子清楚，适合背诵。",
  },
  {
    chapter: "c04-19",
    reason:
      "太阳落下了，夜晚却没有来。用一个场景讲清日落与暮光的区别，地点和数字都具体。",
  },
  {
    chapter: "c01-23",
    reason:
      "从一句古方到一百九十次失败后的发现；较长的真实故事，适合按部分慢慢听。",
  },
  {
    chapter: "c07-24",
    reason:
      "导航为什么让你右转进小街？把日常经验拆成网络、成本与估算，结构清楚。",
  },
];

// 九大板块：音频与内容只按 C01–C09 归类；时长与难度只在万卷里作筛选条件。
export function boards(catalog, collections) {
  return collections.map((board) => ({
    ...board,
    chapters: catalog.filter((c) => c.collection === board.id),
  }));
}
