import {
  esc,
  pad,
  routeLink,
  action,
  heading,
  navigation,
} from "../../shared/ui.js";
export function notebook({ catalog, state, route, english }) {
  const notes = catalog.filter((c) => state.sessions[c.id]?.note.trim());
  const attempts = catalog.flatMap((c) =>
    Object.entries(state.sessions[c.id]?.drafts || {})
      .filter(([, d]) => d.first !== null)
      .map(([p, d]) => ({ c, p, d })),
  );
  const view = route.view || "clips";
  const tabs = [
    ["clips", "段落摘录", state.clips.length],
    ["notes", "听读手记", notes.length],
    ["attempts", "背诵尝试", attempts.length],
  ];
  let content = "";
  if (view === "clips")
    content = state.clips.length
      ? `<div class="clippings">${state.clips
          .map((x, i) => {
            const c = catalog.find((c) => c.id === x.chapter);
            return `<article class="clipping ${c.tone}"><div><span class="eyebrow">EXCERPT ${pad(i + 1)}</span>${action("remove-clip", "移除", `data-chapter="${c.id}" data-paragraph="${x.paragraph}"`, "text-button")}</div><blockquote lang="en">${english(c.paragraphs[x.paragraph])}</blockquote><footer><span>${c.titleZh} · 段落 ${pad(x.paragraph + 1)}</span>${routeLink(`room/${c.id}?passage=${x.paragraph}`, "再背一次 ↗")}</footer></article>`;
          })
          .join("")}</div>`
      : `<section class="empty-notebook"><span class="empty-mark" aria-hidden="true">“</span><h2>第一句，等你来留下。</h2><p>在听读室的原文旁点击「摘录」，<br>喜欢的段落就会来到这里。</p>${routeLink("catalog", "去找一段声音 ↗", "button primary")}</section>`;
  if (view === "notes")
    content = notes.length
      ? `<section class="saved-notes">${notes.map((c) => `<article><span class="eyebrow">${esc(c.book.title)}</span><h3>${c.titleZh}</h3><p class="preserve-space">${english(state.sessions[c.id].note)}</p>${routeLink(`room/${c.id}`, "回到篇目继续编辑 ↗")}</article>`).join("")}</section>`
      : `<section class="empty-notebook"><h2>留一点空白，给自己的发现。</h2><p>写在听读室「听读手记」里的内容，会按篇目整理在这里。</p>${routeLink("catalog", "打开一段声音 ↗", "button primary")}</section>`;
  if (view === "attempts")
    content = attempts.length
      ? `<section class="attempt-list">${attempts.map(({ c, p, d }) => `<article class="attempt-card"><span class="eyebrow">YOUR WORDS, YOUR PACE</span><h2>${c.titleZh} · 段落 ${Number(p) + 1}</h2><div class="attempt-columns"><section><h3>第一次保存</h3><p class="preserve-space" lang="en">${english(d.first)}</p></section><section><h3>当前草稿</h3><p class="preserve-space" lang="en">${english(d.current)}</p></section></div><details class="disclosure"><summary>对照原文</summary><p lang="en">${english(c.paragraphs[Number(p)])}</p></details>${routeLink(`room/${c.id}?passage=${p}`, "回到这一段继续练 ↗")}<p class="fine-print">两份文字供你自行比较，不代表系统评定的学习进步。</p></article>`).join("")}</section>`
      : `<section class="empty-notebook"><h2>有一天，这段话会脱口而出。</h2><p>在「背下来」里写下并保存一次尝试，<br>首次记录与后续草稿都会在这里保留。</p>${routeLink("catalog", "先听一段喜欢的 ↗", "button primary")}</section>`;
  return `${heading("PERSONAL FIELD NOTES", "我的摘录")}<div class="notebook-toolbar">${navigation(
    tabs.map(([key, label, count]) => [
      `notebook?view=${key}`,
      `${label}<span>${pad(count)}</span>`,
      view === key,
    ]),
    "我的记录分类",
    "notebook-tabs",
  )}${action("export-notes", "导出手记 ↓", "", "text-button")}</div>${content}`;
}
