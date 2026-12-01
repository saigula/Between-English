import { esc, icon, time, routeLink } from "../../shared/ui.js";
import {
  filterChapters,
  startedChapters,
  DIFFICULTIES,
  LENGTHS,
  TOPICS,
} from "../../domain/library.js";

const PAGE_SIZE = 10;

function libraryHref(route, overrides) {
  const params = new URLSearchParams();
  const selection = { ...route, ...overrides };
  for (const key of [
    "collection",
    "length",
    "difficulty",
    "topic",
    "sort",
    "q",
  ]) {
    if (selection[key] && !["all", "default"].includes(selection[key]))
      params.set(key, selection[key]);
  }
  if (selection.started) params.set("started", "yes");
  if (selection.page > 1) params.set("page", String(selection.page));
  return `library${params.size ? `?${params}` : ""}`;
}

function selectOptions(options, current) {
  return Object.entries(options)
    .map(
      ([value, label]) =>
        `<option value="${esc(value)}" ${current === value ? "selected" : ""}>${esc(label)}</option>`,
    )
    .join("");
}

function pager(route, page, pages) {
  if (pages < 2) return "";
  function turn(step, label) {
    const destination = page + step;
    const content = `${icon("back")}<span>${label}</span>`;
    if (destination < 1 || destination > pages)
      return `<span class="fine page-turn" aria-hidden="true">${content}</span>`;
    return `<a class="pill-btn quiet page-turn" href="#/${esc(libraryHref(route, { page: destination }))}" aria-label="${label}">${content}</a>`;
  }
  return `<nav class="catalog-pages" aria-label="篇目分页">
    ${turn(-1, "上一页")}
    <select id="library-page" class="filter-select" aria-label="跳到篇目页">
      ${Array.from({ length: pages }, (_, index) => {
        const n = index + 1;
        return `<option value="#/${esc(libraryHref(route, { page: n }))}" ${n === page ? "selected" : ""}>第 ${n} / ${pages} 页</option>`;
      }).join("")}
    </select>
    ${turn(1, "下一页")}
  </nav>`;
}

