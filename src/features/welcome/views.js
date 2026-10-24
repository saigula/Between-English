import { esc, time, pad, tone } from "../../shared/ui.js";
import { mascot, mascotCarrying } from "../../shared/mascot.js";
import { EDITOR_RECOMMENDATIONS } from "../../domain/library.js";

// 对联逐字落墨：每个字有自己的延迟。
const brush = (text, start = 0) =>
  [...text]
    .map((ch, i) => `<span style="--c:${start + i}">${ch}</span>`)
    .join("");

export function welcome({ catalog, state }) {
  const first = catalog.find((c) => c.preview) || catalog[0];
  const picks = EDITOR_RECOMMENDATIONS.slice(0, 3)
    .map(({ chapter, reason }) => ({
      c: catalog.find((c) => c.id === chapter),
      reason,
    }))
    .filter(({ c }) => c);
  const last = state?.prefs?.realm;
  return `<div class="home">
<section class="landing-hero realms" aria-label="两扇门"${last ? ` data-last="${last}"` : ""}>
<div class="realm realm-study" data-door="study">
 <div class="door-scene study-scene" aria-hidden="true"><span class="lamp"></span><p lang="en">${esc(first.preview || "")}</p></div>
 <div class="door-leaves" aria-hidden="true"><span class="leaf leaf-l"></span><span class="leaf leaf-r"></span></div>
 <div class="door">
  <span class="door-index" aria-hidden="true">壹</span>
  <h2>书斋<small>STUDY</small></h2>
  <p class="door-line">灯下一卷，慢慢听透。</p>
  <p class="door-note">先听，读懂，再听，背诵——<br>把一个故事，留在自己身上。</p>
  <span class="momo-anchor">${mascot("point", 'style="--m:64px"')}<a class="button primary" href="#/library" data-realm-enter="study">推门进书斋 <span aria-hidden="true">→</span></a></span>
  ${last === "study" ? '<span class="door-last">上次在这里</span>' : ""}
 </div>
</div>
<div class="realm realm-commute" data-door="commute">
 <div class="door-scene river-scene" aria-hidden="true"><span class="moon"></span><span class="river"></span><i class="lantern-float"></i><i class="lantern-float"></i><i class="lantern-float"></i><span class="boat"></span></div>
 <div class="door-leaves blind" aria-hidden="true"><span class="leaf"></span><span class="cord"></span></div>
 <div class="door">
  <span class="door-index" aria-hidden="true">贰</span>
  <h2>行舟<small>VOYAGE</small></h2>
  <p class="door-line">半江明月，一舟清音。</p>
  <p class="door-note">一段完整的原声，<br>像听一首歌那样，把它听熟。</p>
  <span class="momo-anchor commute-anchor">${mascot("listen", 'style="--m:58px"')}<a class="button commute-cta" href="#/commute" data-realm-enter="commute">卷帘登舟 <span aria-hidden="true">→</span></a></span>
  ${last === "commute" ? '<span class="door-last">上次在这里</span>' : ""}
 </div>
</div>
<figure class="seam seal-scene" aria-label="句间印章"><span class="seal" role="img" aria-label="句间朱文印">句<br>间</span></figure>
</section>
<section class="home-motto" aria-labelledby="home-title">
 <p class="couplet couplet-right" aria-hidden="true">${brush("一灯一卷书斋静", 2)}</p>
 <div class="plaque"><span class="plaque-board"><h1 id="home-title" class="home-title" tabindex="-1">${brush("句间", 0)}<span class="sr-only">：一灯一卷书斋静，半江半月客舟听</span></h1></span><p class="plaque-note">在句与句之间，把英语听进心里</p></div>
 <p class="couplet couplet-left" aria-hidden="true">${brush("半江半月客舟听", 10)}</p>
</section>
<section class="home-picks" aria-labelledby="picks-title">
 <div class="picks-intro"><span class="eyebrow">THREE TO BEGIN · 案头三卷</span><h2 id="picks-title">不知从何听起，<br><em>先取这三卷。</em></h2><p>每一卷都是完整的英语朗读。指一下，抽屉便拉开。</p>${mascotCarrying(picks.map(({ c }) => `<i data-tone="${tone(c)}"></i>`).join(""), 'style="--m:84px"')}</div>
 <ol class="drawers">${picks
   .map(
     ({ c, reason }, i) =>
       `<li class="drawer" data-tone="${tone(c)}"><a class="drawer-tab" href="#/story/${c.id}"><span class="drawer-no">${pad(i + 1)}</span><span class="drawer-title"><strong>${esc(c.titleZh)}</strong><em lang="en">${esc(c.title)}</em></span><span class="drawer-time">${time(c.duration)}</span></a><div class="drawer-body"><span class="drawer-big-no" aria-hidden="true">${pad(i + 1)}</span><strong class="drawer-big">${esc(c.titleZh)}</strong><span class="eyebrow">${esc(c.book.author)} · ${esc(c.book.label)}</span><p class="drawer-reason">${esc(reason)}</p><div class="drawer-actions"><a class="text-link" href="#/room/${c.id}">在书斋精学 ↗</a><a class="text-link" href="#/commute/${c.id}">在行舟听 ↗</a></div></div></li>`,
   )
   .join("")}</ol>
</section>
</div>`;
}
