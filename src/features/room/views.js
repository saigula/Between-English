import {
  esc,
  pad,
  time,
  routeLink,
  action,
  textArea,
  tone,
} from "../../shared/ui.js";
import { STAGES } from "../../domain/session.js";
import { mascot } from "../../shared/mascot.js";

const STEP_GLYPHS = ["听", "读", "再", "诵"];
const STEP_HINTS = [
  "整篇听一遍，标出没听清",
  "只读标记处，看原文释义",
  "原文随声音亮起",
  "选一段，录下自己",
];
import {
  activeParagraph,
  markAt,
  paragraphsForMark,
} from "../../domain/learning.js";

export function room({
  chapter: c,
  session: s,
  state,
  revealed = false,
  english,
  selectedMark = null,
  markPage = 0,
  recording = {},
}) {
  const marks = s.marks || [];
  const lessons = c.learning.passages || [];
  const lesson = lessons.find((x) => x.paragraph === s.passage);
  const selectedRange = c.timing?.paragraphs[s.passage];
  const exercise = lesson || {
    paragraph: s.passage,
    title: `段落 ${pad(s.passage + 1)}`,
    ...selectedRange,
    review: c.timing?.paragraphReviews?.[s.passage],
  };
  const collected = (p) =>
    state.clips.some((x) => x.chapter === c.id && x.paragraph === p);
  const rangeButton = (range, label) =>
    range && Number.isFinite(range.start) && Number.isFinite(range.end)
      ? action(
          "play-range",
          label,
          `data-start="${range.start}" data-end="${range.end}"`,
          "text-button",
        )
      : '<span class="fine-print">此段时间尚未可靠对齐</span>';
  const reviewStatus = (review) =>
    `<span class="review-status">${review?.status === "reviewed" ? "音频边界已复核" : review?.status === "unavailable" ? "此段没有可用音频边界" : "音频边界待人工复核"}</span>`;
  const meaning = (i) => {
    const text = c.meanings?.[i];
    return typeof text === "string" && text.trim()
      ? `<div class="paragraph-meaning" data-meaning-status="provided"><span class="eyebrow">中文释义</span><p lang="zh-CN">${esc(text)}</p></div>`
      : '<div class="paragraph-meaning meaning-pending" data-meaning-status="pending"><span class="eyebrow">中文释义</span><p>这段中文释义待补齐。</p></div>';
  };
  const paragraph = (p, i, withMeaning = false) => {
    const range = c.timing?.paragraphs[i];
    const marked = marks.some(
      (m) =>
        m.paragraph === i ||
        (range && m.start < range.end && m.end > range.start),
    );
    return `<section class="paragraph ${marked ? "is-marked" : ""}" data-paragraph="${i}"><div class="paragraph-tools"><span>${pad(i + 1)} ${marked ? "· 未听懂标记" : ""}</span><div>${rangeButton(range, "回听这一段")}${action("collect", collected(i) ? "已摘录" : "摘录", `data-paragraph="${i}" aria-pressed="${collected(i)}"`, "text-button")}</div></div><p lang="en">${english(p, { chapter: c, paragraph: i })}</p>${withMeaning ? meaning(i) : ""}</section>`;
  };
  const markList = (selectable = false) => {
    const pages = Math.max(1, Math.ceil(marks.length / 3));
    const page = Math.max(
      0,
      Math.min(pages - 1, Number.isInteger(markPage) ? markPage : 0),
    );
    return `<section class="marks-list ${selectable ? "mark-selection" : ""}" aria-labelledby="marks-heading"><header><h3 id="marks-heading">未听懂的标记</h3><span>${marks.length} 处</span></header>${
      marks.length
        ? `<ol>${marks
            .slice(page * 3, page * 3 + 3)
            .map((m, offset) => {
              const i = page * 3 + offset;
              const label = `${time(m.start)}—${time(m.end)}${m.paragraph !== null ? ` · 段落 ${pad(m.paragraph + 1)}` : ""}`;
              return `<li class="mark-row">${selectable ? action("select-mark", label, `data-index="${i}" aria-pressed="${selectedMark === i}"`, "mark-choice") : `<span>${label}</span>`}<div>${selectable ? "" : rangeButton(m, "回听")}${action("remove-mark", "取消", `data-index="${i}" aria-label="取消 ${time(m.start)} 的未听懂标记"`, "text-button")}</div></li>`;
            })
            .join("")}</ol>`
        : `<p class="marks-empty">${selectable ? "还没有未听懂标记。可回到「先听」做标记，或展开下方完整原文。" : "听到没懂的地方，点击「标记没听懂」。"}</p>`
    }${pages > 1 ? `<nav class="mark-pager" aria-label="未听懂标记分页">${action("mark-page", "上一页", `data-page="${Math.max(0, page - 1)}" ${page === 0 ? "disabled" : ""}`, "text-button")}<span role="status">${page + 1} / ${pages}</span>${action("mark-page", "下一页", `data-page="${Math.min(pages - 1, page + 1)}" ${page === pages - 1 ? "disabled" : ""}`, "text-button")}</nav>` : ""}</section>`;
  };
  const mark = () =>
    action(
      "mark-current",
      "标记没听懂",
      'id="mark-current" aria-pressed="false"',
      "button secondary",
    );
  const vocabulary = () =>
    action(
      "vocabulary",
      "我的生词 · " +
        ((state.words || []).length + (state.wordContexts || []).length),
      "",
      "text-button",
    );
  const recorder = () => {
    const status = recording.status || "idle";
    const busy = ["requesting", "recording", "saving"].includes(status);
    const available =
      Number.isFinite(exercise.start) && Number.isFinite(exercise.end);
    const records = (recording.records || []).filter(
      (r) => r.chapter === c.id && r.paragraph === s.passage,
    );
    return `<section class="recorder-panel" aria-labelledby="recorder-heading"><h3 id="recorder-heading">录下自己的背诵，再与原音比较</h3><p>录音只保存在本机，不上传。每次最多 10 分钟；停止后保留这次录音，已有首次录音不会被覆盖。</p><div class="record-controls">${status === "recording" ? `${action("record-stop", "停止并保存录音", "", "button secondary")}<span class="record-clock">正在录音 <span id="record-elapsed">${time(recording.elapsed || 0)}</span> / 10:00</span>` : action("record-start", status === "requesting" ? "等待麦克风授权…" : status === "saving" ? "正在保存录音…" : records.length ? "再录一次背诵" : "开始录制背诵", `data-paragraph="${s.passage}" ${busy || !available ? "disabled" : ""}`, "button secondary")}${status === "requesting" ? action("record-stop", "取消录音请求", "", "text-button") : ""}${rangeButton(exercise, "播放原音，作比较")}</div><p class="record-status" role="status">${status === "requesting" ? "请在浏览器中选择是否允许麦克风。" : status === "recording" ? "按自己的节奏背诵，完成后点击停止。" : status === "saving" ? "正在保存到本机。" : !available ? "这段尚没有可靠音频范围，请选择已对齐的推荐段落。" : records.length ? "录音记录已保留，可播放或下载。" : "原文默认收起。先听熟选段，再试着录下背诵。"}</p>${recording.error ? `<p class="record-error" role="alert">${esc(recording.error)}</p>` : ""}<div class="recordings-list">${records
      .map((r) => {
        const date = new Date(r.createdAt);
        const dateText = Number.isFinite(date.getTime())
          ? date.toLocaleString("zh-CN")
          : "日期未记录";
        return `<article class="recording-item" data-record-id="${esc(r.id)}"><div><strong>${r.saved === false ? "待下载录音" : r.isFirst ? "首次录音" : "后续录音"}</strong><time>${esc(dateText)}</time><span>${time(r.duration || 0)}</span></div><div>${action("record-play", recording.activeId === r.id ? "正在播放这次录音" : "播放我的录音", `data-id="${esc(r.id)}" aria-pressed="${recording.activeId === r.id}"`, "text-button")}${action("record-download", "下载录音", `data-id="${esc(r.id)}"`, "text-button")}</div><p class="fine-print">${r.saved === false ? "仅暂存本页，请下载；关闭页面后可能无法找回。" : "已保存到本机。"}</p></article>`;
      })
      .join("")}</div></section>`;
  };
  const listenMap = () => {
    const total = c.duration > 0 ? c.duration : 1;
    const at = (t) => Math.max(0, Math.min(1, t / total)).toFixed(4);
    const bars = Array.from(
      { length: 48 },
      (_, i) =>
        `<i style="--h:${Math.round(30 + 40 * Math.abs(Math.sin(i * 1.3)) + 26 * Math.abs(Math.sin(i * 0.37)))};--d:${(i % 12) * 70}ms"></i>`,
    ).join("");
    return `<div class="listen-map" aria-hidden="true" style="--p:${at(s.position || 0)}"><div class="listen-map-inner"><div class="listen-waves"><div class="listen-wave">${bars}</div><div class="listen-wave is-played">${bars}</div></div><div class="listen-track">${marks.map((m) => `<b style="--a:${at(m.start)};--b:${at(m.end)}"></b>`).join("")}<span class="listen-head"></span></div><div class="listen-scale"><span>0:00</span><span>${time(c.duration || 0)}</span></div></div></div>`;
  };
  let content = "";
  if (s.stage === 0)
    content = `<div class="listen-overview"><div class="listen-story"><h2>先听，抓住整篇大意。</h2><p class="story-summary">${esc(c.learning.summary)}</p><div class="listen-actions"><label class="study-switch"><input id="companion" type="checkbox" ${s.companion ? "checked" : ""}>伴听模式</label>${mark()}</div><div id="companion-panel" class="companion-panel" ${s.companion ? "" : "hidden"}><span class="eyebrow">当前片段大意</span><p id="companion-gist">${esc(c.learning.groups.find((g) => g.start !== null && s.position >= g.start && s.position < g.end)?.gist || "开始播放后显示当前片段大意。")}</p></div></div>${markList()}${listenMap()}<div class="listen-slot" aria-hidden="true"></div></div>`;
  if (s.stage === 1) {
    const selected = Number.isInteger(selectedMark)
      ? marks[selectedMark]
      : null;
    const indices = selected ? paragraphsForMark(c, selected) : [];
    content = `<div class="reading-intro"><span class="eyebrow">UNDERSTAND THE MARKED MOMENTS</span><h2>先读懂没听清的地方。</h2><p>选择一处标记，看完整原文与中文释义，再回听。</p>${markList(true)}</div>${selected ? `<article class="selected-mark" aria-label="选中的未听懂片段"><div class="selected-mark-heading"><h3>${time(selected.start)}—${time(selected.end)}</h3>${rangeButton(selected, "回听这处标记")}</div>${indices.length ? indices.map((i) => paragraph(c.paragraphs[i], i, true)).join("") : '<p class="meaning-pending">这处时间标记尚没有可靠对应的原文段落。可回听，或在下方完整原文中查找。</p>'}</article>` : ""}<details class="disclosure full-transcript"><summary>全部原文与中文释义 · ${c.paragraphs.length} 段</summary><article>${c.paragraphs.map((p, i) => paragraph(p, i, true)).join("")}</article></details><details class="disclosure room-tools"><summary>本篇笔记与生词</summary><div class="room-note"><label for="note">本篇听读笔记</label>${textArea("note", s.note, "没听懂的地方，想留下的表达……")}<small>输入自动保存；存储失败时显示保护提示。</small></div>${vocabulary()}</details>`;
  }
  if (s.stage === 2)
    content = `<div class="reading-intro listen-again-intro"><span class="eyebrow">LISTEN AGAIN</span><h2>再听，让声音与原文相遇。</h2><p class="fine-print">段落背景随声音变化；手动回看会暂停跟随。理解了一处标记，再亲自取消它。</p></div><article class="transcript">${c.paragraphs.map((p, i) => paragraph(p, i)).join("")}</article>`;
  if (s.stage === 3) {
    const history = Object.entries(s.drafts || {}).filter(
      ([, draft]) => draft.first !== null,
    );
    content = `<div class="recall-content" data-output="memorize"><span class="eyebrow">KEEP A PASSAGE</span><h2>选一段，听熟，再试着背诵。</h2><p>只练一小段。先看知识点、反复听原音，再遮住原文，录下自己记住的声音。</p><section class="passage-choices" aria-labelledby="passage-heading"><h3 id="passage-heading">推荐背诵选段</h3>${lessons.length ? lessons.map((x) => `<button class="passage-choice" data-action="choose-passage" data-paragraph="${x.paragraph}" aria-pressed="${s.passage === x.paragraph}"><strong>${esc(x.title)} <span>段落 ${pad(x.paragraph + 1)}</span></strong><span>${esc(x.rationale)}</span></button>`).join("") : "<p>本篇推荐背诵选段待补齐。</p>"}</section><section class="recall-knowledge"><h3>${esc(exercise.title)} · ${lesson ? "先记住这些表达" : "背诵提示"}</h3>${lesson ? `<dl>${(lesson.phrases || []).map((p) => `<div><dt lang="en">${esc(p.quote || p.phrase)}</dt><dd>${esc(p.meaning || p.explanation)}</dd></div>`).join("")}</dl><p><strong>句子结构</strong> ${esc(lesson.structure)}</p><p><strong>听音提示</strong> ${esc(lesson.listening)}</p>` : "<p>这段没有编辑知识点。先听熟原句，留意停顿与语气，再遮住原文试着背诵。</p>"}<div class="recall-tools">${rangeButton(exercise, "听熟这一段")}${reviewStatus(exercise.review)}${action("reveal", revealed ? "收起原文" : "查看原文", `aria-expanded="${revealed}" aria-controls="memorization-original"`, "text-button")}</div><div class="memorization-original" id="memorization-original" ${revealed ? "" : "hidden"}><blockquote lang="en">${english(c.paragraphs[s.passage], { chapter: c, paragraph: s.passage })}</blockquote>${meaning(s.passage)}</div></section>${recorder()}${history.length ? `<details class="disclosure first-attempt"><summary>保留的首次文字尝试 · ${history.length} 段</summary><p class="fine-print">这些是以前保存的首次文字记录，保持原样，仅供回看。</p>${history.map(([p, draft]) => `<article><h3>段落 ${pad(Number(p) + 1)}</h3><p class="preserve-space" lang="en">${esc(draft.first)}</p></article>`).join("")}</details>` : ""}</div>`;
  }
  return `<div class="room-heading"><div class="room-heading-title"><div class="room-return">${routeLink(`story/${c.id}`, "← 返回篇目")}${action("focus", "专注模式", 'aria-pressed="false"', "text-button")}</div><h1 tabindex="-1">${esc(c.titleZh)}<i>${esc(c.title)}</i></h1></div><div class="room-progression">${action("next", ["读懂 →", "再听 →", "背诵 →", "回到声音 ↻"][s.stage], "", "button primary")}</div></div><section class="room-layout" data-room-stage="${s.stage}" data-tone="${tone(c)}"><aside class="room-rail" style="--stage:${s.stage}"><nav aria-label="学习步骤">${STAGES.map((label, i) => `<button data-action="stage" data-stage="${i}" aria-current="${s.stage === i ? "step" : "false"}"><span class="step-glyph" aria-hidden="true">${STEP_GLYPHS[i]}</span><strong>${label}</strong><small>${STEP_HINTS[i]}</small></button>`).join("")}</nav><div class="room-transport"><div class="transport-disc" aria-hidden="true"><span class="transport-label">${pad(c.number)}</span>${mascot("lie", 'style="--m:46px"')}</div></div></aside><div class="room-page"><div class="paper-top"><span>BETWEEN / ${pad(c.number)}</span><span>${pad(s.stage + 1)} — ${STAGES[s.stage]}</span></div>${s.stage > 0 ? `<div class="reading-controls">${action("toggle-word-mode", "开启选词查词", 'id="word-mode" aria-pressed="false"', "text-button")}${s.stage === 2 ? action("resume-follow", "回到正在播放", 'id="resume-follow" hidden', "text-button") : ""}${s.stage === 2 ? action("resolve-current", "已听懂，取消标记", `id="resolve-current" ${markAt(s, s.position, c.duration) < 0 ? "hidden" : ""}`, "text-button") : ""}${s.stage !== 1 ? vocabulary() : ""}<span id="word-mode-help" hidden>方向键选词，Enter 查词，Escape 退出；Tab 前往下一步；Shift+Tab 返回选词开关。</span></div>` : ""}<div class="room-content" id="room-content" tabindex="0" aria-label="故事正文与练习" data-follow="true">${content}</div></div></section>`;
}

