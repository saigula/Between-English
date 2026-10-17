import {
  esc,
  pad,
  time,
  routeLink,
  action,
  navigation,
  tone,
} from "../../shared/ui.js";
import { STAGES } from "../../domain/session.js";
import { startedChapters } from "../../domain/library.js";
import { mascot } from "../../shared/mascot.js";

function inProgress(catalog, state) {
  const started = startedChapters(catalog, state);
  return `<section class="nb-progress" aria-labelledby="progress-title"><div class="section-head"><span class="eyebrow">IN PROGRESS · 进行中</span><h2 id="progress-title">正在听的故事</h2></div>${
    started.length
      ? `<ol class="progress-list">${started
          .map((c) => {
            const s = state.sessions[c.id];
            return `<li data-tone="${tone(c)}"><div class="progress-title"><span class="eyebrow">${esc(c.book.label)} / ${pad(c.number)}</span><strong>${esc(c.titleZh)}</strong><span>已听到 ${time(s.position)} · ${(s.marks || []).length} 处未听懂标记</span></div><ol class="stage-track" aria-label="当前阶段：${STAGES[s.stage]}">${STAGES.map((label, i) => `<li data-state="${i < s.stage ? "past" : i === s.stage ? "current" : "next"}">${label}</li>`).join("")}</ol><div class="progress-links">${routeLink(`room/${c.id}`, "书斋继续 ↗")}${routeLink(`commute/${c.id}`, "行舟听 ↗")}</div></li>`;
          })
          .join("")}</ol>`
      : `<p class="nb-empty-line">还没有开启的故事。去书斋或行舟选一段，开始后会出现在这里。</p>`
  }</section>`;
}

