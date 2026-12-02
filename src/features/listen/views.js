import {
  action,
  esc,
  icon,
  pad,
  playControl,
  routeLink,
  time,
  updatePlayControl,
} from "../../shared/ui.js";
import { activeSentence, markAt } from "../../domain/learning.js";
import { subtitleWords } from "./subtitles.js";

function sentenceList(chapter) {
  if (chapter.timing?.sentences?.length) {
    return chapter.timing.sentences.map((s, idx) => ({
      index: idx,
      paragraph: s.paragraph,
      start: s.start,
      end: s.end,
      text: s.text,
    }));
  }
  return (chapter.paragraphs || []).map((text, p) => {
    const r = chapter.timing?.paragraphs?.[p];
    return {
      index: p,
      paragraph: p,
      start: r?.start ?? 0,
      end: r?.end ?? 0,
      text,
    };
  });
}

export function listenView({
  chapter: c,
  catalog,
  session: s,
  subMode = "en",
  singleLoop = false,
  sleepMinutes = 0,
  playback = null,
}) {
  const boardChapters = catalog.filter((x) => x.collection === c.collection);
  const boardTitle = esc(c.book?.title || c.collection);
  const sentences = sentenceList(c);
  const marks = s.marks || [];
  const position =
    playback?.chapter?.id === c.id ? playback.position : s.position || 0;
  const duration =
    playback?.chapter?.id === c.id ? playback.duration : c.duration || 1;
  const currentIdx = activeSentence(c, position);
  const paused = playback?.chapter?.id === c.id ? playback.paused : true;
  const rate = playback?.rate || 1;
  const wholeLoop = playback ? playback.loop : true;
  const alignment = c.wordTiming
    ? c.wordTiming.sentences.some((words) => !words.length)
      ? "本篇使用机器对齐，未对齐的句子按字数估算。"
      : "本篇使用机器对齐，尚待人工听审。"
    : "本篇按句内单词的字符数估算。";
  const captureLabel =
    markAt(s, position, c.duration) >= 0 ? "已标疑" : "标疑当前句";

  const isMarked = (item) =>
    marks.some(
      (m) =>
        (Number.isFinite(item.start) &&
          Number.isFinite(item.end) &&
          m.start < item.end &&
          m.end > item.start) ||
        m.paragraph === item.paragraph,
    );

  const subModes = [
    ["blind", "盲听"],
    ["en", "英文"],
    ["bilingual", "中英双语"],
  ];
  const sentenceAttrs = (item) =>
    `data-sentence="${item.index}" data-start="${item.start}" data-end="${item.end}" data-paragraph="${item.paragraph}"`;
  const bilingual = subMode === "bilingual";
  const byParagraph = new Map();
  for (const item of sentences) {
    if (!byParagraph.has(item.paragraph)) byParagraph.set(item.paragraph, []);
    byParagraph.get(item.paragraph).push(item);
  }
  const renderParagraph = (
    paragraph,
    items,
  ) => `<div class="subtitle-paragraph" data-paragraph="${paragraph}">
    <div class="subtitle-english">
      ${items
        .map((item) => {
          const marked = isMarked(item);
          return `<div class="sent-card ${bilingual ? "" : "sent-line"}${item.index === currentIdx ? " is-current" : ""}" ${sentenceAttrs(item)}>
          ${action("seek-sentence", subtitleWords(item.text), `lang="en" aria-label="${esc(item.text)}"`, "sent-en en-serif")}
          ${bilingual ? "" : action("toggle-sent-mark", marked ? "已标疑" : "标疑", `data-start="${item.start}" data-end="${item.end}" data-paragraph="${item.paragraph}" aria-pressed="${marked}"`, "pill-btn sentence-mark")}
        </div>`;
        })
        .join("")}
    </div>
    ${bilingual ? `<p class="sent-zh">${esc(c.meanings?.[paragraph] || "")}</p>` : ""}
  </div>`;
  const sections = c.learning?.groups?.length
    ? c.learning.groups
    : [{ from: 0, to: c.paragraphs.length }];
  const subtitles = sections
    .map(
      ({ from, to, gist }) => `<section class="subtitle-section">
    ${gist ? `<h2${subMode === "blind" ? ' class="sr-only" aria-hidden="true"' : ""}>${esc(gist)}</h2>` : ""}
    ${Array.from({ length: to - from }, (_, index) => {
      const paragraph = from + index;
      return renderParagraph(paragraph, byParagraph.get(paragraph) || []);
    }).join("")}
  </section>`,
    )
    .join("");

  const playlistItems = boardChapters
    .map(
      (x) =>
        `<a class="playlist-item" href="#/listen/${x.id}" aria-current="${x.id === c.id ? "page" : "false"}"><span>${esc(x.titleZh)}</span><span class="mono fine">${pad(x.number)} · ${time(x.duration)}</span></a>`,
    )
    .join("");

  return `<div class="listen-shell">
    <aside class="playlist-rail paper-panel" aria-label="同板块播放列表">
      <div class="playlist-heading">
        <h2>${boardTitle}</h2>
        ${routeLink(`library?collection=${c.collection}`, "查看板块目录", "fine")}
      </div>
      <div class="playlist-items">${playlistItems}</div>
    </aside>

    <section class="listen-stage paper-panel" aria-label="纯听播放器">
      <header class="stage-topbar">
        <div class="stage-title">
          <h1 tabindex="-1">${esc(c.titleZh)}</h1>
          <p class="stage-subtitle en-serif" lang="en">${esc(c.title)}</p>
        </div>
        ${action("open-playlist", icon("list"), 'aria-label="同类篇目" aria-haspopup="dialog"', "icon-btn playlist-trigger")}
        <div class="submode-group" role="group" aria-label="字幕显示">
            ${subModes
              .map(
                ([id, label]) =>
                  `<button type="button" data-action="listen-submode" data-mode="${id}" aria-pressed="${subMode === id}">${label}</button>`,
              )
              .join("")}
        </div>
      </header>

      <div id="listen-stream" class="sentence-stream ${subMode === "blind" ? "is-blind" : ""}" role="region" aria-label="字幕" tabindex="0" data-mode="${subMode}">
        ${subMode === "blind" ? '<p id="listen-hint" class="fine listen-hint">按住句子可查看英文。</p>' : ""}
        ${subtitles}
      </div>

      <div class="listen-dock">
        <div class="scrubber-wrap">
          <span id="listen-elapsed" class="mono">${time(position)}</span>
          <label class="sr-only" for="listen-seek">播放进度</label>
          <input id="listen-seek" type="range" min="0" max="${duration}" step="0.1" value="${position}" />
          <span id="listen-duration" class="mono">${time(duration)}</span>
        </div>
        <div class="transport-row">
          <div class="transport-main" role="group" aria-label="播放控制">
            ${action("back", '<span aria-hidden="true">−10<small>秒</small></span>', 'aria-label="后退十秒"', "icon-btn skip-button")}
            ${action("prev-sentence", icon("previous"), 'aria-label="上一句"', "icon-btn")}
            ${playControl("listen-play", paused)}
            ${action("next-sentence", icon("next"), 'aria-label="下一句"', "icon-btn")}
            ${action("forward", '<span aria-hidden="true">+10<small>秒</small></span>', 'aria-label="前进十秒"', "icon-btn skip-button")}
          </div>
          <div class="transport-extra">
            ${action("mark-current", `${icon("bookmark")}<span>${captureLabel}</span>`, `id="listen-capture" aria-label="${captureLabel}" aria-pressed="${captureLabel === "已标疑"}"`, "pill-btn")}
            <details id="listen-options" class="listen-options">
              <summary class="pill-btn" aria-label="播放设置">${icon("settings")}<span>播放设置</span></summary>
              <div class="option-panel paper-panel">
                <p class="fine word-alignment-note">词级高亮为近似。<br />${alignment}</p>
                ${action("back", "后退 10 秒", "", "pill-btn seal-outline mobile-player-option")}
                ${action("forward", "前进 10 秒", "", "pill-btn seal-outline mobile-player-option")}
                ${action("toggle-single-loop", "单句循环", `id="listen-single-loop" aria-pressed="${singleLoop}"`, "pill-btn seal-outline")}
                ${action("loop", "整篇循环", `id="listen-whole-loop" aria-pressed="${wholeLoop}"`, "pill-btn seal-outline")}
                ${action("cycle-rate", `倍速 ${rate.toFixed(1)}×`, 'id="listen-rate"', "pill-btn seal-outline")}
                ${action("cycle-sleep", sleepMinutes ? `定时 ${sleepMinutes}分` : "定时 关", `id="listen-sleep" aria-pressed="${sleepMinutes > 0}"`, "pill-btn seal-outline")}
              </div>
            </details>
          </div>
        </div>
      </div>
    </section>
    <dialog id="listen-playlist" aria-labelledby="playlist-heading">
      <h2 id="playlist-heading">${boardTitle} · 篇目</h2>
      <div class="playlist-items">${playlistItems}</div>
      <form class="dialog-actions" method="dialog"><button class="pill-btn seal-outline">关闭</button></form>
    </dialog>
  </div>`;
}

