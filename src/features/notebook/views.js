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

function wordRoute(query, recall) {
  const params = new URLSearchParams({ view: "words" });
  if (query) params.set("q", query);
  if (recall) params.set("recall", "yes");
  return `notebook?${params}`;
}

function empty(title, offerLibrary = false) {
  return `<div class="notebook-empty"><h3>${title}</h3>
    ${offerLibrary ? routeLink("library", "去选篇", "pill-btn seal-outline") : ""}
  </div>`;
}

function marksView(marks) {
  if (!marks.length) return empty("暂无标疑难句", true);
  return `<div class="notebook-tools">
    ${action("play-marked-radio", `${icon("play")} 回听第一处`, "", "pill-btn primary")}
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
        ${action("remove-mark-global", "取消标疑", `data-chapter="${chapter.id}" data-index="${index}"`, "pill-btn")}
      </div>
    </article>`;
    })
    .join("")}</div>`;
}

function wordsView(words, dictionary, route) {
  if (!words.length) return empty("暂无生词", true);
  const q = route.q?.trim() || "";
  const query = q.toLocaleLowerCase();
  const results = words.filter(
    ({ word, records }) =>
      !query ||
      [
        word,
        ...records.map((record) => record.meaning),
        ...(dictionary[word]?.senses || []),
      ].some(
        (item) =>
          typeof item === "string" && item.toLocaleLowerCase().includes(query),
      ),
  );
  return `<div class="notebook-tools vocabulary-tools">
    <form id="notebook-word-search" class="search-field">
      ${icon("search")}<input id="vocabulary-query" class="search-box" type="search" name="q" value="${esc(q)}" maxlength="80" aria-label="搜索生词" placeholder="搜索生词" />
      <button type="submit" class="pill-btn">搜索</button>
    </form>
    ${routeLink(wordRoute(q, !route.recall), route.recall ? "显示释义" : "遮住释义", "pill-btn seal-outline")}
    ${q ? routeLink(wordRoute("", route.recall), "清除搜索", "pill-btn") : ""}
  </div>
  ${
    results.length
      ? `<div class="notebook-records">${results
          .map((group) =>
            vocabularyCard(group, dictionary, { recall: route.recall }),
          )
          .join("")}</div>`
      : empty("没有找到匹配的生词")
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
        ${routeLink(`listen/${chapter.id}`, "纯听", "pill-btn seal-outline")}
        ${routeLink(`study/${chapter.id}`, "精学", "pill-btn")}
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

function notesView(notes, attempts, state, catalog, practice) {
  const archived = Object.entries(state.retired?.sessions || {}).flatMap(
    ([id, session]) =>
      Object.values(session?.drafts || {})
        .filter((draft) => typeof draft?.first === "string")
        .map((draft) => ({
          title: catalog.find((chapter) => chapter.id === id)?.titleZh || id,
          text: draft.first,
        })),
  );
  if (!notes.length && !attempts.length && !archived.length && !practice.length)
    return empty("暂无手记");
  return `<div class="notebook-records">
    ${notes
      .map(
        (chapter) => `<article class="note-card journal-entry">
      <h3>${esc(chapter.titleZh)}</h3><p class="notebook-personal">${esc(state.sessions[chapter.id].note)}</p>
      <div class="article-actions">${routeLink(`study/${chapter.id}?tab=notes`, "编辑手记", "pill-btn seal-outline")}</div>
    </article>`,
      )
      .join("")}
    ${attempts
      .map(
        ({
          chapter,
          paragraph,
          first,
        }) => `<article class="note-card journal-entry">
      <h3>${esc(chapter.titleZh)}</h3><p class="fine">第 ${paragraph + 1} 段 · 首次背诵记录</p>
      <p class="en-serif notebook-personal" lang="en">${esc(first)}</p>
    </article>`,
      )
      .join("")}
    ${
      archived.length
        ? `<details id="notebook-archived" class="lesson-disclosure journal-entry"><summary>旧版背诵记录 · ${archived.length}</summary>
      ${archived.map((entry) => `<div><strong>${esc(entry.title)}</strong><p>${esc(entry.text)}</p></div>`).join("")}</details>`
        : ""
    }
    ${
      practice.length
        ? `<details id="notebook-old-writing" class="lesson-disclosure journal-entry"><summary>过往造句 · ${practice.length}</summary>
      ${practice
        .map(
          (
            entry,
          ) => `<div class="lesson-row"><span class="en-serif" lang="en">${esc(entry.text)}</span>
        ${action("remove-custom-sentence", "移除", `data-id="${esc(entry.id)}"`, "pill-btn")}</div>`,
        )
        .join("")}</details>`
        : ""
    }
  </div>`;
}

export function notebookView({
  catalog,
  state,
  route,
  english,
  dictionary = {},
  practice = [],
  scene = "",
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
  const notes = catalog.filter((chapter) =>
    state.sessions[chapter.id]?.note?.trim(),
  );
  const attempts = catalog.flatMap((chapter) =>
    Object.entries(state.sessions[chapter.id]?.drafts || {})
      .filter(([, draft]) => typeof draft.first === "string")
      .map(([paragraph, draft]) => ({
        chapter,
        paragraph: Number(paragraph),
        first: draft.first,
      })),
  );
  const tabs = [
    ["marks", "标疑难句", marks.length, () => marksView(marks)],
    [
      "words",
      "生词本",
      words.length,
      () => wordsView(words, dictionary, route),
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
    [
      "clips",
      "原文摘录",
      state.clips.length,
      () => clipsView(state.clips, catalog, english),
    ],
    [
      "notes",
      "手记与历史",
      notes.length + attempts.length + practice.length,
      () => notesView(notes, attempts, state, catalog, practice),
    ],
  ];
  const [, title, count, render] = tabs.find(([id]) => id === view) || tabs[0];
  return `<div class="library-view notebook-view">
    <section class="catalog-panel paper-panel">
      <header class="section-bar notebook-cover">${scene}<div><h1 tabindex="-1">笔记本</h1></div>
        ${action("export-notes", "导出备份", "", "pill-btn seal-outline")}
      </header>
      <div class="notebook-spread">
        <nav class="notebook-tabs" aria-label="笔记分类">${tabs
          .map(
            ([id, label, total]) =>
              `<a href="#/notebook?view=${id}" aria-current="${view === id ? "page" : "false"}">
            <span>${label}</span><span class="mono">${total}</span></a>`,
          )
          .join("")}</nav>
        <section class="notebook-sheet" aria-labelledby="notebook-heading">
          <div class="notebook-section-title"><h2 id="notebook-heading" tabindex="-1">${title}</h2><span class="fine mono">${count} ${view === "favorites" ? "篇" : "条"}</span></div>
          ${render()}
        </section>
      </div>
    </section>
  </div>`;
}
