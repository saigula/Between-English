import {
  esc,
  pad,
  time,
  action,
  routeLink,
  tone,
  wave,
} from "../../shared/ui.js";
import { mascot } from "../../shared/mascot.js";
import { FERRY_PAGE, ferryPage } from "../../domain/commute.js";
import { hasListenedFully } from "../../domain/session.js";
import {
  activeParagraph,
  activeSentence,
  markAt,
} from "../../domain/learning.js";

const rideState = (c, state) => {
  const s = state.sessions[c.id];
  if (!s) return ["候渡", "wait"];
  if (hasListenedFully(s, c.duration)) return ["已听完", "done"];
  return [`已听到 ${time(s.position)}`, "ride"];
};

// 签文：摇出的一篇只是一张船票，不记录、不推荐。
export function lotSlip(c, board, total = 0) {
  if (!c)
    return `<span class="slip-head">签文 · 未摇</span><p class="slip-blank">筒中 ${total} 支竹签，分属九个渡口。摇一支，今夜就听它。</p>`;
  return `<span class="slip-head">第 ${pad(c.number)} 签 · ${esc(board.label)} ${esc(board.title)}</span><strong class="slip-title">${esc(c.titleZh)}</strong><em class="slip-en" lang="en">${esc(c.title)}</em><span class="slip-time">全程 ${time(c.duration)}</span><a class="button commute-cta" href="#/commute/${c.id}" data-lot-chapter="${c.id}">登舟 <span aria-hidden="true">↗</span></a><span class="slip-seal" aria-hidden="true">渡</span>`;
}

// 乌篷小船：船头一盏灯，听过的点亮，未听的熄着。
const BOAT = `<svg class="boat-art" viewBox="0 0 120 54" aria-hidden="true"><path class="b-canopy" d="M38 30q0-20 24-20t24 20z"/><path class="b-rib" d="M42 22h40M39 27h46"/><path class="b-hull" d="M10 28h100l-12 16q-38 10-76 0z"/><path class="b-pole" d="M104 28 116 4"/><circle class="b-lamp" cx="24" cy="24" r="4"/></svg>`;

// 一个渡口：每页 FERRY_PAGE 条船，板块里有几十上百篇也只按页停靠。
export function ferryPanel({ catalog, collections, state, board, page = 0 }) {
  const b = collections.find((x) => x.id === board) || collections[0];
  const list = catalog.filter((c) => c.collection === b.id);
  const view = ferryPage(list, page);
  const turn = (to, label, on) =>
    action(
      "ferry-page",
      label,
      `data-page="${to}" data-board="${b.id}" ${on ? "" : "disabled"}`,
      "ferry-turn",
    );
  return `<header class="pier"><b>${esc(b.label)}</b><strong>${esc(b.title)}</strong><small>${list.length} 舟</small></header>${
    view.items.length
      ? `<ol class="fleet" start="${view.page * FERRY_PAGE + 1}">${view.items
          .map((c, i) => {
            const [label, kind] = rideState(c, state);
            return `<li style="--i:${i}"><a class="ferry-boat" href="#/commute/${c.id}" data-ride="${kind}"><span class="boat-name"><strong>${esc(c.titleZh)}</strong><em lang="en">${esc(c.title)}</em></span>${BOAT}<span class="boat-time">${pad(c.number)} · ${time(c.duration)} · <span class="ferry-state">${label}</span></span></a></li>`;
          })
          .join("")}</ol>`
      : '<p class="ferry-empty">此渡暂无船只，新稿编好后会停靠在这里。</p>'
  }${view.pages > 1 ? `<nav class="ferry-pages" aria-label="${esc(b.title)}翻页">${turn(view.page - 1, "←", view.page > 0)}<span>${view.page + 1} / ${view.pages}</span>${turn(view.page + 1, "→", view.page < view.pages - 1)}</nav>` : ""}`;
}