export function updateListenPlayback(
  root,
  chapter,
  session,
  status,
  singleLoop,
) {
  updatePlayControl(root.querySelector("#listen-play"), status.paused);
  const seek = root.querySelector("#listen-seek");
  if (seek && document.activeElement !== seek) {
    seek.max = String(status.duration || chapter.duration || 1);
    seek.value = String(status.position || 0);
  }
  const elapsed = root.querySelector("#listen-elapsed");
  if (elapsed) elapsed.textContent = time(status.position || 0);
  const dur = root.querySelector("#listen-duration");
  if (dur) dur.textContent = time(status.duration || chapter.duration || 0);
  const rateBtn = root.querySelector("#listen-rate");
  if (rateBtn) rateBtn.textContent = `倍速 ${(status.rate || 1).toFixed(1)}×`;
  const sl = root.querySelector("#listen-single-loop");
  if (sl) sl.setAttribute("aria-pressed", String(!!singleLoop));
  const wl = root.querySelector("#listen-whole-loop");
  if (wl) wl.setAttribute("aria-pressed", String(!!status.loop));
  const capture = root.querySelector("#listen-capture");
  const marked = markAt(session, status.position || 0, chapter.duration) >= 0;
  if (capture && capture.getAttribute("aria-pressed") !== String(marked)) {
    capture.setAttribute("aria-pressed", String(marked));
    const label = marked ? "已标疑" : "标疑当前句";
    capture.setAttribute("aria-label", label);
    capture.querySelector("span").textContent = label;
  }
}