export function updateRoomPlayback(
  root,
  chapter,
  session,
  position,
  paused,
  force = false,
) {
  const activeMark = markAt(session, position, chapter.duration) >= 0;
  root
    .querySelector(".listen-map")
    ?.style.setProperty(
      "--p",
      Math.max(0, Math.min(1, position / (chapter.duration || 1))).toFixed(4),
    );
  const mark = root.querySelector("#mark-current");
  if (mark) {
    mark.textContent = activeMark ? "取消当前标记" : "标记没听懂";
    mark.setAttribute("aria-pressed", String(activeMark));
  }
  const resolve = root.querySelector("#resolve-current");
  if (resolve) resolve.hidden = !activeMark;
  const gist = root.querySelector("#companion-gist");
  if (gist) {
    const group = chapter.learning.groups.find(
      (g) => g.start !== null && position >= g.start && position < g.end,
    );
    gist.textContent = group?.gist || "当前为开场、停顿或尚未可靠对齐的部分。";
  }
  const current = activeParagraph(chapter, position);
  const old = root.querySelector(".paragraph.is-current");
  if (!force && old?.dataset.paragraph === String(current)) return;
  old?.classList.remove("is-current");
  const next = root.querySelector(`.paragraph[data-paragraph="${current}"]`);
  next?.classList.add("is-current");
  const scroller = root.querySelector("#room-content");
  if (
    next &&
    scroller &&
    session.stage === 2 &&
    scroller.dataset.follow !== "false" &&
    (!paused || force)
  ) {
    scroller.scrollTop +=
      next.getBoundingClientRect().top -
      scroller.getBoundingClientRect().top -
      24;
  }
}