export function commuteHub({ catalog, collections, state, board, pages = {} }) {
  const last = state.active && catalog.find((c) => c.id === state.active);
  const current =
    (collections.some((b) => b.id === board) && board) ||
    last?.collection ||
    collections[0].id;
  return `<div class="commute-hub">
<header class="commute-mast"><div class="mast-copy"><span class="eyebrow">REALM 贰 · VOYAGE</span><h1 tabindex="-1">行舟</h1><p class="mast-line">半江明月，一舟清音。</p><p>一段完整的原声，像听一首歌那样，把它听熟。</p><a class="realm-hop" href="#/library" data-realm-enter="study"><span>靠岸了？</span>回到书斋 <span aria-hidden="true">→</span></a></div><div class="night-river" aria-hidden="true"><span class="moon"></span><span class="river"></span><span class="skiff">${mascot("listen", 'style="--m:58px"')}</span></div></header>
${last ? `<section class="commute-resume"><div><span class="eyebrow">上一程 · 接着听</span><h2>${esc(last.titleZh)}</h2><p>已听到 ${time(state.sessions[last.id]?.position || 0)} / ${time(last.duration)}</p></div>${routeLink(`commute/${last.id}`, "续航 ↗", "button commute-cta")}</section>` : ""}
<section class="lot" aria-labelledby="lot-title"><div class="section-head"><span class="eyebrow">DRAW A LOT · 竹签问渡</span><h2 id="lot-title">今夜去哪一渡？摇一支签。</h2><span class="carousel-hint">随手抽一篇，不记录、不评判</span></div><div class="lot-stage"><button type="button" class="lot-tube" data-action="draw-lot" aria-controls="lot-slip"><span class="lot-sticks" aria-hidden="true">${collections.map((b, i) => `<i data-board="${b.id}" style="--i:${i}"></i>`).join("")}</span><span class="lot-cup" aria-hidden="true"><b>问渡</b></span><span class="lot-cta">摇签筒</span></button><div class="lot-slip" id="lot-slip" aria-live="polite">${lotSlip(null, null, catalog.length)}</div></div></section>
<section class="ferry-board" aria-labelledby="map-title"><div class="section-head"><span class="eyebrow">NINE FERRIES · 江上九渡</span><h2 id="map-title">一江九渡，一篇一舟。</h2><span class="carousel-hint">共 ${catalog.length} 篇 · 沿江左右划动 · 点船登舟</span></div><div class="ferry-tabs" role="group" aria-label="跳到渡口">${collections.map((b) => `<button type="button" data-action="ferry-board" data-board="${b.id}" aria-pressed="${b.id === current}" aria-controls="ferry-${b.id}"><b>${esc(b.label)}</b>${esc(b.title)}</button>`).join("")}</div><div class="ferry-river" tabindex="0" aria-label="九个渡口，可左右滚动"><ol class="landings"><li class="drift" aria-hidden="true">${BOAT}</li>${collections.map((b) => `<li class="landing" id="ferry-${b.id}" data-board="${b.id}">${ferryPanel({ catalog, collections, state, board: b.id, page: pages[b.id] || 0 })}</li>`).join("")}</ol></div></section>
</div>`;
}

// 歌词式原文：每句一行，按字幕时间排；没有句级时间时退回段落。
const lyricLines = (c) =>
  c.timing?.sentences?.length
    ? c.timing.sentences.map((s) => ({ ...s }))
    : (c.paragraphs || []).map((text, paragraph) => ({
        text,
        paragraph,
        start: c.timing?.paragraphs?.[paragraph]?.start ?? null,
      }));

export function commutePlayer({ chapter: c, showText, english }) {
  return `<div class="commute-player${showText ? " show-text" : ""}" data-tone="${tone(c)}" data-playing="false" style="--p:0">
<header class="cp-top">${routeLink("commute", "← 行舟", "cp-back")}<div class="cp-title"><span class="eyebrow">${esc(c.book.label)} · 车次 ${pad(c.number)}</span><h1 tabindex="-1">${esc(c.titleZh)}</h1><p lang="en">${esc(c.title)}</p></div>${routeLink(`room/${c.id}`, "书斋 ↗", "cp-study")}</header>
<div class="cp-stage">
 <svg class="cp-ring" viewBox="0 0 200 200" aria-hidden="true"><circle class="cp-ring-bg" cx="100" cy="100" r="96"/><circle class="cp-ring-fg" cx="100" cy="100" r="96" pathLength="100"/></svg>
 <button id="cp-disc" class="cp-disc" data-action="commute-text" aria-expanded="${!!showText}" aria-controls="cp-text" aria-label="显示或收起当前原文"><span class="disc-face"><span class="disc-label"><b>${pad(c.number)}</b><small>${esc(c.book.author)}</small></span></span>${mascot("lie", 'style="--m:76px"')}</button>
 <div class="cp-text" id="cp-text" data-action="commute-text"><span class="eyebrow">此刻的原文</span><p id="cp-line" lang="en"><span>开始播放后，这里会跟着声音出现原文。</span></p><span class="cp-hint">点光盘收起</span></div>
</div>
<div class="cp-lyrics" id="cp-lyrics" data-action="commute-text" tabindex="0" aria-label="原文，随声音滚动；点一行跳到那里，点空白处回到唱片">
 <ol>${lyricLines(c)
   .map(
     (line, i) =>
       `<li data-line="${i}"${Number.isFinite(line.start) ? ` data-action="cp-seek-line" data-start="${line.start}"` : ""}><p lang="en">${english ? english(line.text, { chapter: c, paragraph: line.paragraph }) : esc(line.text)}</p></li>`,
   )
   .join("")}</ol>
</div>
<div class="cp-progress"><label class="sr-only" for="cp-seek">播放进度</label><input id="cp-seek" type="range" min="0" max="${c.duration}" step="0.1" value="0"></div>
<div class="cp-times"><span id="cp-elapsed">0:00</span><span class="cp-tap">点光盘看原文</span><span id="cp-remaining">-${time(c.duration)}</span></div>
<div class="cp-controls">${action("back", '<span aria-hidden="true">↺</span><small>10</small>', 'aria-label="后退十秒"', "cp-skip")}${action("play", '<span class="cp-icon" aria-hidden="true"></span>', 'id="cp-toggle" data-state="paused" aria-label="播放"', "cp-play")}${action("forward", '<span aria-hidden="true">↻</span><small>10</small>', 'aria-label="前进十秒"', "cp-skip")}</div>
<div class="cp-foot">${action("commute-text", "原文", `id="cp-view" aria-pressed="${!!showText}" aria-controls="cp-lyrics"`, "cp-view")}${action("loop", '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 3l3 3-3 3"/><path d="M4 12v-1a5 5 0 0 1 5-5h11"/><path d="M7 21l-3-3 3-3"/><path d="M20 12v1a5 5 0 0 1-5 5H4"/></svg>', 'aria-pressed="true" aria-label="整篇循环"', "cp-loop")}${action("commute-mark", "<span>没听懂</span>", 'id="commute-mark" aria-pressed="false"', "cp-mark")}</div>
</div>`;
}

