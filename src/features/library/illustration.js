import { esc, pad } from "../../shared/ui.js";
// 线装书封面：书系色封面、竖排题签与装订线，全部来自篇目本身的元数据。
export function cover(c) {
  return `<div class="paper-cover" aria-hidden="true"><span class="cover-label"><b>${esc(c.titleZh)}</b><small>卷${pad(c.number)}</small></span><span class="cover-author">${esc(c.book.author)}</span><span class="cover-title" lang="en">${esc(c.title)}</span></div>`;
}
