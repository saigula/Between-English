import { groupedVocabulary } from "../../domain/learning.js";
import { filterChapters } from "../../domain/library.js";
import {
  esc,
  icon,
  time,
  routeLink,
  action,
  favoriteControl,
} from "../../shared/ui.js";
import { vocabularyCard } from "../../shared/vocabulary.js";

function wordRoute({ q, recall, chapter, saved }) {
  const params = new URLSearchParams({ view: "words" });
  if (q) params.set("q", q);
  if (recall) params.set("recall", "yes");
  if (chapter) params.set("chapter", chapter);
  if (saved) params.set("saved", "yes");
  return `notebook?${params}`;
}

function empty(title, offerLibrary = false) {
  return `<div class="notebook-empty"><h3>${title}</h3>
    ${offerLibrary ? routeLink("library", "前往文库", "pill-btn seal-outline") : ""}
  </div>`;
}

function marksView(marks) {
  if (!marks.length) return empty("暂无回听书签", true);
  return `<div class="notebook-tools">
    ${action("play-marked-radio", `${icon("play")} ${marks.length > 1 ? "连续回听书签" : "回听书签"}`, "", "pill-btn primary")}
  </div><div class="notebook-records">${marks
    .map(({ chapter, mark, index }) => {
      const text = chapter.paragraphs?.[mark.paragraph] || "";
      return `<article class="note-card journal-entry">
      <h3>${esc(chapter.titleZh)}</h3>
      <p class="fine mono">${time(mark.start)}–${time(mark.end)}</p>
      ${text ? `<p class="notebook-excerpt en-serif" lang="en">${esc(text.slice(0, 140))}${text.length > 140 ? "…" : ""}</p>` : ""}
      <div class="article-actions">
        ${action("review-range", "回听这段", `data-chapter="${chapter.id}" data-start="${mark.start}" data-end="${mark.end}"`, "pill-btn seal-outline")}
        ${routeLink(`study/${chapter.id}?tab=read${mark.paragraph !== null ? `&paragraph=${mark.paragraph}` : ""}`, "查看要点", "pill-btn")}
        ${action("remove-mark-global", "移除书签", `data-chapter="${chapter.id}" data-index="${index}"`, "pill-btn")}
      </div>
    </article>`;
    })
    .join("")}</div>`;
}

function chapterFilter(ids, catalog, selected) {
  const titles = new Map(
    catalog.map((chapter) => [chapter.id, chapter.titleZh]),
  );
  const options = [...new Set([...ids, selected].filter(Boolean))].sort(
    (a, b) => a.localeCompare(b, "en", { numeric: true }),
  );
  if (!options.length) return "";
  return `<label class="notebook-chapter-field" for="notebook-chapter">
    <span>按篇目筛选</span>
    <select id="notebook-chapter" class="filter-select">
      <option value="">全部篇目</option>
      ${options.map((id) => `<option value="${esc(id)}"${selected === id ? " selected" : ""}>${esc(id.toUpperCase())}${titles.has(id) ? ` · ${esc(titles.get(id))}` : ""}</option>`).join("")}
    </select>
  </label>`;
}

