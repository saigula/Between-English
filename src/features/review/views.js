export function createReview(ctx) {
  const {
    esc,
    ic,
    btn,
    tag,
    method,
    unit,
    date,
    heading,
    empty,
    C,
    E,
    sampleNotice,
    home,
    pager,
  } = ctx;
  function reviewPage() {
    const pendingSteps = E.pendingSteps(ctx.state, C);
    const count =
        ctx.view.tab === "history"
          ? ctx.state.sessions.length
          : ctx.view.tab === "pending"
            ? pendingSteps.length
            : ctx.state.cards.length,
      per = 8,
      total = Math.ceil(count / per);
    ctx.view.pageIndex = Math.min(ctx.view.pageIndex, Math.max(0, total - 1));
    const due = ctx.state.cards.filter((c) => c.due <= Date.now()),
      pending = ctx.state.cards.filter((c) => c.due > Date.now());
    let content = "";
    if (ctx.view.tab === "review")
      content = ctx.state.cards.length
        ? `<section class="panel"><div class="section-head"><h2>${due.length ? `先回忆 ${due.length} 个表达` : "今天没有到期表达"}</h2>${tag(`${ctx.state.cards.length} 个表达`)}</div><p class="quiet" style="margin-bottom:23px">提前练习也可以，但不会计作充分间隔后的复查。</p>${[
            ...due,
            ...pending,
          ]
            .slice(ctx.view.pageIndex * per, (ctx.view.pageIndex + 1) * per)
            .map(
              (c) =>
                `<div class="list-row"><div class="row-copy"><h3>${esc(c.cue)}</h3><p>${esc(unit(c.unitId)?.title)} · ${c.due <= Date.now() ? "已到复查时间" : "下次 " + date(c.due)}</p></div>${btn(c.due <= Date.now() ? "开始复查" : "提前练习", "review-card", "secondary", `data-id="${c.id}"`)}</div>`,
            )
            .join("")}</section>`
        : empty(
            "还没有待复习的表达",
            "完成词块提取、结构对比或精听精背后，目标表达会进入这里。",
            btn("看看词块提取", "method", "primary", 'data-id="chunks"'),
          );
    if (ctx.view.tab === "adjust") {
      const last = ctx.state.assessments.at(-1),
        cand = E.recommend(ctx.state.profile, C, last);
      content = `<section class="panel"><div class="section-head"><h2>方法可以随着你改变</h2>${tag(`${ctx.state.sessions.length} 次练习`)}</div><p class="quiet">完成 ${ctx.state.sessions.filter((s) => s.status === "completed").length >= 3 ? "了" : "满"} 3 次练习后，可以回看体验；约一周后可用新卷补一份样本。完成数量本身不会触发升级。</p><div class="actions">${btn(ctx.state.assessment ? "继续短测" : "做一份短测", "assessment-start")}${ctx.state.profile ? btn("重新生成建议", "reconsider", "secondary") : btn("先选基础与用途", "setup", "secondary")}</div><details class="why"><summary>推荐依据与边界</summary><p>优先考虑基础、用途、想练的能力和时间；短测样本充分时，再参考特定题型困难。自述不等于实测。新卷未做难度等值，分数变化不直接称为进步。没有客观口语与开放写作评分。</p></details></section>`;
      if (last)
        content += `<section class="panel" style="margin-top:18px"><div class="section-head"><h3>最近一次短测 · ${date(last.endedAt)}</h3>${btn("查看样本", "assessment-report", "text-button", `data-id="${last.id}"`)}</div><p class="quiet">${last.familiar ? "已见卷复查，不视为陌生题证据。" : "本次使用未做过的卷，但不代表与前卷等难。"}</p></section>`;
    }
    if (ctx.view.tab === "history")
      content = ctx.state.sessions.length
        ? `<section class="panel">${ctx.state.sessions
            .slice()
            .reverse()
            .slice(ctx.view.pageIndex * per, (ctx.view.pageIndex + 1) * per)
            .map(
              (s) =>
                `<div class="list-row"><div class="row-copy"><h3>${esc(unit(s.unitId)?.title)}</h3><p>${method(s.method).name} · ${date(s.updatedAt)} · ${s.status === "completed" ? "已走完练习" : s.status === "revisited" ? "步骤回访" : "暂停记录"}</p></div>${btn("查看", "session-report", "secondary", `data-id="${s.id}"`)}</div>`,
            )
            .join("")}</section>`
        : empty(
            "这里会保存实际发生的练习",
            "不预填进度，也不把走完流程当成掌握英语。",
            btn("选一种练法", "methods"),
          );
    if (ctx.view.tab === "pending")
      content = pendingSteps.length
        ? `<section class="panel">${pendingSteps
            .slice(ctx.view.pageIndex * per, (ctx.view.pageIndex + 1) * per)
            .map(
              (x) =>
                `<div class="list-row"><div class="row-copy"><h3>${esc(x.title)}</h3><p>${esc(unit(x.unitId).title)} · 回访单独保存，保留首次记录</p></div>${btn("继续这一步", "repair-step", "secondary", `data-id="${x.sessionId}" data-step="${x.stepId}"`)}</div>`,
            )
            .join("")}</section>`
        : empty(
            "暂时没有待练步骤",
            "跳过或最后一次未答对的步骤会留在这里。",
            btn("选择材料", "library"),
          );
    return (
      heading(
        "RETURN & REFLECT",
        "回来看一看，再往前一步。",
        "复习表达、调整路线和查看记录，分别放在这里。",
      ) +
      `<div class="review-tabs">${[
        ["review", "表达复习"],
        ["adjust", "方法调整"],
        ["history", "学习记录"],
        [
          "pending",
          `待练步骤${pendingSteps.length ? " · " + pendingSteps.length : ""}`,
        ],
      ]
        .map(([id, t]) =>
          btn(
            t,
            "review-tab",
            ctx.view.tab === id ? "active" : "",
            `data-value="${id}"`,
          ),
        )
        .join(
          "",
        )}</div>${content}${ctx.view.tab !== "adjust" ? pager(total) : ""}`
    );
  }
  function resultPage() {
    const session = ctx.view.result || ctx.state.sessions.at(-1);
    if (!session)
      return empty(
        "还没有练习记录",
        "先完成一份练习。",
        btn("选择方法", "methods"),
      );
    const u = unit(session.unitId),
      x = E.summarize(session, C),
      advice = E.sessionAdvice(session, ctx.state, C),
      route = C.routes.find((r) => r.id === ctx.state.routeId),
      next =
        (route && E.routeProgress(route, ctx.state, C).next) ||
        E.pickUnit(session.method, ctx.state.profile, ctx.state.sessions, C);
    const label =
      session.status === "paused"
        ? "这份练习，等你继续。"
        : "这一小步，已经留下。";
    return `<section class="result"><div class="result-hero"><div class="icon-box">${ic("check")}</div><span class="eyebrow">YOUR NEXT SMALL STEP</span><h1 tabindex="-1">${label}</h1><p class="subtitle">${esc(u.title)} · ${session.repairStepId ? "单步回访" : method(u.method).name}</p></div><section class="panel"><div class="metric-row"><div class="metric"><strong>${x.total ? x.correct + "/" + x.total : "—"}</strong><span>本次标准题首次命中</span></div><div class="metric"><strong>${x.outputs}</strong><span>保存的表达作品</span></div><div class="metric"><strong>${x.skips}</strong><span>原样保留的跳过</span></div></div><p class="quiet">这是本次任务记录，走完流程不等于掌握。${session.contentRevision !== (u.contentRevision || 1) ? "材料已更新；旧答案保留，结果按当前题目复核。" : ""}</p>${session.status === "paused" ? `<div class="actions">${btn("继续这份暂停练习", "resume-saved", "primary", `data-id="${session.id}"`)}</div>` : ""}</section>
    ${advice.transfer ? `<section class="panel next-steps"><h2>这份新情境的记录条件</h2><p>${advice.transfer.familiar ? "已接触材料的再次练习。" : advice.transfer.independent ? "满足所设间隔，且本次未使用提示、未跳过；只代表这份材料的样本。" : "本次存在提前练习、先修缺失或帮助／跳过条件，不记作延迟独立样本。"}</p><p class="quiet">本地时间和自述不能用于考试取证，也不能据此推断整体能力提升。</p></section>` : ""}
    ${advice.items.length ? `<section class="panel next-steps"><h2>从具体卡点，再试一次。</h2>${advice.items.map((item) => `<div class="advice-item"><div><h3>${esc(item.title)}</h3><p>${esc(item.note)}</p><details><summary>看看这一题的思路</summary><p>${esc(item.tip)}</p></details></div>${btn("回到这一步", "repair-step", "secondary", `data-id="${session.id}" data-step="${item.stepId}"`)}</div>`).join("")}</section>` : ""}
    ${advice.works.length ? `<section class="panel next-steps"><h2>你的作品，可以继续修改。</h2>${advice.works.map((w) => `<div class="advice-item"><div><h3>${esc(w.title)}</h3><p class="quiet">自查 ${w.checks}/${w.total} 项 · 不作为机器评分${w.oral ? " · 已自行记录口头练习" : ""}</p><details><summary>回看作品</summary><div class="session-output">${esc(w.text || "本次只记录了口头练习，没有文字稿。")}</div></details></div>${btn("继续修订", "repair-step", "secondary", `data-id="${session.id}" data-step="${w.stepId}"`)}</div>`).join("")}</section>` : ""}
    ${advice.nextDue ? `<section class="panel next-steps"><h2>下次复习：${date(advice.nextDue)}</h2><p class="quiet">先回忆目标表达，再核对。提前练习仍可进行，但会推迟独立复查的间隔。</p>${btn("查看复习安排", "review", "text-button")}</section>` : ""}
    <details class="panel next-steps"><summary>查看原始作品与首次记录</summary>${u.steps
      .map((st) => {
        const r = session.records[st.id];
        if (!r) return "";
        return `<h3>${esc(st.title)}</h3>${r.firstText ? `<p class="quiet">首次保存的表达</p><div class="session-output">${esc(r.firstText)}</div>` : ""}${r.text ? `<p class="quiet">本次最后保存</p><div class="session-output">${esc(r.text)}</div>` : ""}${r.attempts.length ? `<p class="quiet">首次：${esc(Array.isArray(r.attempts[0].value) ? r.attempts[0].value.join(" → ") : typeof r.attempts[0].value === "number" ? (st.options || st.sentences)[r.attempts[0].value] : r.attempts[0].value)} · 尝试 ${r.attempts.length} 次</p>` : ""}`;
      })
      .join("")}</details>
    ${next ? sampleNotice(next) : ""}<div class="actions">${btn("返回今日", "home")}${next ? btn(E.materialStatus(next, ctx.state.profile, ctx.state.sessions).repeated ? "同题再练" : "下一份练习", "start", "secondary", `data-id="${next.id}"`) : ""}${btn("查看路线", "routes", "text-button")}</div></section>`;
  }
  function reviewCardPage() {
    const ctx = ctx.view.review,
      c = ctx.state.cards.find((c) => c.id === ctx?.id);
    if (!c)
      return empty(
        "没有这张复习卡",
        "回到复习列表再选择。",
        btn("返回", "review"),
      );
    return `<div class="wizard compact">${btn(ic("back") + " 返回复习", "review", "back-link")}${heading("RETRIEVE BEFORE YOU LOOK", "先试着想起，再核对。", ctx.early ? "这是提前练习，不计正式延迟保持。" : "现在到了计划复查时间。")}<section class="work-area"><p class="prompt">${esc(c.cue)}</p><textarea data-input="review-answer" aria-label="复习表达" placeholder="写出上次练习的目标表达。">${esc(ctx.text || "")}</textarea><div class="small-actions">${btn("核对并保存", "review-submit", "primary", `${ctx.result ? "disabled" : ""}`)}${btn("先看答案", "review-reveal", "text-button", `${ctx.result ? "disabled" : ""}`)}</div>${ctx.help ? `<div class="feedback review"><span class="tiny">已查看答案，本次标为辅助。</span><div class="answer">${esc(c.target)}</div></div>` : ""}${ctx.result ? `<div class="feedback ${ctx.result.ok ? "" : "review"}" role="status"><strong>${ctx.result.ok ? "目标形式相符" : "这次还需要复习"}</strong><div class="answer">${esc(c.target)}</div><p>${ctx.result.eligible ? "已按本次结果安排下次复查。" : "这是提前、近期接触或有提示的练习，不计充分间隔后的独立保持。"}</p></div>` : ""}</section></div>`;
  }
  return { reviewPage, resultPage, reviewCardPage };
}
