import { cover } from "./illustration.js";
import { esc, time, pad, routeLink, heading } from "../../shared/ui.js";
import { STAGES } from "../../domain/session.js";
import {
  filterChapters,
  startedChapters,
  TOPICS,
  DIFFICULTIES,
} from "../../domain/library.js";
const bookDuration = (tracks) =>
  `${Math.floor(tracks.reduce((s, c) => s + c.duration, 0) / 3600)} 小时 ${Math.round((tracks.reduce((s, c) => s + c.duration, 0) % 3600) / 60)} 分钟`;
function cards(tracks, state) {
  return tracks
    .map(
      (c) =>
        `<a href="#/story/${c.id}" class="chapter-card ${c.tone}"><div class="chapter-top"><span>${esc(c.book.label)} / ${pad(c.number)}</span><span>${time(c.duration)} / EN</span></div><div class="chapter-cover">${cover(c)}</div><div class="chapter-title"><span>${esc(c.title)}</span><h3>${c.titleZh}</h3><p>${c.description}</p><div class="chapter-tags"><span>${TOPICS[c.topic]}</span><span title="${esc(c.difficultyNote)}">${DIFFICULTIES[c.difficulty]}</span></div></div><div class="chapter-bottom"><span>${state.sessions[c.id] ? "已开启 · 随时回来" : esc(c.book.author)}</span><span class="round-arrow" aria-hidden="true">↗</span></div></a>`,
    )
    .join("");
}
function bookShelf(catalog, collections) {
  return `<section class="bookshelf"><div class="section-heading"><div><span class="eyebrow">TWO WORLDS, MANY VOICES</span><h2>选一本，开始听。</h2></div></div><div class="book-grid">${collections
    .map((b) => {
      const tracks = catalog.filter((c) => c.collection === b.id);
      return `<a class="book-shelf-card ${b.tone}" href="#/catalog?collection=${b.id}"><div class="book-cover"><span>${b.author}</span><strong>${b.id === "alice" ? "A journey<br>into<br>wonder." : "A little<br>kindness.<br>A whole world."}</strong><small>${b.titleEn}</small></div><div class="book-summary"><span class="pill">${b.label} · 全 ${tracks.length} ${b.id === "alice" ? "章" : "篇"}</span><h3>${b.title}</h3><p>${b.description}</p><div><span>${bookDuration(tracks)}</span><span>打开这本声音 ↗</span></div></div></a>`;
    })
    .join("")}</div></section>`;
}
export function library({ catalog, collections, art, state, route }) {
  const started = startedChapters(catalog, state).slice(0, 3);
  const picks = ["alice-1", "wilde-3", "wilde-2"].map((id) =>
    catalog.find((c) => c.id === id),
  );
  const chosen = picks[0];
  const ranked = filterChapters(catalog, { sort: "shortest" }).slice(0, 3);
  return `<div class="discovery-page"><header class="discovery-heading"><div><span class="eyebrow">THE LISTENING COLLECTION / 01</span><h1 tabindex="-1">让好故事，<em>占据耳朵。</em></h1></div><p>${catalog.length} 段原声 · 两部完整作品<br>挑一段，慢慢听进去。</p></header>
 <section class="discovery-top"><article class="editor-pick"><div class="pick-copy"><span class="eyebrow">EDITOR’S PICK · 编辑精选</span><h2>从一只兔子，<br>听见另一个世界。</h2><p>《爱丽丝》第一章 · ${time(chosen.duration)}<br>从故事开头进入，人物与场景逐渐展开。</p>${routeLink(`story/${chosen.id}`, "打开这段故事 ↗", "button primary")}</div><img src="${art}" alt="紫色唱片构成通往故事的兔子洞"><span class="pick-edition" aria-hidden="true">01 / WONDER</span></article>
 <aside class="listening-chart"><div><span class="eyebrow">THE SHORT LIST</span><h2>短时榜 <span>TOP 03</span></h2><p>按实际时长，由短到长</p></div>${ranked.map((c, i) => `<a href="#/story/${c.id}"><b>${pad(i + 1)}</b><span><strong>${c.titleZh}</strong><small>${TOPICS[c.topic]} · ${time(c.duration)}</small></span><span aria-hidden="true">↗</span></a>`).join("")}<small>时长排行 · 非人气或效果排名</small></aside></section>
 ${started.length ? `<section class="discovery-resume"><span class="eyebrow">接着上次听</span>${started.map((c) => routeLink(`room/${c.id}`, `${c.titleZh} <small>${STAGES[state.sessions[c.id].stage]} · ${time(state.sessions[c.id].position)}</small> ↗`)).join("")}</section>` : ""}
 <section class="discovery-trails"><div class="section-heading"><div><span class="eyebrow">FIND YOUR MOOD</span><h2>今天，想听哪一种世界？</h2></div></div><div class="trail-grid">${Object.entries(
   TOPICS,
 )
   .map(
     ([key, label], i) =>
       `<a class="trail-card ${["violet", "yellow", "coral"][i]}" href="#/library?topic=${key}"><div>${cover({ topic: key })}</div><span><small>LITERATURE / ${pad(i + 1)}</small><strong>${label}</strong><small>${catalog.filter((c) => c.topic === key).length} 段声音 ↗</small></span></a>`,
   )
   .join("")}</div></section>
 <section class="discovery-catalog">${browse({ catalog, collections, state, route })}</section>
 <section class="editor-notes"><span class="eyebrow">ANOTHER WAY IN · 编辑选听</span><div>${picks
   .slice(1)
   .map(
     (c) =>
       `<a href="#/story/${c.id}"><strong>${c.titleZh} ↗</strong><p>${c.id === "wilde-3" ? "情节相对直接，适合先熟悉听读流程。" : "意象鲜明，适合选一段反复读听。"}</p></a>`,
   )
   .join("")}</div></section>${bookShelf(catalog, collections)}</div>`;
}
export function browse({ catalog, collections, state, route }) {
  const matching = filterChapters(
    route.started ? startedChapters(catalog, state) : catalog,
    route,
  );
  return `${route.name === "library" ? `<div class="section-heading"><div><span class="eyebrow">BROWSE THE COLLECTION</span><h2>找到你的下一段声音。</h2></div><span>${catalog.length} 段 · ${bookDuration(catalog)}</span></div>` : heading("THE COMPLETE LISTENING LIBRARY", "全部音频", `${catalog.length} 段完整英语录音 · ${collections.length} 套完整作品 · ${bookDuration(catalog)}。`)}<form id="library-filter" tabindex="-1" class="library-filters"><div class="search-field"><label for="library-search">找一个故事</label><input id="library-search" name="q" type="search" maxlength="120" value="${esc(route.q || "")}" placeholder="篇名、作者，或中文标题"></div><div><label for="collection-filter">专题</label><select id="collection-filter" name="collection"><option value="all">全部专题</option>${collections.map((b) => `<option value="${b.id}" ${route.collection === b.id ? "selected" : ""}>${b.title}</option>`).join("")}</select></div><div><label for="length-filter">单段时长</label><select id="length-filter" name="length">${[
    ["all", "不限时长"],
    ["short", "15 分钟内"],
    ["medium", "15–20 分钟"],
    ["long", "20 分钟以上"],
  ]
    .map(
      ([v, t]) =>
        `<option value="${v}" ${route.length === v ? "selected" : ""}>${t}</option>`,
    )
    .join("")}</select></div>${[
    ["topic", "题材领域", TOPICS],
    ["difficulty", "阅读负担", DIFFICULTIES],
    ["sort", "排序", { shortest: "时长从短到长", longest: "时长从长到短" }],
  ]
    .map(
      ([key, label, options]) =>
        `<div><label for="${key}-filter">${label}</label><select id="${key}-filter" name="${key}"><option value="all">${key === "sort" ? "作品顺序" : "全部"}</option>${Object.entries(
          options,
        )
          .map(
            ([v, t]) =>
              `<option value="${v}" ${route[key] === v ? "selected" : ""}>${t}</option>`,
          )
          .join("")}</select></div>`,
    )
    .join(
      "",
    )}<label class="started-filter"><input type="checkbox" name="started" ${route.started ? "checked" : ""}>只看已开启</label><button class="button primary" type="submit">查找声音</button></form><details class="disclosure difficulty-note"><summary>难易怎么分？</summary><p>这里标注的是编辑对文本阅读负担的判断，不是 CEFR 等级或听力测评。相对轻量：情节直接；需要细读：比喻、反讽与长句；语言挑战：双关、荒诞对话与古典用词。所有素材均为文学朗读，不代表现代口语难度。</p></details><div class="catalog-result-heading"><span role="status">找到 ${matching.length} 段声音</span>${routeLink(route.name, "重置筛选")}</div>${matching.length ? `<div class="chapter-grid catalog-grid">${cards(matching, state)}</div>` : `<section class="empty-notebook"><h2>这里暂时没有匹配的声音。</h2><p>试试另一个标题，或放宽时长与专题条件。</p>${routeLink(route.name, "查看全部音频", "button secondary")}</section>`}`;
}
export function story({ chapter: c, catalog, art, state }) {
  const tracks = catalog.filter((x) => x.collection === c.collection);
  return `<div class="breadcrumbs">${routeLink("library", "声音馆")}<span>/</span>${routeLink(`catalog?collection=${c.collection}`, c.book.title)}<span>/ ${pad(c.number)}</span></div><section class="story-layout"><div class="story-art ${c.tone}">${c.collection === "alice" ? `<img src="${art}" alt="兔子洞与声音入口的原创插画">` : `<div class="wilde-title-page"><span>OSCAR WILDE</span><p>${esc(c.title)}</p><small>A STORY TO LISTEN TO.<br>A FEW WORDS TO KEEP.</small></div>`}<div><span>${esc(c.book.titleEn)}</span><b>${pad(c.number)}</b></div></div><div class="story-copy"><span class="eyebrow">${c.book.label} / ${pad(c.number)} OF ${pad(tracks.length)}</span><h1 tabindex="-1">${c.titleZh}</h1><p class="english-title">${esc(c.title)}</p><p class="story-description">${c.description} 先不用查清每一个词，让人物、场景和语气带你往前走。</p><dl class="facts"><div><dt>时长</dt><dd>${time(c.duration)}</dd></div><div><dt>题材</dt><dd>${TOPICS[c.topic]}</dd></div><div><dt>语言</dt><dd>英语原声</dd></div></dl>${routeLink(`room/${c.id}`, state.sessions[c.id] ? "回到这段声音 ↗" : "进入听读室 ↗", "button primary wide")}<p class="fine-print">${DIFFICULTIES[c.difficulty]}：${esc(c.difficultyNote)}</p><p class="fine-print">${c.book.author} 原著 · ${esc(c.reader)} 朗读<br>古典文学用语，不等同于现代生活口语。</p><details class="disclosure"><summary>这段声音，怎样学更有效？</summary><p>先完整听一次，抓住情节。再读原文，挑出最想听清的地方；反复回听之后，只选择一小段背诵。不必背完整章。</p></details><details class="disclosure"><summary>录音来源与使用说明</summary><p>LibriVox / Internet Archive 公版录音，权利声明以美国为基础。原文按离线自动时间轴定位，尚未完成人工逐段校准。</p><a class="text-link" href="${c.book.audioSource}" target="_blank" rel="noopener noreferrer">本书原始录音 ↗</a> · <a class="text-link" href="${c.book.textSource}" target="_blank" rel="noopener noreferrer">原文来源 ↗</a>${routeLink("about", "查看完整素材说明 ↗")}</details></div></section><section class="tracklist"><div class="section-heading"><h2>${c.book.title}，继续听。</h2><span class="eyebrow">${pad(tracks.length)} TRACKS</span></div>${tracks.map((x) => `<a href="#/story/${x.id}" ${x.id === c.id ? 'aria-current="page"' : ""}><span>${pad(x.number)}</span><strong>${x.titleZh}</strong><em>${esc(x.title)}</em><span>${time(x.duration)}</span><span>↗</span></a>`).join("")}</section>`;
}
