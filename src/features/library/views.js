import { cover } from "./illustration.js";
import {
  esc,
  time,
  pad,
  routeLink,
  action,
  tone,
  wave,
} from "../../shared/ui.js";
import { STAGES } from "../../domain/session.js";
import { mascot, mascotCarrying } from "../../shared/mascot.js";
import {
  filterChapters,
  startedChapters,
  reviewPassages,
  TOPICS,
  DIFFICULTIES,
  EDITOR_RECOMMENDATIONS,
  LENGTHS,
  boards,
} from "../../domain/library.js";

const totalTime = (tracks) => {
  const d = tracks.reduce((t, c) => t + c.duration, 0);
  return { h: Math.floor(d / 3600), m: Math.round((d % 3600) / 60) };
};
const duration = (seconds) =>
  `<span class="duration-value" data-duration="${seconds}">${Math.floor(seconds / 60)} <small>分</small> ${pad(Math.floor(seconds % 60))} <small>秒</small></span>`;
const difficulty = (chapter) =>
  `<span class="difficulty-badge" data-difficulty="${esc(chapter.difficulty)}" title="${esc(chapter.difficultyNote)}">素材难度 · ${DIFFICULTIES[chapter.difficulty]}</span>`;
const status = (c, state) =>
  state.sessions[c.id]
    ? `已开启 · ${STAGES[state.sessions[c.id].stage]}`
    : "尚未开启";

function recommendations(catalog, continued) {
  const picks = EDITOR_RECOMMENDATIONS.map((entry) => ({
    ...entry,
    chapter: catalog.find((chapter) => chapter.id === entry.chapter),
  })).filter((entry) => entry.chapter);
  const n = picks.length;
  return `<section class="showcase recommendation-carousel" data-library-carousel role="region" aria-roledescription="轮播" aria-labelledby="recommendation-heading"><div class="section-head"><span class="eyebrow">EDITOR’S PICKS · 案头五卷</span><h2 id="recommendation-heading">今天，听哪一个故事？</h2></div><div class="fan-stage"><div class="fan" role="group" aria-label="选择一条推荐">${picks.map(({ chapter: c }, i) => `<button class="fan-rib" data-tone="${tone(c)}" data-carousel-go="${i}" aria-label="查看推荐 ${i + 1}：${esc(c.titleZh)}" aria-controls="recommendation-track" aria-current="${i === 0}" style="--k:${i};--n:${n}"><span class="rib-no">${pad(c.number)}</span><span class="rib-title">${esc(c.titleZh)}</span></button>`).join("")}<span class="fan-pivot" aria-hidden="true"></span></div><div class="recommendation-track" data-carousel-track id="recommendation-track" tabindex="0" aria-label="编辑推荐，可用左右方向键切换">${picks
    .map(({ chapter: c, reason }, i) => {
      return `<article class="editor-pick" data-tone="${tone(c)}" data-carousel-slide="${i}" data-chapter="${c.id}" data-difficulty="${c.difficulty}" data-active="${i === 0}" aria-hidden="${i !== 0}"${i ? " inert" : ""} role="group" aria-roledescription="推荐" aria-label="${i + 1} / ${n} · ${esc(c.titleZh)}"><div class="pick-copy"><span class="eyebrow">推荐 ${pad(i + 1)} / ${pad(n)} · ${esc(c.book.label)}</span><h2>${esc(c.titleZh)}</h2><p class="pick-english" lang="en">${esc(c.title)}</p><p class="pick-reason">${esc(reason)}</p><div class="pick-meta">${duration(c.duration)}${difficulty(c)}</div><a data-recommendation-listen href="#/room/${c.id}" class="button ${continued || i !== 0 ? "secondary" : "primary"}">听这个故事 <span aria-hidden="true">↗</span></a></div><span class="pick-seal" aria-hidden="true">${pad(c.number)}</span></article>`;
    })
    .join(
      "",
    )}</div></div><div class="carousel-controls"><button class="carousel-arrow" data-carousel-step="-1" aria-label="上一条推荐" aria-controls="recommendation-track" disabled><span aria-hidden="true">←</span></button><span class="carousel-position" data-carousel-status role="status" aria-live="polite" aria-atomic="true">1 / ${n}</span><button class="carousel-arrow" data-carousel-step="1" aria-label="下一条推荐" aria-controls="recommendation-track"><span aria-hidden="true">→</span></button><button class="carousel-pause" data-carousel-pause aria-pressed="false" aria-label="暂停自动轮播">暂停</button></div><p class="recommendation-note">按故事与文本特点挑选。难度是编辑判断的文本负担，不是听力测评。</p></section>`;
}