function wordsView(words, dictionary, route, catalog) {
  const q = route.q?.trim() || "";
  const query = q.toLocaleLowerCase();
  const chapterIds = words.flatMap(({ records }) =>
    records.map((record) => record.chapter),
  );
  const scoped = route.chapter
    ? words
        .map((group) => ({
          ...group,
          records: group.records.filter(
            (record) => record.chapter === route.chapter,
          ),
        }))
        .filter(({ records }) => records.length)
    : words;
  const results = scoped
    .filter(({ favorite }) => !route.saved || favorite)
    .filter(
      ({ word, records }) =>
        !query ||
        [
          word,
          ...records.map((record) => record.meaning),
          ...(dictionary[word]?.senses || []),
        ].some(
          (item) =>
            typeof item === "string" &&
            item.toLocaleLowerCase().includes(query),
        ),
    );
  const titles = new Map(
    catalog.map((chapter) => [chapter.id, chapter.titleZh]),
  );
  return `${chapterFilter(chapterIds, catalog, route.chapter)}
  ${
    words.length
      ? `<div class="notebook-tools vocabulary-tools">
    <form id="notebook-word-search" class="search-field">
      ${icon("search")}<input id="vocabulary-query" class="search-box" type="search" name="q" value="${esc(q)}" maxlength="80" aria-label="搜索生词" placeholder="搜索生词" />
      <button type="submit" class="pill-btn">搜索</button>
    </form>
    ${routeLink(wordRoute({ ...route, saved: !route.saved }), route.saved ? "显示全部生词" : "只看收藏", "pill-btn seal-outline")}
    ${routeLink(wordRoute({ ...route, recall: !route.recall }), route.recall ? "显示释义" : "遮住释义", "pill-btn")}
    ${q ? routeLink(wordRoute({ ...route, q: "" }), "清除搜索", "pill-btn") : ""}
  </div>`
      : ""
  }
  ${
    results.length
      ? `<div class="notebook-records">${results
          .map((group) =>
            vocabularyCard(group, dictionary, {
              recall: route.recall,
              chapter: route.chapter || "",
              titles,
            }),
          )
          .join("")}</div>`
      : empty(
          !words.length
            ? "暂无生词"
            : route.saved && !q
              ? "当前筛选下暂无收藏生词"
              : "没有找到匹配的生词",
          !words.length,
        )
  }`;
}

function favoritesView(favorites, archived, state) {
  if (!favorites.length && !archived.length) return empty("暂无收藏篇目", true);
  return `<div class="notebook-records">${favorites
    .map(
      (chapter) => `
    <article class="note-card journal-entry">
      <header class="journal-entry-header"><div>
        <p class="fine mono">${esc(chapter.id.toUpperCase())} · ${time(chapter.duration)}</p>
        <h3>${esc(chapter.titleZh)}</h3>
        <p class="muted en-serif" lang="en">${esc(chapter.title)}</p>
      </div>${favoriteControl(chapter, state)}</header>
      <div class="article-actions">
        ${routeLink(`listen/${chapter.id}`, "聆听", "pill-btn seal-outline")}
        ${routeLink(`study/${chapter.id}`, "研读", "pill-btn")}
      </div>
    </article>`,
    )
    .join("")}</div>
    ${archived.length ? `<details class="lesson-disclosure journal-entry"><summary>下架篇目收藏 · ${archived.length}</summary><ul>${archived.map((id) => `<li>${esc(id.toUpperCase())}</li>`).join("")}</ul></details>` : ""}`;
}

function recitationsView(saved, catalog) {
  if (!saved.length) return empty("暂无背诵收藏", true);
  return `<div class="notebook-records">${saved
    .map((item) => {
      const chapter = catalog.find((entry) => entry.id === item.chapter);
      if (!chapter) return "";
      return `<article class="note-card journal-entry">
      <header class="journal-entry-header"><div>
        <h3>${esc(chapter.titleZh)}</h3>
        <p class="fine">${item.kind === "paragraph" ? `第 ${item.index + 1} 段` : `第 ${item.index + 1} 句`}</p>
      </div>${action("toggle-recitation", "取消收藏", `data-chapter="${chapter.id}" data-kind="${item.kind}" data-index="${item.index}" aria-pressed="true"`, "pill-btn")}</header>
      <details id="notebook-recite-${chapter.id}-${item.kind}-${item.index}" class="lesson-disclosure">
        <summary>查看英文 ${icon("down")}</summary><p class="notebook-excerpt en-serif" lang="en">${esc(item.quote)}</p>
      </details>
      <div class="article-actions">
        ${action("review-range", "听原音", `data-chapter="${chapter.id}" data-kind="${item.kind}" data-index="${item.index}"`, "pill-btn seal-outline")}
        ${routeLink(`study/${chapter.id}?tab=recite`, "去背诵", "pill-btn")}
      </div>
    </article>`;
    })
    .join("")}</div>`;
}

