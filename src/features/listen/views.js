import {
  action,
  esc,
  favoriteControl,
  icon,
  pad,
  playControl,
  routeLink,
  sentenceStep,
  time,
  updatePlayControl,
} from "../../shared/ui.js";
import { activeSentence, markAt } from "../../domain/learning.js";
import { filterChapters } from "../../domain/library.js";
import { SLEEP_MINUTES, SPEEDS } from "../../domain/playback.js";
import { subtitleWords } from "./subtitles.js";

function repeatMode(playback) {
  return playback?.rangeLoop
    ? "sentence"
    : playback?.loop === false
      ? "once"
      : "chapter";
}

function option(value, label, selected) {
  return `<option value="${value}"${selected ? " selected" : ""}>${label}</option>`;
}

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
  sleepMinutes = 0,
  playback = null,
  state = {},
}) {
  const boardChapters = filterChapters(catalog, { collection: c.collection });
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
  const repeat = repeatMode(playback);
  const captured = markAt(s, position, c.duration) >= 0;
  const captureLabel = captured ? "已留待回听" : "留待回听";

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
  const renderParagraph = (paragraph, items) => {
    const source = c.paragraphs[paragraph] || "";
    let cursor = 0;
    return `<div class="subtitle-paragraph" data-paragraph="${paragraph}"${subMode === "blind" ? ' tabindex="0"' : ""}>
    <div class="subtitle-english">
      ${items
        .map((item) => {
          const marked = isMarked(item);
          const offset = source.indexOf(item.text, cursor);
          if (offset >= 0) cursor = offset + item.text.length;
          const jumpBtn = action(
            "seek-sentence",
            icon("play"),
            `data-start="${item.start}" data-end="${item.end}" aria-label="从第 ${item.index + 1} 句开始播放" title="从这句开始播放"`,
            "icon-btn sentence-jump",
          );
          const markBtn = action(
            "toggle-sent-mark",
            icon("bookmark"),
            `data-start="${item.start}" data-end="${item.end}" data-paragraph="${item.paragraph}" aria-label="${marked ? "已留待回听" : "留待回听"}" title="${marked ? "已留待回听" : "留待回听"}" aria-pressed="${marked}"`,
            "icon-btn sentence-mark",
          );
          return `<div class="sent-card sent-line${item.index === currentIdx ? " is-current" : ""}" ${sentenceAttrs(item)}>
          <div class="sent-en en-serif" role="group" lang="en" aria-label="${esc(item.text)}">${subtitleWords(item.text, c.id, paragraph, offset)}</div>
          <div class="sent-tools">${jumpBtn}${bilingual ? "" : markBtn}</div>
        </div>`;
        })
        .join("")}
    </div>
    ${bilingual ? `<p class="sent-zh">${esc(c.meanings?.[paragraph] || "")}</p>` : ""}
  </div>`;
  };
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

    <section class="listen-stage paper-panel" aria-label="聆听播放器">
      <header class="stage-topbar">
        <div class="stage-title">
          <h1 tabindex="-1">${esc(c.titleZh)}</h1>
          <p class="stage-subtitle en-serif" lang="en">${esc(c.title)}</p>
        </div>
        <div class="stage-actions">
          ${favoriteControl(c, state)}
          ${action("open-playlist", icon("list"), 'aria-label="同类篇目" aria-haspopup="dialog"', "icon-btn playlist-trigger")}
        </div>
        <div class="submode-group" role="group" aria-label="字幕显示">
            ${subModes
              .map(
                ([id, label]) =>
                  `<button type="button" data-action="listen-submode" data-mode="${id}" aria-pressed="${subMode === id}">${label}</button>`,
              )
              .join("")}
        </div>
      </header>

      ${
        subMode === "blind"
          ? '<p class="blind-hint fine muted" role="note">按住段落可暂看原文，松手恢复盲听</p>'
          : ""
      }

      <div id="listen-stream" class="sentence-stream ${subMode === "blind" ? "is-blind" : ""}" role="region" aria-label="字幕" tabindex="0" data-mode="${subMode}">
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
            ${sentenceStep("prev")}
            ${playControl("listen-play", paused)}
            ${sentenceStep("next")}
            ${action("forward", '<span aria-hidden="true">+10<small>秒</small></span>', 'aria-label="前进十秒"', "icon-btn skip-button")}
          </div>
          <div class="transport-extra">
            ${action("mark-current", `${icon("bookmark")}<span>${captureLabel}</span>`, `id="listen-capture" aria-label="${captureLabel}" aria-pressed="${captured}"`, "pill-btn")}
            <details id="listen-options" class="listen-options">
              <summary class="pill-btn" aria-label="播放设置">${icon("settings")}<span>播放设置</span></summary>
              <div class="option-panel paper-panel" role="group" aria-label="播放设置">
                <label class="playback-setting" for="listen-repeat">
                  <span>播放方式</span>
                  <select id="listen-repeat" class="filter-select">
                    ${option("once", "播放一遍", repeat === "once")}
                    ${option("chapter", "整篇循环", repeat === "chapter")}
                    ${c.timing?.sentences?.length ? option("sentence", "单句循环", repeat === "sentence") : ""}
                  </select>
                </label>
                <label class="playback-setting" for="listen-rate">
                  <span>播放速度</span>
                  <select id="listen-rate" class="filter-select">${SPEEDS.map((value) => option(value, value === 1 ? "1.0×（原速）" : `${value.toFixed(1)}×`, rate === value)).join("")}</select>
                </label>
                <label class="playback-setting" for="listen-sleep">
                  <span>睡眠定时</span>
                  <select id="listen-sleep" class="filter-select">${SLEEP_MINUTES.map((value) => option(value, value ? `${value} 分钟` : "关闭", sleepMinutes === value)).join("")}</select>
                </label>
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

export function updateListenPlayback(root, chapter, session, status) {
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
  const rate = root.querySelector("#listen-rate");
  const nextRate = String(status.rate || 1);
  if (rate && rate.value !== nextRate) rate.value = nextRate;
  const repeat = root.querySelector("#listen-repeat");
  const nextRepeat = repeatMode(status);
  if (repeat && repeat.value !== nextRepeat) repeat.value = nextRepeat;
  const capture = root.querySelector("#listen-capture");
  const marked = markAt(session, status.position || 0, chapter.duration) >= 0;
  if (capture && capture.getAttribute("aria-pressed") !== String(marked)) {
    capture.setAttribute("aria-pressed", String(marked));
    const label = marked ? "已留待回听" : "留待回听";
    capture.setAttribute("aria-label", label);
    capture.querySelector("span").textContent = label;
  }
}
