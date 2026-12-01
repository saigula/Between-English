import { esc, icon, pad, time, routeLink, action } from "../../shared/ui.js";

function emptyNote(symbol, title, detail, link = "") {
  return `<div class="glass-soft notebook-empty">
    <span class="notebook-empty-icon">${icon(symbol)}</span>
    <h3>${title}</h3><p class="muted">${detail}</p>${link}
  </div>`;
}

export function notebookView({
  catalog,
  state,
  route,
  english,
  dictionary = {},
  practice = [],
}) {
  const view = route.view === "attempts" ? "notes" : route.view || "marks";
  const allMarks = catalog.flatMap((c) =>
    (state.sessions[c.id]?.marks || []).map((m, idx) => ({
      chapter: c,
      mark: m,
      index: idx,
    })),
  );
  const words = state.wordContexts || [];
  const legacy = state.words || [];
  const notes = catalog.filter((c) => state.sessions[c.id]?.note?.trim());
  const attempts = catalog.flatMap((c) =>
    Object.entries(state.sessions[c.id]?.drafts || {})
      .filter(([, d]) => d.first !== null)
      .map(([p, d]) => ({ c, p: Number(p), d })),
  );

  const tabs = [
    ["marks", "标疑难句", allMarks.length],
    [
      "words",
      "生词本",
      words.length + legacy.length + (state.retired?.wordContexts?.length || 0),
    ],
    ["clips", "摘录与造句", state.clips.length + practice.length],
    ["notes", "手记与历史", notes.length + attempts.length],
  ];

  let body = "";
  if (view === "marks") {
    body = allMarks.length
      ? `<div class="review-banner" style="margin-bottom:12px;">
          <div>
            <strong>难句连播磨耳电台 · 共 ${allMarks.length} 处</strong>
            <p class="fine" style="margin:2px 0 0;">把「纯听」和「精读」里随手标下的难点集中回听，也可以回到本篇查看要点。</p>
          </div>
          ${action("play-marked-radio", "▶ 连续听第一处难句", "", "pill-btn primary")}
        </div>
        <div class="notebook-grid">
          ${allMarks
            .map(({ chapter: c, mark: m, index }) => {
              const snippet =
                m.paragraph !== null && c.paragraphs?.[m.paragraph]
                  ? c.paragraphs[m.paragraph].slice(0, 140)
                  : "";
              return `<article class="note-card glass-soft">
                <div class="article-meta">
                  <span>${esc(c.titleZh)}</span>
                  <span class="mono">· ${time(m.start)}—${time(m.end)}</span>
                </div>
                ${snippet ? `<p class="en-serif" lang="en" style="margin:4px 0;font-size:15px;">${esc(snippet)}${c.paragraphs[m.paragraph].length > 140 ? "…" : ""}</p>` : ""}
                <div class="article-actions">
                  ${action("review-range", "▶ 回听这段", `data-chapter="${c.id}" data-start="${m.start}" data-end="${m.end}"`, "pill-btn soft")}
                  ${routeLink(`study/${c.id}?tab=read${m.paragraph !== null ? `&paragraph=${m.paragraph}` : ""}`, "查看要点", "pill-btn primary")}
                  ${action("remove-mark-global", "取消标疑", `data-chapter="${c.id}" data-index="${index}"`, "pill-btn soft")}
                </div>
              </article>`;
            })
            .join("")}
        </div>`
      : emptyNote(
          "bookmark",
          "还没有标疑的句子",
          "在「纯听」或「精读」点「标疑」，这里就能集中回听。",
          routeLink("library", "去选一篇开始听", "pill-btn primary"),
        );
  } else if (view === "words") {
    body =
      words.length || legacy.length
        ? `<div class="notebook-grid">
            ${words
              .map((x) => {
                const c = catalog.find((item) => item.id === x.chapter);
                if (!c) return "";
                const entry = Object.hasOwn(dictionary, x.word)
                  ? dictionary[x.word]
                  : null;
                return `<article class="note-card glass-soft">
                  <div class="article-meta">
                    <span>${esc(c.titleZh)} · 段落 ${pad(x.paragraph + 1)}</span>
                  </div>
                  <h3 class="en-serif" lang="en" style="margin:0;font-size:19px;">${esc(x.word)}</h3>
                  <p style="margin:0;font-size:13px;color:var(--accent);">${x.meaning ? `${x.partOfSpeech ? `${esc(x.partOfSpeech)} · ` : ""}${esc(x.meaning)}` : "未选义项"}</p>
                  <blockquote class="en-serif" lang="en" style="margin:4px 0;padding-left:10px;border-left:2px solid var(--accent);font-size:14px;">${english(x.sourceQuote, { chapter: c, paragraph: x.paragraph })}</blockquote>
                  ${
                    entry?.senses?.length
                      ? `<details><summary class="fine" style="cursor:pointer;">离线词典完整义项</summary><p class="fine" style="white-space:pre-line;">${esc(entry.senses.join("\n"))}</p></details>`
                      : ""
                  }
                  <div class="article-actions">
                    ${action("review-range", "▶ 回听原段", `data-chapter="${c.id}" data-paragraph="${x.paragraph}"`, "pill-btn soft")}
                    ${routeLink(`study/${c.id}?tab=read&paragraph=${x.paragraph}`, "回到原文 ↗", "pill-btn")}
                  </div>
                </article>`;
              })
              .join("")}
            ${legacy
              .map((word) => {
                const entry = Object.hasOwn(dictionary, word)
                  ? dictionary[word]
                  : null;
                return `<article class="note-card glass-soft">
                  <h3 class="en-serif" lang="en" style="margin:0;">${esc(word)}</h3>
                  <p class="fine">历史生词：当时未记录来源句</p>
                  ${entry?.senses?.length ? `<p class="fine">${esc(entry.senses.slice(0, 2).join("；"))}</p>` : ""}
                </article>`;
              })
              .join("")}
          </div>`
        : emptyNote(
            "book",
            "生词本还是空的",
            "在「精学」页轻点英文单词，就能查看语境释义并收进这里。",
            routeLink("library", "选一篇文章", "pill-btn primary"),
          );
  } else if (view === "clips") {
    body =
      state.clips.length || practice.length
        ? `<div class="notebook-grid">
            ${practice
              .map((item) => {
                const c = catalog.find((x) => x.id === item.chapter);
                return `<article class="note-card glass-soft">
                  <div class="article-meta">
                    <span class="eyebrow">自造迁移句</span>
                    <span>${esc(c?.titleZh || item.chapter)}</span>
                  </div>
                  <p class="en-serif" lang="en" style="margin:2px 0;font-size:15px;">${esc(item.text)}</p>
                  ${item.pattern ? `<span class="fine">句型：${esc(item.pattern)}</span>` : ""}
                  <div class="article-actions">
                    ${c ? routeLink(`study/${c.id}?tab=transfer`, "继续练这个句型 ↗", "pill-btn soft") : ""}
                    ${action("remove-custom-sentence", "删除", `data-id="${esc(item.id)}"`, "pill-btn soft")}
                  </div>
                </article>`;
              })
              .join("")}
            ${state.clips
              .map((x) => {
                const c = catalog.find((item) => item.id === x.chapter);
                if (!c) return "";
                return `<article class="note-card glass-soft">
                  <div class="article-meta">
                    <span class="eyebrow">原文摘录</span>
                    <span>${esc(c.titleZh)} · 段落 ${pad(x.paragraph + 1)}</span>
                  </div>
                  <p class="en-serif" lang="en" style="margin:2px 0;font-size:14px;">${english(c.paragraphs[x.paragraph], { chapter: c, paragraph: x.paragraph })}</p>
                  <div class="article-actions">
                    ${action("review-range", "▶ 回听原段", `data-chapter="${c.id}" data-paragraph="${x.paragraph}"`, "pill-btn soft")}
                    ${routeLink(`study/${c.id}?tab=read&paragraph=${x.paragraph}`, "去精学 ↗", "pill-btn")}
                    ${action("remove-clip", "移除", `data-chapter="${c.id}" data-paragraph="${x.paragraph}"`, "pill-btn soft")}
                  </div>
                </article>`;
              })
              .join("")}
          </div>`
        : emptyNote(
            "pen",
            "还没有摘录与自造句",
            "在「精学 → 应用」保存的造句会收在这里。",
            routeLink("library", "去选篇", "pill-btn primary"),
          );
  } else {
    body =
      notes.length || attempts.length
        ? `<div class="notebook-grid">
            ${notes
              .map(
                (c) => `<article class="note-card glass-soft">
                  <div class="article-meta"><span>篇目手记 · ${esc(c.titleZh)}</span></div>
                  <p style="margin:2px 0;white-space:pre-wrap;">${esc(state.sessions[c.id].note)}</p>
                  <div class="article-actions">
                    ${routeLink(`study/${c.id}?tab=notes`, "继续编辑 ↗", "pill-btn soft")}
                  </div>
                </article>`,
              )
              .join("")}
            ${attempts
              .map(
                ({ c, p, d }) => `<article class="note-card glass-soft">
                  <div class="article-meta"><span>保留的首次尝试 · ${esc(c.titleZh)} · 段落 ${p + 1}</span></div>
                  <p class="en-serif" lang="en" style="margin:2px 0;white-space:pre-wrap;">${esc(d.first)}</p>

                </article>`,
              )
              .join("")}
          </div>`
        : emptyNote(
            "notebook",
            "还没有手记记录",
            "在精学页写下并保存的篇目笔记会显示在这里。",
          );
  }

  const archivedWords = state.retired?.wordContexts || [];
  const archivedAttempts = Object.entries(
    state.retired?.sessions || {},
  ).flatMap(([id, session]) =>
    Object.values(session?.drafts || {})
      .filter((draft) => typeof draft?.first === "string")
      .map((draft) => ({
        title: catalog.find((c) => c.id === id)?.titleZh || id,
        text: draft.first,
      })),
  );
  if (view === "words" && archivedWords.length)
    body += `<details class="lesson-disclosure lesson-card"><summary>旧版生词 · ${archivedWords.length} 条</summary>
      <dl class="expression-list">${archivedWords
        .filter((word) => word?.word)
        .map(
          (word) =>
            `<div><dt class="en-serif">${esc(word.word)}</dt><dd>${esc(word.meaning || "待选词义")}</dd><dd lang="en">${esc(word.sourceQuote || "")}</dd></div>`,
        )
        .join("")}</dl>
    </details>`;
  if (view === "notes" && archivedAttempts.length)
    body += `<details class="lesson-disclosure lesson-card"><summary>旧版背诵记录 · ${archivedAttempts.length} 条</summary>
      ${archivedAttempts.map((item) => `<div><strong>${esc(item.title)}</strong><p>${esc(item.text)}</p></div>`).join("")}
    </details>`;

  return `<div class="library-view notebook-view">
    <section class="catalog-panel glass">
      <div class="section-bar">
        <div>
          <h1 tabindex="-1">笔记本</h1>
        </div>
        ${action("export-notes", "导出完整备份 ↓", "", "pill-btn soft")}
      </div>
      <nav class="notebook-tabs" aria-label="笔记分类">
        ${tabs
          .map(
            ([id, label, count]) =>
              `<a class="board-pill" href="#/notebook?view=${id}" aria-current="${view === id ? "page" : "false"}">${label} · <span class="mono">${count}</span></a>`,
          )
          .join("")}
      </nav>
      ${body}
    </section>
  </div>`;
}