function clipsView(clips, catalog, english) {
  if (!clips.length) return empty("暂无原文摘录", true);
  return `<div class="notebook-records">${clips
    .map((item) => {
      const chapter = catalog.find((entry) => entry.id === item.chapter);
      if (!chapter) return "";
      const text = chapter.paragraphs?.[item.paragraph];
      return `<article class="note-card journal-entry">
      <h3>${esc(chapter.titleZh)}</h3>
      <p class="fine">第 ${item.paragraph + 1} 段</p>
      ${text ? `<p class="notebook-excerpt en-serif" lang="en">${english(text, { chapter, paragraph: item.paragraph })}</p>` : ""}
      <div class="article-actions">
        ${action("review-range", "听原音", `data-chapter="${chapter.id}" data-paragraph="${item.paragraph}"`, "pill-btn seal-outline")}
        ${routeLink(`study/${chapter.id}?tab=read&paragraph=${item.paragraph}`, "查看要点", "pill-btn")}
        ${action("remove-clip", "移除摘录", `data-chapter="${chapter.id}" data-paragraph="${item.paragraph}"`, "pill-btn")}
      </div>
    </article>`;
    })
    .join("")}</div>`;
}

function chapterHistory(state, practice) {
  const chapters = new Map();
  function add(id, entry, key) {
    if (!chapters.has(id)) chapters.set(id, new Map());
    const records = chapters.get(id);
    if (!records.has(key)) records.set(key, entry);
  }
  for (const [sessions, archived] of [
    [state.sessions, false],
    [state.retired?.sessions || {}, true],
  ]) {
    for (const [id, session] of Object.entries(sessions)) {
      for (const note of session?.sentenceNotes || [])
        add(
          id,
          { ...note, type: "annotation", archived },
          JSON.stringify(["sentence", note.index, note.quote, note.text]),
        );
      if (typeof session?.note === "string" && session.note.trim())
        add(
          id,
          { type: "legacy-note", text: session.note },
          JSON.stringify(["note", session.note]),
        );
      for (const [paragraph, draft] of Object.entries(session?.drafts || {})) {
        if (typeof draft?.first !== "string" || !draft.first.trim()) continue;
        add(
          id,
          {
            type: "recall",
            paragraph: Number(paragraph),
            text: draft.first,
            archived,
          },
          JSON.stringify(["recall", paragraph, draft.first]),
        );
      }
    }
  }
  for (const { chapter, id, text } of practice)
    add(
      chapter,
      { type: "practice", id, text },
      JSON.stringify(["practice", id]),
    );
  return [...chapters].sort(([a], [b]) =>
    a.localeCompare(b, "en", { numeric: true }),
  );
}

function historyEntry(chapterId, entry) {
  if (entry.type === "annotation")
    return `<li class="history-entry">
      <div class="history-entry-header">
        <h4>${entry.archived ? "旧版批注" : "原文批注"} · 第 ${entry.index + 1} 句</h4>
        ${entry.archived ? "" : routeLink(`study/${esc(chapterId)}?tab=original&sentence=${entry.index}`, "回到原句", "pill-btn seal-outline")}
      </div>
      <blockquote class="notebook-excerpt en-serif" lang="en">${esc(entry.quote)}</blockquote>
      <p class="notebook-personal">${esc(entry.text)}</p>
    </li>`;
  const label =
    entry.type === "recall"
      ? `${entry.archived ? "旧版" : ""}首次背诵 · 第 ${entry.paragraph + 1} 段`
      : entry.type === "practice"
        ? "过往造句"
        : "旧版篇目笔记";
  const english = entry.type === "recall" || entry.type === "practice";
  return `<li class="history-entry">
    <div class="history-entry-header">
      <h4>${label}</h4>
      ${entry.type === "practice" ? action("remove-custom-sentence", "移除", `data-id="${esc(entry.id)}"`, "pill-btn") : ""}
    </div>
    <p class="notebook-personal${english ? " en-serif" : ""}"${english ? ' lang="en"' : ""}>${esc(entry.text)}</p>
  </li>`;
}