// 书橱：九门各占一格。每册书只代表一篇；书脊厚薄随时长，高矮与颜色由篇目编号定下，不随刷新变化。
const SPINES = [
  "dianlan",
  "yanzhi",
  "zhe",
  "dailan",
  "zhuqing",
  "dai",
  "yaqing",
  "hupo",
];
const seed = (id) =>
  [...id].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);
// 案头小物只是陈设，填在书后的空处：梅瓶、香炉、笔筒、卷轴、印盒、盆松。
const ORNAMENTS = [
  '<path style="fill:var(--dianlan)" d="M24 6h12v6q14 8 12 34-2 26-12 38H24Q14 72 12 46 10 20 24 12z"/><path fill="#fff" opacity=".5" d="M22 40q8-6 16 0-8 14-16 0z"/>',
  '<path style="fill:var(--zhe)" d="M8 52h44q0 18-22 22Q8 70 8 52zM12 72h5l-3 12h-4zM43 72h5l2 12h-4z"/><path style="stroke:var(--mohui)" fill="none" stroke-width="2" d="M30 48q-8-10 0-18t0-20"/><path style="fill:var(--qihei)" d="M4 48h52v6H4z"/>',
  '<path style="stroke:var(--qihei)" stroke-width="3" d="M22 52 14 8M30 52V4M38 52l8-42"/><path style="fill:var(--yaqing)" d="M12 46h36v38H12z"/><path fill="#fff" opacity=".25" d="M16 54h4v24h-4z"/>',
  '<g style="fill:var(--xiangse)"><rect x="4" y="62" width="52" height="11" rx="5"/><rect x="8" y="73" width="48" height="11" rx="5"/></g><path style="fill:var(--yanzhi)" d="M28 60h6v26h-6z"/><circle style="fill:var(--zhe)" cx="4" cy="67.5" r="4"/><circle style="fill:var(--zhe)" cx="56" cy="78.5" r="4"/>',
  '<path style="fill:var(--qihei)" d="M6 66h30v18H6z"/><path style="fill:var(--zhusha)" d="M38 50h18v34H38z"/><path fill="#fff" opacity=".6" d="M42 70h10v10H42z"/><circle style="fill:var(--yanzhi)" cx="21" cy="66" r="9"/>',
  '<path style="fill:var(--zhe)" d="M4 76h52l-6 8H10z"/><path style="stroke:var(--qihei)" stroke-width="3" fill="none" d="M30 76q-6-18 6-30 8-8 2-20"/><path style="fill:var(--zhuqing)" d="M14 40q16-10 34 0-16 6-34 0zM22 22q12-8 26 0-12 5-26 0zM8 58q14-8 26 0-12 5-26 0z"/>',
];
function shelves(catalog, collections) {
  return `<section class="shelves" aria-labelledby="shelves-heading"><div class="section-head"><span class="eyebrow">THE BOOKCASE · 九门书橱</span><h2 id="shelves-heading">满架书声，随手抽一册。</h2><p>人物、创意、科普、地理、心理、自然、科技、艺术、神话，九门各占一格。书脊越厚，篇幅越长；抽出一册，先看它讲些什么。</p></div><div class="bookcase">${boards(
    catalog,
    collections,
  )
    .map(
      (b, n) =>
        `<section class="shelf" id="board-${b.id}" data-shelf="${b.id}" data-board="${b.id}" aria-labelledby="shelf-${b.id}"><header class="shelf-label"><span class="shelf-no">${b.label}</span><h3 id="shelf-${b.id}">${esc(b.title)}</h3><a class="shelf-all" data-shelf-all href="#/catalog?collection=${b.id}">全部 <span data-category-count>${b.chapters.length}</span> 篇</a></header><div class="shelf-cards">${b.chapters
          .map((c, i) => {
            const h = seed(c.id);
            const w = Math.round(Math.min(64, Math.max(40, c.duration / 9)));
            const lean = i === b.chapters.length - 1 && i < 3 && h % 3;
            return `<a class="shelf-card" href="#/story/${c.id}" style="--w:${w}px;--h:${176 + (h % 6) * 9}px;--c:var(--${SPINES[(h >> 3) % SPINES.length]})${lean ? `;--lean:${lean * 4}deg` : ""}"><span class="book-title">${esc(c.titleZh)}</span><span class="book-meta">${pad(c.number)} · ${time(c.duration)}</span></a>`;
          })
          .join(
            "",
          )}<svg class="shelf-orn" viewBox="0 0 60 88" aria-hidden="true">${ORNAMENTS[n % ORNAMENTS.length]}</svg></div></section>`,
    )
    .join("")}</div></section>`;
}

