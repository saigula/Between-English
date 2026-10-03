import {
  esc,
  pad,
  time,
  routeLink,
  action,
  textArea,
} from "../../shared/ui.js";
import { STAGES } from "../../domain/session.js";
import { activeParagraph, activeGroup, markAt } from "../../domain/learning.js";
export function room({ chapter: c, session: s, state, revealed, english }) {
  const collected = (p) =>
    state.clips.some((x) => x.chapter === c.id && x.paragraph === p);
  const rangeButton = (range, label) =>
    range
      ? action(
          "play-range",
          label,
          `data-start="${range.start}" data-end="${range.end}"`,
          "text-button",
        )
      : '<span class="fine-print">此段时间尚未可靠对齐</span>';
  const paragraph = (p, i) => {
    const range = c.timing?.paragraphs[i];
    const marked = s.marks.some(
      (m) =>
        m.paragraph === i ||
        (range && m.start < range.end && m.end > range.start),
    );
    return `<section class="paragraph ${marked ? "is-marked" : ""}" data-paragraph="${i}"><div class="paragraph-tools"><span>${pad(i + 1)} ${marked ? "· 未听懂标记" : ""}</span><div>${rangeButton(range, "听这一段")}${action("collect", collected(i) ? "已摘录" : "摘录", `data-paragraph="${i}" aria-pressed="${collected(i)}"`, "text-button")}</div></div><p lang="en">${english(p)}</p></section>`;
  };
  const marks = () =>
    `<details class="disclosure marks-list" ${s.marks.length ? "open" : ""}><summary>未听懂的标记 · ${s.marks.length}</summary>${s.marks.length ? s.marks.map((m, i) => `<div class="mark-row"><span>${time(m.start)}—${time(m.end)}${m.paragraph !== null ? ` · 段落 ${m.paragraph + 1}` : ""}</span>${rangeButton(m, "回听")}${action("remove-mark", "取消", `data-index="${i}"`, "text-button")}</div>`).join("") : "<p>听到没懂的地方，点击「标记没听懂」。</p>"}</details>`;
  const mark = () =>
    action(
      "mark-current",
      "标记没听懂",
      'id="mark-current" aria-pressed="false"',
      "button secondary",
    );
  let content = "";
  if (s.stage === 0)
    content = `<div class="listen-overview"><span class="eyebrow">FIRST LISTEN</span><h2>先听一个完整的故事。</h2><p class="story-summary">${esc(c.learning.summary)}</p><label class="study-switch"><input id="companion" type="checkbox" ${s.companion ? "checked" : ""}>伴听模式 <span>只提示当前大意</span></label><div id="companion-panel" class="companion-panel" ${s.companion ? "" : "hidden"}><span class="eyebrow">此刻，故事讲到</span><p id="companion-gist">开始播放后显示当前片段大意。</p></div>${mark()}${marks()}</div>`;
  if (s.stage === 1)
    content = `<div class="reading-intro"><span class="eyebrow">STUDY THE STORY</span><h2>分段读懂，再听清楚。</h2><p>点击英文单词查看释义，并收进生词本。</p>${marks()}</div>${c.learning.groups
      .map(
        (g, i) =>
          `<section class="study-group" data-group="${i}"><header><span class="eyebrow">PART ${pad(i + 1)} · ${g.start !== null ? time(g.start) : "待对齐"}</span><h3>${esc(g.gist)}</h3>${rangeButton(g.start !== null ? g : null, "单独听这一部分")}</header>${c.paragraphs
            .slice(g.from, g.to)
            .map((p, k) => paragraph(p, g.from + k))
            .join("")}</section>`,
      )
      .join("")}`;
  if (s.stage === 2)
    content = `<div class="reading-intro"><span class="eyebrow">LISTEN AGAIN</span><h2>让声音与文字相遇。</h2><label class="study-switch"><input id="show-transcript" type="checkbox" ${s.showTranscript ? "checked" : ""}>显示同步原文</label><p class="fine-print">跟随声音定位到内容部分，已匹配的段落会进一步高亮。</p>${mark()}${marks()}</div><article class="transcript" ${s.showTranscript ? "" : "hidden"}>${c.learning.groups
      .map(
        (g, i) =>
          `<section class="transcript-group" data-group="${i}"><span class="eyebrow">PART ${pad(i + 1)}</span>${c.paragraphs
            .slice(g.from, g.to)
            .map((p, k) => paragraph(p, g.from + k))
            .join("")}</section>`,
      )
      .join(
        "",
      )}</article>${!s.showTranscript ? '<p class="quiet-listen">原文已收起，专心听。</p>' : ""}`;
  if (s.stage === 3) {
    const draft = s.drafts[s.passage] || { current: "", first: null };
    const candidates = c.paragraphs
      .map((p, i) => ({ p, i, words: p.split(/\s+/).length }))
      .filter(
        (x) => x.words >= 30 && x.words <= 80 && c.timing?.paragraphs[x.i],
      )
      .slice(0, 3);
    content = `<div class="recall-content"><span class="eyebrow">KEEP A PASSAGE</span><h2>选一段，试着记下来。</h2><details class="disclosure" open><summary>推荐练习段落</summary><p class="fine-print">按完整段落与 30–80 词长度选取，方便反复回听。</p>${candidates.length ? candidates.map(({ i }) => `<div class="mark-row"><span>段落 ${pad(i + 1)}</span>${action("choose-passage", "选择", `data-paragraph="${i}"`, "text-button")}${rangeButton(c.timing.paragraphs[i], "播放")}</div>`).join("") : "<p>当前尚无可靠对齐的推荐片段，可先选择原文练习。</p>"}</details><label for="passage">选择要背诵的段落</label><select id="passage">${c.paragraphs.map((p, i) => `<option value="${i}" ${i === s.passage ? "selected" : ""}>${pad(i + 1)} / ${esc(p.slice(0, 72))}…</option>`).join("")}</select>${rangeButton(c.timing?.paragraphs[s.passage], "播放这一段")}<blockquote lang="${revealed ? "zh-CN" : "en"}">${revealed ? "原文已收起。试着回忆，忘记时可以再看一眼。" : english(c.paragraphs[s.passage])}</blockquote><div class="recall-tools">${action("reveal", revealed ? "再看一眼" : "遮住原文", "", "text-button")}${action("collect", collected(s.passage) ? "已摘录" : "摘录这一段", `data-paragraph="${s.passage}"`, "text-button")}</div><label for="draft">写下你记住的内容</label>${textArea("draft", draft.current, "凭记忆写下，然后自行对照。")}${action("attempt", "保存这次尝试", "", "button secondary")}<p class="fine-print">第一次保存的尝试会单独保留。</p>${draft.first !== null ? `<details class="disclosure"><summary>查看第一次保存的尝试</summary><p class="preserve-space" lang="en">${english(draft.first)}</p></details>` : ""}</div>`;
  }
  return `<div class="room-heading"><div>${routeLink(`story/${c.id}`, "← 返回篇目")}<span class="eyebrow">CHAPTER ${pad(c.number)} / THE LISTENING ROOM</span><h1 tabindex="-1">${c.titleZh}<i>${esc(c.title)}</i></h1></div>${action("focus", "专注模式", 'aria-pressed="false"', "text-button")}</div><section class="room-layout"><aside class="room-rail"><span class="eyebrow">TAKE YOUR TIME</span><nav aria-label="学习步骤">${STAGES.map((label, i) => `<button data-action="stage" data-stage="${i}" aria-current="${s.stage === i ? "step" : "false"}"><span>${pad(i + 1)}</span><div><strong>${label}</strong><small>${["先抓住故事大意", "分段听读与生词", "原文同步，可随时收起", "选一小段反复回听"][i]}</small></div></button>`).join("")}</nav><div class="room-note"><label for="note">听读手记</label>${textArea("note", s.note, "没听懂的地方，想留下的表达……")}<small>当前篇目的个人笔记</small></div>${action("vocabulary", "我的生词 · " + (state.words || []).length, "", "text-button")}</aside><div class="room-page"><div class="paper-top"><span>BETWEEN / ${pad(c.number)}</span><span>${pad(s.stage + 1)} — ${STAGES[s.stage]}</span></div><div class="room-content" id="room-content">${s.stage > 0 ? `<details class="disclosure overview-details"><summary>故事大意</summary><p>${esc(c.learning.summary)}</p></details>` : ""}${content}<details class="disclosure timing-note"><summary>音频与原文定位说明</summary><p>${c.timing ? "原文按自动时间轴定位，尚待人工听审校准；未匹配的段落暂不提供单段播放。" : "本篇暂不提供原文定位与分段播放。"}</p></details></div><div class="room-next"><span>按自己的节奏，随时回听。</span>${action("next", ["读懂这一段 →", "再听进去 →", "试着背下来 →", "回到声音，再听一次 ↻"][s.stage], "", "button primary")}</div></div></section>`;
}
export function updateRoomPlayback(root, chapter, session, position, paused) {
  const mark = root.querySelector("#mark-current");
  if (mark) {
    const active = markAt(session, position, chapter.duration) >= 0;
    mark.textContent = active ? "取消当前标记" : "标记没听懂";
    mark.setAttribute("aria-pressed", String(active));
  }
  const gist = root.querySelector("#companion-gist");
  if (gist) {
    const group = chapter.learning.groups.find(
      (g) => g.start !== null && position >= g.start && position < g.end,
    );
    gist.textContent = group?.gist || "当前为开场、停顿或尚未可靠对齐的部分。";
  }
  const group = activeGroup(chapter, position);
  const oldGroup = root.querySelector(".is-current-group");
  const nextGroup = root.querySelector(`[data-group="${group}"]`);
  if (oldGroup !== nextGroup) {
    oldGroup?.classList.remove("is-current-group");
    nextGroup?.classList.add("is-current-group");
  }
  const current = activeParagraph(chapter, position);
  const old = root.querySelector(".paragraph.is-current");
  if (old?.dataset.paragraph === String(current)) return;
  old?.classList.remove("is-current");
  const next = root.querySelector(`.paragraph[data-paragraph="${current}"]`);
  next?.classList.add("is-current");
  const target = next || (oldGroup !== nextGroup ? nextGroup : null);
  if (target && session.stage === 2 && session.showTranscript && !paused) {
    const scroller = root.querySelector("#room-content");
    // Scroll only the reading pane; never steal document focus or move the whole page.
    scroller.scrollTop +=
      target.getBoundingClientRect().top -
      scroller.getBoundingClientRect().top -
      24;
  }
}