// 行舟播放器：整篇播放，只在原处更新圆环、时间、当前句与标记，不重绘页面。
// follow 为 false 时（用户刚手动滑过原文）只点亮当前句，不抢滚动位置。
export function updateCommutePlayback(
  root,
  chapter,
  session,
  status,
  english,
  follow = true,
) {
  const duration = status.duration || chapter.duration || 1;
  root.style.setProperty(
    "--p",
    Math.max(0, Math.min(1, status.position / duration)).toFixed(4),
  );
  root.dataset.playing = String(!status.paused);
  const set = (id, text) => {
    const el = root.querySelector(`#${id}`);
    if (el && el.textContent !== text) el.textContent = text;
  };
  set("cp-elapsed", time(status.position));
  set("cp-remaining", `-${time(Math.max(0, duration - status.position))}`);
  const toggle = root.querySelector("#cp-toggle");
  if (toggle) {
    toggle.setAttribute("aria-label", status.paused ? "播放" : "暂停");
    toggle.dataset.state = status.paused ? "paused" : "playing";
  }
  const sentence =
    chapter.timing?.sentences?.[activeSentence(chapter, status.position)];
  const p = sentence
    ? sentence.paragraph
    : activeParagraph(chapter, status.position);
  const line = sentence ? sentence.text : chapter.paragraphs?.[p];
  const text = root.querySelector("#cp-line");
  const key = sentence ? `${p}:${sentence.start}` : String(p);
  if (text && text.dataset.line !== key) {
    text.dataset.line = key;
    text.dataset.paragraph = String(p);
    text.innerHTML =
      p >= 0 && line
        ? english(line, chapter, p)
        : "<span>开场或停顿，原文稍后出现。</span>";
  }
  // 歌词式原文：当前句点亮并滚到中间；用户刚手动滑过就先不抢位置。
  const lyrics = root.querySelector("#cp-lyrics");
  const index = chapter.timing?.sentences?.length
    ? activeSentence(chapter, status.position)
    : p;
  if (lyrics && index >= 0) {
    const lit = lyrics.querySelector("li.is-current");
    const line = lyrics.querySelector(`li[data-line="${index}"]`);
    if (lit !== line) {
      lit?.classList.remove("is-current");
      line?.classList.add("is-current");
      if (line && follow)
        lyrics.scrollTo({
          top: line.offsetTop - lyrics.clientHeight / 2 + line.offsetHeight / 2,
          behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
            ? "auto"
            : "smooth",
        });
    }
  }
  const seek = root.querySelector("#cp-seek");
  if (seek && document.activeElement !== seek) {
    seek.max = String(duration);
    seek.value = String(status.position);
  }
  root
    .querySelector(".cp-loop")
    ?.setAttribute("aria-pressed", String(status.loop));
  const mark = root.querySelector("#commute-mark");
  if (mark) {
    const on = markAt(session, status.position, chapter.duration) >= 0;
    mark.setAttribute("aria-pressed", String(on));
    mark.querySelector("span").textContent = on
      ? "已标记 · 再点取消"
      : "没听懂";
  }
}
