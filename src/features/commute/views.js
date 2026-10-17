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
import { COMMUTE_PICKS } from "../../domain/commute.js";
import { hasListenedFully } from "../../domain/session.js";

const rideState = (c, state) => {
  const s = state.sessions[c.id];
  if (!s) return ["候渡", "wait"];
  if (hasListenedFully(s, c.duration)) return ["已听完", "done"];
  return [`已听到 ${time(s.position)}`, "ride"];
};

export function commuteHub({ catalog, state }) {
  const picks = COMMUTE_PICKS.map((id) =>
    catalog.find((c) => c.id === id),
  ).filter(Boolean);
  const line = [...catalog].sort((a, b) => a.duration - b.duration);
  const last = state.active && catalog.find((c) => c.id === state.active);
  return `<div class="commute-hub">
<header class="commute-mast"><div class="mast-copy"><span class="eyebrow">REALM 贰 · VOYAGE</span><h1 tabindex="-1">行舟</h1><p class="mast-line">半江明月，一舟清音。</p><p>一段完整的原声，像听一首歌那样，把它听熟。</p><a class="realm-hop" href="#/library" data-realm-enter="study"><span>靠岸了？</span>回到书斋 <span aria-hidden="true">→</span></a></div><div class="night-river" aria-hidden="true"><span class="moon"></span><span class="river"></span><span class="skiff">${mascot("listen", 'style="--m:58px"')}</span></div></header>
${last ? `<section class="commute-resume"><div><span class="eyebrow">上一程 · 接着听</span><h2>${esc(last.titleZh)}</h2><p>已听到 ${time(state.sessions[last.id]?.position || 0)} / ${time(last.duration)}</p></div>${routeLink(`commute/${last.id}`, "续航 ↗", "button commute-cta")}</section>` : ""}
<section class="lanterns" aria-labelledby="lanterns-title"><div class="section-head"><span class="eyebrow">TONIGHT · 今夜三盏灯</span><h2 id="lanterns-title">先点亮最短的三盏。</h2><span class="carousel-hint">开发阶段使用现有完整章节</span></div><ol class="lantern-row">${picks
    .map(
      (c, i) =>
        `<li style="--i:${i}"><a class="lantern" data-tone="${tone(c)}" href="#/commute/${c.id}"><span class="lantern-body"><span class="lantern-title">${esc(c.titleZh)}</span><span class="lantern-en" lang="en">${esc(c.title)}</span></span><span class="lantern-tag">${time(c.duration)} · 登舟</span></a></li>`,
    )
    .join("")}</ol></section>
<section class="river-map" aria-labelledby="map-title"><div class="section-head"><span class="eyebrow">THE RIVER · 江上行舟图</span><h2 id="map-title">每一篇，都是一处渡口。</h2><span class="carousel-hint">按全程时长，自短而长 · 可左右拖动</span></div><div class="scroll-roll" tabindex="0" aria-label="渡口列表，可左右滚动"><div class="ferry-strip" style="--n:${line.length}"><span class="map-boat" aria-hidden="true"></span><ol class="ferries">${line
    .map((c, row) => {
      const [label, kind] = rideState(c, state);
      return `<li style="--i:${row}"><a href="#/commute/${c.id}" data-tone="${tone(c)}" data-ride="${kind}"><span class="ferry-time">${time(c.duration)}</span><strong>${esc(c.titleZh)}</strong><em lang="en">${esc(c.title)}</em><span class="ferry-state">${label}</span></a></li>`;
    })
    .join("")}</ol></div></div></section>
</div>`;
}

export function commutePlayer({ chapter: c, showText }) {
  return `<div class="commute-player${showText ? " show-text" : ""}" data-tone="${tone(c)}" data-playing="false" style="--p:0">
<header class="cp-top">${routeLink("commute", "← 行舟", "cp-back")}<div class="cp-title"><span class="eyebrow">${esc(c.book.label)} · 车次 ${pad(c.number)}</span><h1 tabindex="-1">${esc(c.titleZh)}</h1><p lang="en">${esc(c.title)}</p></div>${routeLink(`room/${c.id}`, "书斋 ↗", "cp-study")}</header>
<div class="cp-stage">
 <svg class="cp-ring" viewBox="0 0 200 200" aria-hidden="true"><circle class="cp-ring-bg" cx="100" cy="100" r="96"/><circle class="cp-ring-fg" cx="100" cy="100" r="96" pathLength="100"/></svg>
 <button id="cp-disc" class="cp-disc" data-action="commute-text" aria-expanded="${!!showText}" aria-controls="cp-text" aria-label="显示或收起当前原文"><span class="disc-face"><span class="disc-label"><b>${pad(c.number)}</b><small>${esc(c.book.author)}</small></span></span>${mascot("lie", 'style="--m:76px"')}</button>
 <div class="cp-text" id="cp-text" data-action="commute-text"><span class="eyebrow">此刻的原文</span><p id="cp-line" lang="en"><span>开始播放后，这里会跟着声音出现原文。</span></p><span class="cp-hint">点光盘收起</span></div>
</div>
<div class="cp-times"><span id="cp-elapsed">0:00</span><span class="cp-tap">点光盘看原文</span><span id="cp-remaining">-${time(c.duration)}</span></div>
<div class="cp-controls">${action("back", '<span aria-hidden="true">↺</span><small>10</small>', 'aria-label="后退十秒"', "cp-skip")}${action("play", '<span class="cp-icon" aria-hidden="true"></span>', 'id="cp-toggle" data-state="paused" aria-label="播放"', "cp-play")}${action("forward", '<span aria-hidden="true">↻</span><small>10</small>', 'aria-label="前进十秒"', "cp-skip")}</div>
${action("commute-mark", "<span>没听懂</span>", 'id="commute-mark" aria-pressed="false"', "cp-mark")}
</div>`;
}