function notesView(history, catalog, selected) {
  const scoped = selected ? history.filter(([id]) => id === selected) : history;
  return `${chapterFilter(
    history.map(([id]) => id),
    catalog,
    selected,
  )}
  ${
    scoped.length
      ? `<div class="notebook-records">
    ${scoped
      .map(([id, records]) => {
        const title =
          catalog.find((chapter) => chapter.id === id)?.titleZh ||
          id.toUpperCase();
        return `<article class="note-card journal-entry chapter-history" data-chapter="${esc(id)}">
        <header><span class="mono fine muted">${esc(id.toUpperCase())}</span><h3>${esc(title)}</h3></header>
        <ul role="list">${[...records.values()].map((entry) => historyEntry(id, entry)).join("")}</ul>
      </article>`;
      })
      .join("")}
  </div>`
      : empty(selected ? "本篇暂无手记" : "暂无手记")
  }`;
}

export function notebookView({
  catalog,
  state,
  route,
  english,
  dictionary = {},
  practice = [],
}) {
  const view = route.view === "attempts" ? "notes" : route.view || "marks";
  const marks = catalog.flatMap((chapter) =>
    (state.sessions[chapter.id]?.marks || []).map((mark, index) => ({
      chapter,
      mark,
      index,
    })),
  );
  const words = groupedVocabulary(state);
  const favorites = filterChapters(
    catalog.filter((chapter) => state.favorites?.includes(chapter.id)),
  );
  const archivedFavorites = state.retired?.favorites || [];
  const saved = state.recitations || [];
  const history = chapterHistory(state, practice);
  const tabs = [
    ["marks", "回听书签", marks.length, () => marksView(marks)],
    [
      "words",
      "生词本",
      words.length,
      () => wordsView(words, dictionary, route, catalog),
    ],
    [
      "favorites",
      "篇目收藏",
      favorites.length,
      () => favoritesView(favorites, archivedFavorites, state),
    ],
    [
      "recitations",
      "背诵收藏",
      saved.length,
      () => recitationsView(saved, catalog),
    ],
    ...(state.clips.length > 0 || view === "clips"
      ? [
          [
            "clips",
            "原文摘录",
            state.clips.length,
            () => clipsView(state.clips, catalog, english),
          ],
        ]
      : []),
    [
      "notes",
      "手记与历史",
      history.reduce((total, [, records]) => total + records.size, 0),
      () => notesView(history, catalog, route.chapter),
    ],
  ];
  const [, title, , render] = tabs.find(([id]) => id === view) || tabs[0];
  return `<div class="library-view notebook-view">
    <section class="catalog-panel paper-panel">
      <header class="section-bar notebook-cover"><div><h1 tabindex="-1">札记</h1></div>
        ${action("export-notes", "导出备份", "", "pill-btn seal-outline")}
      </header>
      <div class="notebook-spread">
        <nav class="notebook-tabs" aria-label="札记分类">${tabs
          .map(
            ([id, label, total]) =>
              `<a href="#/notebook?view=${id}" aria-current="${view === id ? "page" : "false"}">
            <span>${label}</span><span class="mono">${total}</span></a>`,
          )
          .join("")}</nav>
        <section class="notebook-sheet" aria-labelledby="notebook-heading">
          <div class="notebook-section-title"><h2 id="notebook-heading" tabindex="-1">${title}</h2></div>
          ${render()}
        </section>
      </div>
    </section>
  </div>`;
}