export function library({ catalog, collections, state }) {
  const continued = startedChapters(catalog, state)[0];
  const reviews = reviewPassages(catalog, state);
  const found = catalog.find((c) => c.preview) || catalog[0];
  const first = {
    ...found,
    preview: found.preview || found.paragraphs?.[0] || "",
  };
  const line = first.preview.split(/(?<=[:;.?!])\s/)[0];
  return `<div class="study-hub">
<header class="hub-mast"><div class="hub-title"><span class="eyebrow">REALM 壹 · STUDY</span><h1 tabindex="-1"><span class="brush">书斋</span></h1><p class="hub-motto">灯下一卷，慢慢听透。</p><p>坐下来，把一个故事听懂、读透、背下来。</p><a class="realm-hop" href="#/commute" data-realm-enter="commute"><span>在路上？</span>换到行舟 <span aria-hidden="true">→</span></a></div><figure class="hanging-scroll" aria-label="今日一句"><span class="rod" aria-hidden="true"></span><div class="scroll-paper"><span class="eyebrow">今日一句</span><blockquote lang="en">${esc(line)}</blockquote><figcaption>${esc(first.book.author)} · ${esc(first.titleZh)}</figcaption><span class="scroll-seal" aria-hidden="true">句</span></div><span class="rod rod-bottom" aria-hidden="true"></span>${mascot("peek", 'style="--m:58px"')}</figure></header>
${continued ? `<section class="discovery-resume" data-tone="${tone(continued)}"><span class="momo-anchor">${mascot("carry", 'style="--m:60px"')}</span><div><span class="eyebrow">接着上次听</span><h2>${esc(continued.titleZh)}</h2><p>${STAGES[state.sessions[continued.id].stage]} · 已听到 ${time(state.sessions[continued.id].position)}</p></div>${routeLink(`room/${continued.id}`, "继续这段声音 ↗", "button primary")}</section>` : ""}
${recommendations(catalog, continued)}
${
  reviews.length && state.reviewPrompts !== false
    ? `<section class="review-prompts" aria-labelledby="review-heading"><div class="section-head"><span class="eyebrow">A LITTLE RECALL · 回顾</span><h2 id="review-heading">回顾自己留下的片段</h2>${action("toggle-review-prompts", "关闭复习提示", 'aria-pressed="true"', "text-button")}</div><p>先凭记忆想一想，再回听或看原文。这些片段来自你的保存记录，不表示到期或能力判断。</p><div class="review-row">${reviews
        .map(({ chapter, paragraph }) => {
          const c = catalog.find((c) => c.id === chapter);
          return `<article><h3>${esc(c.titleZh)}</h3><p>段落 ${pad(paragraph + 1)}</p>${action("review-passage", "凭记忆再试 ↗", `data-chapter="${c.id}" data-paragraph="${paragraph}"`, "text-button")}</article>`;
        })
        .join("")}</div></section>`
    : ""
}
${shelves(catalog, collections)}
</div>`;
}

