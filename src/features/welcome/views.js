import {
  esc,
  time,
  routeLink,
  icon,
  heading,
  action,
  textArea,
  panel,
  navigation,
  modal,
} from "../../shared/ui.js";
export function welcome({ art, catalog, english }) {
  const first = catalog.find((c) => c.id === "alice-1");
  const excerpt = first.preview;
  const steps = [
    ["先听", "先让耳朵，走进故事。", "不急着查词。跟随声音，遇见人物和场景。"],
    ["读懂", "让模糊的声音，有了意思。", "打开原文，停在你想弄懂的那一句。"],
    ["再听", "合上文字，再遇见一次。", "带着刚读懂的意思，重新听这段声音。"],
    ["记住", "最后，把一小段留给自己。", "遮住原文，试着回忆，再回去对照。"],
  ];
  return `<div class="paper-landing">
 <section class="landing-hero portal-hero"><div class="portal-copy"><span class="eyebrow">BETWEEN / A STORY WORTH STAYING WITH</span><h1 tabindex="-1">走进声音里。<br><em>把英语，<br>留在心里。</em></h1><p>一个故事，听进去。再靠近一点。</p><div class="portal-actions">${routeLink("library", `进入声音馆 ${icon("arrow")}`, "button primary")}<button class="text-button" data-landing-scroll="journey">向下探索 ↓</button></div><span class="portal-edition">01 — THE ART OF LISTENING</span></div>
 <figure class="portal-scene" aria-label="纸艺故事入口"><div class="portal-halo" aria-hidden="true"></div><div class="portal-frame"><img src="${art}" alt="纸质唱片卷成一座立体入口，兔子望向月亮与旋转楼梯"><span class="scene-label">A LITTLE CURIOSITY<br>GOES A LONG WAY.</span></div><span class="paper-orbit orbit-one" aria-hidden="true"></span><span class="paper-orbit orbit-two" aria-hidden="true"></span><figcaption>每一次回听，<br>都比上一次更靠近。</figcaption></figure>
 <div class="portal-scroll"><span>SCROLL TO STEP INSIDE</span><span class="scroll-stroke" aria-hidden="true"></span><span>听 · 读 · 再听 · 记住</span></div></section>
 <section class="paper-journey" id="journey" aria-label="探索四步听读"><div class="journey-stage"><div class="journey-topline"><span>ONE STORY / FOUR ENCOUNTERS</span><span id="journey-count">01 / 04</span></div><div class="journey-tabs" aria-label="探索步骤">${steps.map(([label], i) => `<button data-journey-go="${i}" aria-pressed="${i === 0}"><span>0${i + 1}</span>${label}</button>`).join("")}</div><div class="journey-object" data-scene="0">
 <div class="paper-sheet sheet-back" aria-hidden="true"></div><div class="paper-sheet sheet-middle" aria-hidden="true"></div><div class="paper-sheet sheet-front"><span class="eyebrow">ALICE’S ADVENTURES IN WONDERLAND</span><div class="journey-record" aria-hidden="true"><span>between</span></div><div class="journey-excerpt"><p lang="en">${english(excerpt)}</p></div><div class="journey-memory"><span class="memory-quote">“</span><p>刚才那段故事，<br>你还记得什么？</p><button class="text-button" data-landing-reveal aria-expanded="false">看看原文 ↗</button><p class="memory-original" lang="en" hidden>${english(excerpt)}</p></div><div class="journey-caption"><span>${first.titleZh}</span><span>${time(first.duration)}</span></div></div></div><div class="journey-progress" aria-hidden="true"><span></span></div><p class="journey-disclaimer">交互预览 · 不播放音频，不记录学习进度</p></div>
 <div class="journey-chapters">${steps.map(([label, title, description], i) => `<article class="journey-step" id="journey-step-${i}" data-journey-step="${i}" tabindex="-1"><span class="step-index">0${i + 1} / ${label}</span><h2>${title}</h2><p>${description}</p>${i === 3 ? routeLink(`room/${first.id}`, "用一段真实故事，开始练习 ↗", "text-link") : ""}</article>`).join("")}</div></section>
 <section class="landing-shelf" id="landing-stories"><div><span class="eyebrow">YOUR NEXT CHAPTER</span><h2>故事已经在这里。<br><em>挑一个，走进去。</em></h2></div><div class="landing-books">${[
   "alice-1",
   "wilde-3",
 ]
   .map((id, i) => {
     const c = catalog.find((c) => c.id === id);
     return `<a class="landing-book ${i ? "coral" : "violet"}" href="#/story/${id}"><div class="book-spine" aria-hidden="true"></div><div><span class="eyebrow">${c.book.author}</span><h3>${c.titleZh}</h3><p lang="en">${esc(c.title)}</p><span>${time(c.duration)} · 英语原声</span><b aria-hidden="true">↗</b></div></a>`;
   })
   .join(
     "",
   )}</div>${routeLink("library", "探索全部 17 段声音 ↗", "text-link")}</section></div>`;
}
export function uiKit() {
  return `${heading("UI / 0.1", "温暖、清晰、安静。", "候选组件规范 · 与实际页面共用样式。")}<div class="ui-samples">
  ${panel('<h2>颜色与文字</h2><div class="swatches"><span>纸色</span><span>紫色</span><span>珊瑚</span><span>淡黄</span></div><p>系统字体，让操作清楚。</p><p class="sample-prose" lang="en">A little closer, every listen.</p>')}
  ${panel(`<h2>按钮与图标</h2><div class="sample-actions">${routeLink("library", `进入学习 ${icon("arrow")}`, "button primary")}${routeLink("catalog", `${icon("book")} 全部音频`, "button secondary")}${action("unused", "暂不可用", "disabled", "button secondary")}</div>`)}
  ${panel(
    `<h2>输入与导航</h2><label for="sample-note">手记样本（不保存）</label>${textArea("sample-note", "", "写下一句喜欢的话")} ${navigation(
      [
        ["library", "声音馆", true],
        ["notebook", "我的摘录", false],
      ],
      "导航样本",
      "notebook-tabs",
    )}`,
  )}
  ${panel(`<h2>弹窗与反馈</h2><p>原生焦点约束，支持 Escape 关闭。</p>${action("open-ui-dialog", "预览弹窗", "", "button secondary")}`)}
  </div>${modal("ui-dialog", "暂停一下，再回来。", `<p>这是组件预览，不改变学习记录。</p><form method="dialog"><button class="button primary">知道了 ${icon("close")}</button></form>`)}`;
}