export function library({
  catalog,
  collections,
  state,
  route,
  coverPath = "",
  filtersOpen = false,
}) {
  const started = startedChapters(catalog, state);
  const continued = started[0];
  const matching = filterChapters(route.started ? started : catalog, route);
  const pageCount = Math.max(1, Math.ceil(matching.length / PAGE_SIZE));
  const page = Math.min(route.page || 1, pageCount);
  const start = (page - 1) * PAGE_SIZE;
  const items = matching.slice(start, start + PAGE_SIZE);
  const currentBoard = route.collection || "all";
  const board = collections.find((entry) => entry.id === currentBoard);
  const advanced = [
    route.length && route.length !== "all",
    route.difficulty && route.difficulty !== "all",
    route.topic && route.topic !== "all",
    route.sort && route.sort !== "default",
    route.started,
  ].filter(Boolean).length;

  const resume = continued && state.sessions[continued.id];
  return `<div class="library-view library-overview">
    <header class="library-cover">
      ${coverPath ? `<div class="library-cover-art" aria-hidden="true" style="background-image:url('${esc(coverPath)}')"></div>` : ""}
      <div class="library-heading">
        <h1 tabindex="-1"><span class="library-title-phone">选篇</span><span class="library-title-web">听读书架</span></h1>
        <p class="fine">${catalog.length} 篇双语听读 · ${collections.length} 个板块</p>
      </div>
    </header>
    ${
      resume
        ? `<section class="resume-banner glass" aria-label="接着上次">
      <div class="resume-copy">
        <span class="fine">接着上次 · <span class="mono">${time(resume.position || 0)}</span></span>
        <strong>${esc(continued.titleZh)}</strong>
      </div>
      ${routeLink(`listen/${continued.id}`, `${icon("play")} 继续`, "pill-btn primary")}
    </section>`
        : ""
    }

    <section class="catalog-panel glass" aria-labelledby="catalog-heading">
      <form id="library-filter" class="filter-row">
        <input type="hidden" name="collection" value="${esc(currentBoard)}" />
        <div class="search-field">
          ${icon("search")}
          <input id="library-search" class="search-box" name="q" type="search" enterkeyhint="search" maxlength="120" value="${esc(route.q || "")}" placeholder="搜索中英文篇名" aria-label="搜索篇目" />
          <button class="pill-btn" type="submit">搜索</button>
        </div>
        <button type="button" class="pill-btn soft" id="catalog-filter-toggle" data-action="toggle-filters" aria-controls="catalog-filter-fields" aria-expanded="${filtersOpen}">筛选${advanced ? ` (${advanced})` : ""}${icon("down")}</button>
        <div class="filter-fields" id="catalog-filter-fields" ${filtersOpen ? "" : "hidden"}>
          <select id="length-filter" class="filter-select" name="length" aria-label="按时长筛选">
            ${selectOptions({ all: "全部时长", ...LENGTHS }, route.length || "all")}
          </select>
          <select id="difficulty-filter" class="filter-select" name="difficulty" aria-label="按难度筛选">
            ${selectOptions({ all: "全部难度", ...DIFFICULTIES }, route.difficulty || "all")}
          </select>
          <select id="topic-filter" class="filter-select" name="topic" aria-label="按体裁筛选">
            ${selectOptions({ all: "全部体裁", ...TOPICS }, route.topic || "all")}
          </select>
          <select id="sort-filter" class="filter-select" name="sort" aria-label="排序方式">
            ${selectOptions({ default: "默认排序", shortest: "最短优先", longest: "最长优先" }, route.sort || "default")}
          </select>
          <label class="started-toggle"><input type="checkbox" name="started" ${route.started ? "checked" : ""} />只看已开启</label>
        </div>
      </form>

      <div class="board-picker">
        <h2 class="board-heading">板块目录</h2>
        <nav class="board-grid" aria-label="板块目录">
          <a class="board-clear pill-btn quiet" href="#/${esc(libraryHref(route, { collection: "all", page: 1 }))}" aria-current="${board ? "false" : "page"}">全部篇目</a>
          ${collections
            .map((entry) => {
              const count = catalog.filter(
                (c) => c.collection === entry.id,
              ).length;
              return `<a class="board-choice" data-category="${esc(entry.id)}" href="#/${esc(libraryHref(route, { collection: entry.id, page: 1 }))}" aria-current="${currentBoard === entry.id ? "page" : "false"}"><strong>${esc(entry.title)}</strong><span class="fine">${count} 篇</span></a>`;
            })
            .join("")}
        </nav>
      </div>

      <div class="catalog-results">
        <div class="results-header">
          <div class="section-bar results-heading">
            <h2 id="catalog-heading" tabindex="-1">${board ? esc(board.title) : "全部篇目"} <span class="fine">${matching.length} 篇</span></h2>
            ${route.q || advanced ? routeLink(libraryHref({}, { collection: currentBoard, page: 1 }), "重置筛选", "pill-btn quiet") : ""}
          </div>
          ${pager(route, page, pageCount)}
        </div>
      ${
        items.length
          ? `<div class="article-grid">
        ${items
          .map(
            (c) => `<article class="article-card" data-chapter="${esc(c.id)}">
          <div class="article-copy">
            <h3 class="article-title">${esc(c.titleZh)}</h3>
            <p class="article-en en-serif" lang="en">${esc(c.title)}</p>
            ${c.description ? `<p class="article-excerpt">${esc(c.description)}</p>` : ""}
            <div class="article-meta">
              <span class="mono">${time(c.duration)}</span>
              ${!board && c.book ? `<span class="article-book">${esc(c.book.title)}</span>` : ""}
              ${state.sessions[c.id]?.position > 0 ? `<span>已听 ${time(state.sessions[c.id].position)}</span>` : ""}
            </div>
          </div>
          <div class="article-actions">
            ${routeLink(`listen/${c.id}`, "纯听", "pill-btn soft")}
            ${routeLink(`study/${c.id}`, "精学", "pill-btn")}
          </div>
        </article>`,
          )
          .join("")}
      </div>`
          : '<p class="catalog-empty muted">没有符合条件的篇目。</p>'
      }
      ${page < pageCount ? routeLink(libraryHref(route, { page: page + 1 }), "下一页", "pill-btn soft next-catalog-page") : ""}
      </div>
    </section>
  </div>`;
}