function selectField(key, label, options, value) {
  return `<div class="field"><label for="${key}-filter">${label}</label><select id="${key}-filter" name="${key}">${Object.entries(
    options,
  )
    .map(
      ([id, text]) =>
        `<option value="${id}" ${value === id ? "selected" : ""}>${esc(text)}</option>`,
    )
    .join("")}</select></div>`;
}
function catalogViewLink(route, view) {
  const params = new URLSearchParams();
  for (const key of [
    "q",
    "collection",
    "length",
    "topic",
    "difficulty",
    "sort",
  ])
    if (route[key] && !["all", "default"].includes(route[key]))
      params.set(key, route[key]);
  if (route.started) params.set("started", "yes");
  params.set("view", view);
  return `catalog?${params}`;
}
function rows(tracks, state) {
  return tracks
    .map(
      (c) =>
        `<a href="#/story/${c.id}" class="chapter-card chapter-row" data-tone="${tone(c)}" data-difficulty="${c.difficulty}"><span class="chapter-index" aria-hidden="true">${pad(c.number)}</span><div class="chapter-row-title"><span>${esc(c.book.label)} / ${pad(c.number)} · ${TOPICS[c.topic]}</span><h2>${esc(c.titleZh)}</h2><p lang="en">${esc(c.title)}</p><p class="row-desc">${esc(c.description)}</p></div><div class="chapter-row-meta">${duration(c.duration)}${difficulty(c)}<span class="chapter-status">${status(c, state)}</span></div><span class="chapter-row-arrow" aria-hidden="true">↗</span></a>`,
    )
    .join("");
}
function coversOf(tracks, state) {
  return tracks
    .map(
      (c) =>
        `<a href="#/story/${c.id}" class="chapter-card" data-tone="${tone(c)}" data-difficulty="${c.difficulty}"><div class="chapter-cover">${cover(c)}</div><div class="chapter-title"><h3>${esc(c.titleZh)}</h3><p>${esc(c.description)}</p><div class="chapter-tags"><span>${TOPICS[c.topic]}</span>${difficulty(c)}</div></div><div class="chapter-bottom">${duration(c.duration)}<span>${status(c, state)}</span></div></a>`,
    )
    .join("");
}
export function browse({ catalog, collections, state, route }) {
  const matching = filterChapters(
    route.started ? startedChapters(catalog, state) : catalog,
    route,
  );
  const view = route.view === "covers" ? "covers" : "list";
  const advanced =
    route.started ||
    ["topic", "sort"].some(
      (key) => route[key] && !["all", "default"].includes(route[key]),
    );
  const { h, m } = totalTime(catalog);
  const boardLink = (id) => {
    const params = new URLSearchParams();
    if (id !== "all") params.set("collection", id);
    for (const key of ["length", "difficulty"])
      if (route[key] && route[key] !== "all") params.set(key, route[key]);
    return `catalog${params.size ? `?${params}` : ""}`;
  };
  return `<div class="catalog-page"><header class="catalog-mast"><span class="eyebrow">REALM 叁 · LIBRARY</span><h1 tabindex="-1">万卷</h1><p class="catalog-motto">楼中${catalog.length}卷，卷卷有声。</p><p class="catalog-count"><b data-count="${catalog.length}">${catalog.length}</b>篇完整英语音频<b data-count="${collections.length}">${collections.length}</b>大板块<b>${h}:${pad(m)}</b>总时长</p>${mascotCarrying('<i data-tone="dianlan"></i><i data-tone="yanzhi"></i><i data-colour="zhe"></i>', 'style="--m:80px"')}</header><nav class="category-chips" aria-label="九大板块">${[{ id: "all", label: "全部", title: "九部合览" }, ...collections].map(({ id, label, title }) => `<a class="trail-card" data-category="${id}"${id === "all" ? "" : ` data-board="${id}"`} href="#/${boardLink(id)}" aria-current="${(route.collection || "all") === id ? "page" : "false"}"><b>${esc(label)}</b><small>${esc(title)}</small><span data-category-count>${id === "all" ? catalog.length : catalog.filter((c) => c.collection === id).length}</span></a>`).join("")}</nav><div class="catalog-body"><form id="library-filter" tabindex="-1" class="library-filters"><input type="hidden" name="view" value="${view}"><div class="search-field field"><label for="library-search">找一个故事</label><input id="library-search" name="q" type="search" maxlength="120" value="${esc(route.q || "")}" placeholder="篇名、作者，或中文标题"></div><input type="hidden" name="collection" value="${esc(route.collection || "all")}">${selectField("length", "单篇时长", { all: "不限时长", ...LENGTHS }, route.length || "all")}${selectField("difficulty", "素材难度", { all: "全部难度", ...DIFFICULTIES }, route.difficulty || "all")}<button class="button primary" type="submit">查找声音</button><details class="catalog-advanced disclosure" ${advanced ? "open" : ""}><summary>题材与排序</summary><div>${selectField("topic", "题材领域", { all: "全部题材", ...TOPICS }, route.topic || "all")}${selectField("sort", "排序", { default: "分类顺序", shortest: "时长从短到长", longest: "时长从长到短" }, route.sort || "default")}<label class="started-filter"><input type="checkbox" name="started" ${route.started ? "checked" : ""}>只看已开启</label></div><p>素材难度是编辑对文本负担的判断，不是 CEFR 等级或听力测评。</p></details></form><div class="catalog-results"><div class="catalog-result-heading">${mascot("peek", 'style="--m:46px"')}<span role="status">找到 <b>${matching.length}</b> 段声音</span><nav class="catalog-view" aria-label="目录显示方式"><a href="#/${catalogViewLink(route, "list")}" aria-current="${view === "list" ? "page" : "false"}">列表</a><a href="#/${catalogViewLink(route, "covers")}" aria-current="${view === "covers" ? "page" : "false"}">封面</a></nav>${routeLink("catalog", "重置")}</div>${matching.length ? `<div class="${view === "list" ? "catalog-list" : "chapter-grid catalog-grid"}" data-catalog-view="${view}">${view === "list" ? rows(matching, state) : coversOf(matching, state)}</div>` : `<section class="empty-notebook"><h2>这里暂时没有匹配的声音。</h2><p>试试另一个标题，或放宽时长与分类条件。</p>${routeLink("catalog", "查看万卷", "button secondary")}</section>`}</div></div></div>`;
}

