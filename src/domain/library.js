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

export const TOPICS = {
  fantasy: "奇幻冒险",
  fable: "寓言 · 人性",
  love: "诗意 · 爱情",
};
// 编辑标签描述素材的阅读负担，不代表学习者的能力等级。
export const DIFFICULTIES = {
  lighter: "简单",
  layered: "较难",
  challenging: "困难",
};

export const EDITOR_RECOMMENDATIONS = [
  {
    chapter: "alice-1",
    reason:
      "从追逐白兔到掉进地洞，场景逐步展开；开篇就能进入故事，长句与古典表达可配合原文细读。",
  },
  {
    chapter: "wilde-3",
    reason:
      "花园从寒冬走向春天，情节线索直接；约十分钟的独立故事，仍保留文学用词与象征。",
  },
  {
    chapter: "wilde-2",
    reason:
      "玫瑰串起学生的愿望与夜莺的歌声，诗意描写通向结尾的反转，适合分段体会意象。",
  },
  {
    chapter: "wilde-1",
    reason:
      "雕像与燕子把城市里不同人物的处境连在一起；拟人化、比喻与长句适合逐段读听。",
  },
  {
    chapter: "alice-7",
    reason:
      "茶会里的谜语、时间双关与荒诞对话层层交错，可以细读人物怎样接话、转题与误解。",
  },
];

export const DISCOVERY_CATEGORIES = [
  { id: "fantasy", label: TOPICS.fantasy, filters: { topic: "fantasy" } },
  { id: "fable", label: TOPICS.fable, filters: { topic: "fable" } },
  { id: "love", label: TOPICS.love, filters: { topic: "love" } },
  { id: "short", label: "15 分钟以内", filters: { length: "short" } },
  { id: "standalone", label: "独立故事", filters: { collection: "wilde" } },
  { id: "sequence", label: "连续章节", filters: { collection: "alice" } },
  {
    id: "lighter",
    label: DIFFICULTIES.lighter,
    filters: { difficulty: "lighter" },
  },
  {
    id: "layered",
    label: DIFFICULTIES.layered,
    filters: { difficulty: "layered" },
  },
  {
    id: "challenging",
    label: DIFFICULTIES.challenging,
    filters: { difficulty: "challenging" },
  },
];

// 书斋分类书架：每类由编辑挑选三篇代表作，"全部"链接复用目录筛选。
export const SHELVES = [
  {
    id: "short",
    label: "十五分钟以内",
    en: "SHORT LISTENS",
    note: "一杯茶的时间，听完一个完整章节。",
    colour: "zhuqing",
    filters: { length: "short" },
    picks: ["alice-11", "alice-2", "alice-8"],
  },
  {
    id: "wonderland",
    label: "奇幻冒险",
    en: "INTO WONDERLAND",
    note: "爱丽丝十二章连续故事，一章一章往下听。",
    colour: "dianlan",
    filters: { topic: "fantasy" },
    picks: ["alice-1", "alice-7", "alice-9"],
  },
  {
    id: "fables",
    label: "寓言与人性",
    en: "WILDE’S FABLES",
    note: "王尔德的独立短篇：温柔、自私、牺牲与爱。",
    colour: "yanzhi",
    filters: { collection: "wilde" },
    picks: ["wilde-1", "wilde-2", "wilde-3"],
  },
  {
    id: "long",
    label: "二十分钟以上",
    en: "LONG LISTENS",
    note: "情节更长、人物更多，留给整段的安静时间。",
    colour: "zhe",
    filters: { length: "long" },
    picks: ["wilde-4", "alice-10", "wilde-5"],
  },
];