function sourceActions(chapter, paragraph) {
  return `<div class="record-actions">${routeLink(`room/${chapter.id}?paragraph=${paragraph}&stage=1`, "回到原句 ↗")}${action("review-range", "回听原段", `data-chapter="${chapter.id}" data-paragraph="${paragraph}"`, "text-button")}</div>`;
}
function dictionaryDetails(word, dictionary) {
  const entry = Object.hasOwn(dictionary, word) ? dictionary[word] : null;
  return `<details class="disclosure"><summary>完整词典 · 需自行选择义项</summary><p class="preserve-space">${esc(entry?.senses?.join("\n") || "离线词典暂无此词释义。")}</p></details>`;
}
export function notebook({ catalog, state, route, english, dictionary = {} }) {
  const notes = catalog.filter((c) => state.sessions[c.id]?.note.trim());
  const attempts = catalog.flatMap((c) =>
    Object.entries(state.sessions[c.id]?.drafts || {})
      .filter(([, d]) => d.first !== null)
      .map(([p, d]) => ({ c, p, d })),
  );
  const words = state.wordContexts || [];
  const legacy = state.words || [];
  const view = route.view || "clips";
  const tabs = [
    ["words", "生词", words.length + legacy.length],
    ["clips", "摘录", state.clips.length],
    ["notes", "手记", notes.length],
    ["attempts", "尝试", attempts.length],
  ];
  let content = "";
  if (view === "words")
    content =
      words.length || legacy.length
        ? `<section class="learning-words">${words
            .map((x) => {
              const c = catalog.find((c) => c.id === x.chapter);
              return `<article class="word-record"><span class="eyebrow">${esc(c.titleZh)} / 段落 ${pad(x.paragraph + 1)}</span><h2 lang="en">${esc(x.word)}</h2><p>${x.meaning ? `${x.partOfSpeech ? `<span>${esc(x.partOfSpeech)} · </span>` : ""}${esc(x.meaning)}` : "保存时未选义项，可回原句核对。"}</p><blockquote lang="en">${english(x.sourceQuote, { chapter: c, paragraph: x.paragraph })}</blockquote>${sourceActions(c, x.paragraph)}${dictionaryDetails(x.word, dictionary)}</article>`;
            })
            .join(
              "",
            )}${legacy.map((word) => `<article class="word-record legacy-word"><h2 lang="en">${esc(word)}</h2><p>历史生词：当时未记录来源句与所选义项，无法恢复原句位置。</p>${dictionaryDetails(word, dictionary)}</article>`).join("")}</section>`
        : `<section class="empty-notebook"><h2>把想听清的表达，留在原句里。</h2><p>在书斋查词后明确收藏，来源句与选定的义项会保存在这里。</p>${routeLink("catalog", "去找一段声音 ↗", "button primary")}</section>`;
  if (view === "clips")
    content = state.clips.length
      ? `<div class="clippings">${state.clips
          .map((x, i) => {
            const c = catalog.find((c) => c.id === x.chapter);
            return `<article class="clipping" data-tone="${tone(c)}"><div><span class="eyebrow">EXCERPT ${pad(i + 1)}</span>${action("remove-clip", "移除", `data-chapter="${c.id}" data-paragraph="${x.paragraph}"`, "text-button")}</div><blockquote lang="en">${english(c.paragraphs[x.paragraph], { chapter: c, paragraph: x.paragraph })}</blockquote><footer><span>${esc(c.titleZh)} · 段落 ${pad(x.paragraph + 1)}</span></footer>${sourceActions(c, x.paragraph)}${action("review-passage", "凭记忆再试 ↗", `data-chapter="${c.id}" data-paragraph="${x.paragraph}"`, "text-button")}</article>`;
          })
          .join("")}</div>`
      : `<section class="empty-notebook">${mascot("peek", 'style="--m:64px"')}<h2>第一句，等你来留下。</h2><p>在书斋的原文旁点击「摘录」，<br>喜欢的段落就会来到这里。</p>${routeLink("catalog", "去找一段声音 ↗", "button primary")}</section>`;
  if (view === "notes")
    content = notes.length
      ? `<section class="saved-notes">${notes.map((c) => `<article><span class="eyebrow">${esc(c.book.title)}</span><h3>${esc(c.titleZh)}</h3><p class="preserve-space">${english(state.sessions[c.id].note)}</p>${routeLink(`room/${c.id}?stage=1`, "回到篇目继续编辑 ↗")}${action("review-range", "回听这篇", `data-chapter="${c.id}" data-position="${state.sessions[c.id].position}"`, "text-button")}<p class="fine-print">篇目手记未绑定具体句子；回听从此篇保存的位置开始。</p></article>`).join("")}</section>`
      : `<section class="empty-notebook"><h2>留一点空白，给自己的发现。</h2><p>写在书斋「听读手记」里的内容，会按篇目整理在这里。</p>${routeLink("catalog", "打开一段声音 ↗", "button primary")}</section>`;
  if (view === "attempts")
    content = attempts.length
      ? `<section class="attempt-list">${attempts.map(({ c, p, d }) => `<article class="attempt-card"><span class="eyebrow">YOUR WORDS, YOUR PACE</span><h2>${esc(c.titleZh)} · 段落 ${Number(p) + 1}</h2><div class="attempt-columns"><section><h3>第一次保存</h3><p class="preserve-space" lang="en">${english(d.first)}</p></section><section><h3>当前草稿</h3><p class="preserve-space" lang="en">${english(d.current)}</p></section></div><details class="disclosure"><summary>对照原文</summary><p lang="en">${english(c.paragraphs[Number(p)], { chapter: c, paragraph: Number(p) })}</p></details>${sourceActions(c, Number(p))}${action("review-passage", "凭记忆再试 ↗", `data-chapter="${c.id}" data-paragraph="${p}"`, "text-button")}<p class="fine-print">这些是以前保存的文字尝试，首次记录与当时草稿保持原样。当前背诵练习改为本机录音，可到背诵页查看；记录不代表系统评定的学习进步。</p></article>`).join("")}</section>`
      : `<section class="empty-notebook"><h2>留下一次，自己的表达。</h2><p>此处保留以前保存的文字尝试。<br>现在可以在「背诵」页录音、回放和下载。</p>${routeLink("catalog", "先听一段喜欢的 ↗", "button primary")}</section>`;
  const hints = {
    words: "查词后收进来的词，连同原句",
    clips: "原文旁亲手摘下的段落",
    notes: "每篇听读时写下的手记",
    attempts: "以前保存的背诵文字",
  };
  return `<div class="my-learning-page"><header class="nb-mast"><h1 tabindex="-1"><span class="nb-title">札记</span></h1><span class="nb-seal" aria-hidden="true">札</span><div class="nb-intro"><span class="eyebrow">REALM 肆 · NOTES</span><p class="nb-motto">一笔一画，<br>只记你真正留下的。</p><p>只保存你实际留下的记录：生词、摘录、手记与尝试。没有分数，没有连续天数。原段回听使用自动时间轴，未审片段仍需自行核对首尾。</p></div><div class="desk" aria-hidden="true"><span class="inkstone">${mascot("wave", 'style="--m:64px"')}</span><span class="brush-rest"><i></i></span><span class="seal-box">札</span></div></header>${inProgress(catalog, state)}<section class="album" aria-label="记录册"><aside class="album-index"><span class="album-label">目录</span>${navigation(
    tabs.map(([key, label, count]) => [
      `notebook?view=${key}`,
      `<b>${label}</b><span class="tab-count">${pad(count)}</span><small>${hints[key]}</small>`,
      view === key,
    ]),
    "我的记录分类",
    "notebook-tabs",
  )}<div class="album-tools">${action("export-notes", "导出手记 ↓", "", "text-button")}<details class="disclosure review-preferences"><summary>书斋复习提示</summary><p>只展示自己保存过的少量片段，供自主回忆，不会推断能力或设置分数。</p>${action("toggle-review-prompts", state.reviewPrompts === false ? "启用复习提示" : "关闭复习提示", `aria-pressed="${state.reviewPrompts !== false}"`, "text-button")}</details></div></aside><div class="album-page nb-content">${content}</div></section></div>`;
}