export function story({ chapter: c, catalog, state }) {
  const tracks = catalog.filter((x) => x.collection === c.collection);
  return `<div class="story-page" data-tone="${tone(c)}"><div class="breadcrumbs">${routeLink("library", "书斋")}<span>/</span>${routeLink(`catalog?collection=${c.collection}`, c.book.title)}<span>/ ${pad(c.number)}</span></div><section class="story-layout" data-difficulty="${c.difficulty}"><div class="story-art" aria-hidden="true"><span class="story-disc"></span><span class="story-no">${pad(c.number)}</span><span class="story-en">${esc(c.title)}</span>${wave(40, c.number)}<span class="story-book">${esc(c.book.titleEn)} · ${esc(c.book.author)}</span></div><div class="story-copy"><span class="eyebrow">${esc(c.book.label)} ${esc(c.book.title)} / ${pad(c.number)}</span><h1 tabindex="-1">${c.titleZh}</h1><p class="english-title" lang="en">${esc(c.title)}</p><p class="story-description">${c.description} 先不用查清每一个词，让人物、场景和语气带你往前走。</p><dl class="facts"><div><dt>时长</dt><dd>${duration(c.duration)}</dd></div><div><dt>题材</dt><dd>${TOPICS[c.topic]}</dd></div><div><dt>语言</dt><dd>英语朗读</dd></div></dl><div class="story-actions">${routeLink(`room/${c.id}`, state.sessions[c.id] ? "回到书斋继续 ↗" : "在书斋精学 ↗", "button primary wide")}${routeLink(`commute/${c.id}`, "在行舟整篇听 ↗", "button secondary wide")}</div><div class="story-difficulty">${difficulty(c)}<p class="fine-print">${esc(c.difficultyNote)}</p></div><p class="fine-print">${esc(c.book.author)}稿件 · ${esc(c.reader)}<br>英文朗读为开发期 AI 合成语音，不是真人朗读。</p><details class="disclosure"><summary>书斋和行舟，怎样搭配？</summary><p>坐下来时在书斋走完四步：先听、读懂、再听、背诵。路上用行舟像听歌一样把整篇听熟，听不清就随手标记，回到书斋再读懂。</p></details><details class="disclosure"><summary>录音来源与使用说明</summary><p>英文正文与中文对照为本项目原创稿件。音频用 edge-tts 调用 Microsoft Edge 在线语音（en-GB-SoniaNeural）在开发期一次性生成并随应用打包，应用运行时不联网合成；该服务的再分发与商用条款尚未核实。原文按配音字幕逐句定位，尚未人工逐段校准。</p>${routeLink("about", "查看完整素材说明 ↗")}</details></div></section><section class="tracklist"><div class="section-head"><span class="eyebrow">${pad(tracks.length)} TRACKS</span><h2>${c.book.title}，继续听。</h2></div>${tracks.map((x) => `<a href="#/story/${x.id}" ${x.id === c.id ? 'aria-current="page"' : ""}><span>${pad(x.number)}</span><strong>${x.titleZh}</strong><em lang="en">${esc(x.title)}</em><span>${time(x.duration)}</span><span aria-hidden="true">↗</span></a>`).join("")}</section></div>`;
}
