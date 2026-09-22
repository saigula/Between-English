export function createCatalog(ctx) {
  const {
    esc,
    ic,
    btn,
    tag,
    method,
    unit,
    goal,
    skill,
    level,
    date,
    heading,
    empty,
    mascot,
    art,
    C,
    E,
    A,
    currentUnit,
  } = ctx;
  const METHOD_ORDER = [
    "reading",
    "intensive",
    "dialogue",
    "writing",
    "chunks",
    "grammar",
    "sound",
    "extensive",
    "shadow",
    "scan",
    "retell",
    "reason",
  ];
  function sampleNotice(u) {
    const x = E.materialStatus(u, ctx.state.profile, ctx.state.sessions);
    return x.note ? `<p class="sample-note">${esc(x.note)}</p>` : "";
  }
  function routeTeaser() {
    const r = C.routes.find((r) => r.id === ctx.state.routeId),
      p = r && E.routeProgress(r, ctx.state, C);
    return `<section class="route-teaser"><div><span class="eyebrow">ONE THING LEADS TO ANOTHER</span><h3>${r ? esc(r.name) : "把几次练习，连成一条小路。"}</h3><p class="quiet">${r ? `已走完 ${p.completed} / ${p.units.length} 份样本 · ${p.next ? "下一份：" + esc(p.next.title) : "路线样本已走完，可以复习或换一条。"}` : "旅行与工作，两条连续练习路线。按自己的节奏走。"}</p></div>${btn("查看学习路线 " + ic("arrow"), "routes", "secondary")}</section>`;
  }
  function routesPage() {
    return (
      heading(
        "LITTLE STEPS, CONNECTED",
        "一条小路，接着往前走。",
        "先理解和应用，再隔一段时间尝试新的情境。完成记录与学习能力分开。",
      ) +
      `<div class="routes-grid">${C.routes
        .map((route) => {
          const p = E.routeProgress(route, ctx.state, C);
          return `<section class="route-card"><div class="chips">${tag(goal(route.goal).name)}${tag("建议起点：" + level(route.level))}${ctx.state.routeId === route.id ? tag("当前路线", "sage") : ""}</div><h2>${route.name}</h2><p>${route.description}</p><p class="quiet">${route.entryRequirements}</p><div class="route-progress-label">已走完 ${p.completed} / ${p.units.length} 份材料</div><ol class="route-steps">${p.stages
            .map((stage, i) => {
              const u = stage.unit,
                kind = route.stages[i].kind,
                condition = stage.complete
                  ? "已走完"
                  : stage.missing.length
                    ? "建议先完成前序材料"
                    : kind === "transfer"
                      ? stage.familiar
                        ? "已接触 · 再次练习"
                        : stage.eligible
                          ? "可做新的间隔复查"
                          : "建议 " + date(stage.due) + " 后复查"
                      : "可以开始";
              return `<li><span class="route-number">${stage.complete ? ic("check") : i + 1}</span><div><span class="stage-label">${kind === "foundation" ? "理解起步" : kind === "application" ? "应用与表达" : "新情境复查"}</span><strong>${esc(u.title)}</strong><small>${level(u.level)} · ${u.minutes} 分钟 · ${condition}</small><details><summary>练习目标与衔接</summary><p class="quiet">${esc(u.objective)}</p>${u.prerequisites.length ? `<p class="quiet">建议先练：${u.prerequisites.map((id) => esc(unit(id).title)).join("、")}</p>` : ""}${btn(stage.complete ? "再次练习" : "打开这份材料", "start", "text-button", `data-id="${u.id}"`)}</details></div></li>`;
            })
            .join(
              "",
            )}</ol><p class="quiet">${route.note}</p><div class="actions">${btn(ctx.state.routeId === route.id ? "已选为当前路线" : "选这条路线", "select-route", ctx.state.routeId === route.id ? "secondary" : "primary", `data-id="${route.id}" ${ctx.state.routeId === route.id ? "disabled" : ""}`)}${p.next ? btn("开始下一份", "start", "text-button", `data-id="${p.next.id}"`) : btn("去复习表达", "review", "text-button")}</div></section>`;
        })
        .join("")}</div>`
    );
  }
  function home() {
    if (!ctx.state.profile)
      return `${ctx.state.active ? `<div class="resume-banner"><span>上次停在「${esc(currentUnit().title)}」</span>${btn("继续练习 " + ic("arrow"), "resume", "text-button")}</div>` : ""}<section class="hero"><div><span class="eyebrow">A WAY THAT FITS YOU</span><h1 tabindex="-1">学英语，<br>不止<em>一种走法。</em></h1><p>从你的基础和用途出发。听、说、读、写，<br>找到现在更适合的练习方式。</p><div class="actions">${btn("找到我的方法 " + ic("arrow"), "setup")}${btn("先看看全部方法", "methods", "text-button")}</div><p class="quiet" style="font-size:11px;margin-top:16px">3 步选择 · 随时调整 · 离线也能练</p></div>${art()}</section>${routeTeaser()}<section class="three-links">${[
        ["methods", "methods", "12 种学习方法", "不同能力，不同练法"],
        ["book", "library", "按用途找材料", "从真实需要进入"],
        ["target", "assessment-start", "先做一个小测试", "可选，不强制"],
      ]
        .map(
          ([i, a, t, p]) =>
            `<button class="entry" data-action="${a}"><span class="icon-box">${ic(i)}</span><span><h3>${t}</h3><p>${p}</p></span>${ic("arrow")}</button>`,
        )
        .join("")}</section>`;
    const plan = ctx.state.plan || E.recommend(ctx.state.profile, C),
      m = method(plan.main),
      route = C.routes.find((r) => r.id === ctx.state.routeId),
      routeNext = route && E.routeProgress(route, ctx.state, C).next,
      u = ctx.state.active
        ? currentUnit()
        : routeNext ||
          E.pickUnit(m.id, ctx.state.profile, ctx.state.sessions, C),
      due = ctx.state.cards.filter((c) => c.due <= Date.now()).length;
    return (
      heading(
        "YOUR LEARNING SPACE",
        "今天，先做好一小步。",
        `${esc(level(ctx.state.profile.level))} · ${esc(goal(ctx.state.profile.goal)?.name)} · 每次约 ${ctx.state.profile.minutes} 分钟`,
        btn("调整路线 " + ic("arrow"), "plan", "text-button"),
      ) +
      `<section class="daily-main"><div><div class="chips">${tag(ctx.state.active ? "继续上次练习" : "本次推荐", "sage")}${tag(method(u.method).name)}</div><h2>${esc(u.title)}</h2><p class="quiet">${esc(u.description)}</p>${!ctx.state.active ? sampleNotice(u) : ""}<div class="actions">${btn((ctx.state.active ? "继续学习" : "开始练习") + " " + ic("arrow"), ctx.state.active ? "resume" : "start", "primary", `data-id="${u.id}"`)}${btn("换一种方法", "methods", "text-button")}</div></div><div class="daily-symbol" aria-hidden="true">${mascot()}</div></section>
 ${routeTeaser()}<div class="daily-bottom"><section class="panel horizontal-card"><div class="icon-box amber">${ic("review")}</div><div><h3>${due ? `${due} 个表达，到了复查时间` : "把学过的，慢慢留下"}</h3><p class="quiet">${due ? "先回忆，再看答案。" : "待复习表达会出现在这里。"}</p></div>${btn("去复习 " + ic("arrow"), "review", "text-button")}</section><section class="panel horizontal-card"><div class="icon-box blue">${ic(method(plan.side).skill)}</div><div><h3>补充练法 · ${esc(method(plan.side).name)}</h3><p class="quiet">不必每天全做，按需尝试。</p></div>${btn("看看 " + ic("arrow"), "method", "text-button", `data-id="${plan.side}"`)}</section></div><p class="status-line">路线是一项可调整的建议，不是给学习者贴的固定标签。</p>`
    );
  }
  function methods() {
    const filtered = C.methods
      .slice()
      .sort((a, b) => METHOD_ORDER.indexOf(a.id) - METHOD_ORDER.indexOf(b.id))
      .filter(
        (m) =>
          (ctx.view.filter === "all" || m.skill === ctx.view.filter) &&
          (m.name + m.short).includes(ctx.view.search),
      );
    const per = 6,
      total = Math.ceil(filtered.length / per);
    ctx.view.pageIndex = Math.min(ctx.view.pageIndex, Math.max(0, total - 1));
    return (
      heading(
        "FIND YOUR WAY",
        "一种能力，不止一种练法。",
        "先选一个方向。打开方法后，再选择练习材料。",
      ) +
      `<div class="filters">${[["all", "全部方法"], ...C.skills.map((s) => [s.id, s.name])].map(([id, t]) => btn(t, "filter", "filter " + (ctx.view.filter === id ? "active" : ""), `data-value="${id}" aria-pressed="${ctx.view.filter === id}"`)).join("")}</div><div class="method-grid">${filtered
        .slice(ctx.view.pageIndex * per, (ctx.view.pageIndex + 1) * per)
        .map(
          (m) =>
            `<button class="method-card" data-action="method" data-id="${m.id}"><div class="method-top"><span class="icon-box ${m.skill === "writing" || m.skill === "vocabulary" ? "amber" : ""}">${ic(m.skill)}</span>${tag(skill(m.skill))}</div><h3>${esc(m.name)}</h3><p>${esc(m.short)}</p><div class="card-bottom"><span>约 ${m.minutes} 分钟 · ${m.steps.length} 个环节</span>${ic("arrow")}</div></button>`,
        )
        .join(
          "",
        )}</div>${pager(total)}<p class="status-line">12 种可操作的练法 · 材料为流程样本，尚非完整课程</p>`
    );
  }
  function pager(total) {
    return total > 1
      ? `<div class="pager">${btn(ic("back"), "prev-page", "", `aria-label="上一页" ${ctx.view.pageIndex === 0 ? "disabled" : ""}`)}<span>${ctx.view.pageIndex + 1} / ${total}</span>${btn(ic("arrow"), "next-page", "", `aria-label="下一页" ${ctx.view.pageIndex >= total - 1 ? "disabled" : ""}`)}</div>`
      : "";
  }
  function unitCard(u) {
    let complete = ctx.state.sessions.some(
      (x) => x.unitId === u.id && x.status === "completed",
    );
    return `<button class="unit-card" data-action="start" data-id="${u.id}"><div class="chips">${tag(goal(u.goal)?.name)}${tag(level(u.level))}${u.transfer ? tag("新情境复查", "amber") : ""}${complete ? tag("同题再练", "sage") : ""}</div><h3>${esc(u.title)}</h3><p>${esc(u.description)}</p><div class="card-bottom"><span>${method(u.method).name} · 约 ${u.minutes} 分钟</span>${ic("arrow")}</div></button>`;
  }
  function methodPage() {
    const m = method(ctx.view.methodId);
    let us = C.units.filter((u) => u.method === m.id);
    const per = 4,
      total = Math.ceil(us.length / per);
    ctx.view.pageIndex = Math.min(ctx.view.pageIndex, total - 1);
    return (
      btn(ic("back") + " 返回方法馆", "methods", "back-link") +
      `<section class="detail-hero"><div><span class="eyebrow">${m.en}</span><div class="chips">${tag(skill(m.skill), "sage")}${tag("约 " + m.minutes + " 分钟")}</div><h1 tabindex="-1">${m.name}</h1><p class="subtitle">${m.short}</p><div class="method-steps">${m.steps.map((t, i) => `<span><b>${String(i + 1).padStart(2, "0")}</b>${t}</span>`).join("")}</div></div><div class="detail-number" aria-hidden="true">${String(C.methods.indexOf(m) + 1).padStart(2, "0")}</div></section><div class="section-head"><h2>从一份练习开始</h2><span class="quiet">${us.length} 份示范材料</span></div><div class="unit-list">${us
        .slice(ctx.view.pageIndex * per, (ctx.view.pageIndex + 1) * per)
        .map(unitCard)
        .join(
          "",
        )}</div>${pager(total)}<details class="why"><summary>适合怎样的学习者？</summary><p>${esc(m.why)}</p><p>${esc(m.limit)}</p>${btn("设为我的主练法", "set-method", "text-button", `data-id="${m.id}"`)}</details>`
    );
  }
  function library() {
    let items = C.units
      .slice()
      .sort((a, b) => {
        const rank = (u) =>
          (u.origin === "retained-v02" ? 1000 : 0) +
          (Number(u.id.split("-").at(-1)) || 1) * 20 +
          METHOD_ORDER.indexOf(u.method);
        return rank(a) - rank(b);
      })
      .filter(
        (u) =>
          (ctx.view.goal === "all" || u.goal === ctx.view.goal) &&
          (ctx.view.level === "all" || u.level === Number(ctx.view.level)) &&
          (ctx.view.filter === "all" || u.method === ctx.view.filter) &&
          (u.title + u.description + method(u.method).name)
            .toLowerCase()
            .includes(ctx.view.search.toLowerCase()),
      );
    const per = 6,
      total = Math.ceil(items.length / per);
    ctx.view.pageIndex = Math.min(ctx.view.pageIndex, Math.max(0, total - 1));
    return (
      heading(
        "MATERIALS FOR REAL LIFE",
        "先找到你想用英语的地方。",
        "每份材料只连接一种明确的练习，不再全部导向精听。",
      ) +
      `<div class="filters">${[["all", "全部用途"], ...C.goals.map((g) => [g.id, g.name])].map(([id, t]) => btn(t, "goal-filter", "filter " + (ctx.view.goal === id ? "active" : ""), `data-value="${id}" aria-pressed="${ctx.view.goal === id}"`)).join("")}</div><div class="toolbar"><label>基础<select data-change="level-filter"><option value="all">不限</option>${C.levels.map((l) => `<option value="${l.id}" ${String(l.id) === ctx.view.level ? "selected" : ""}>${l.name}</option>`).join("")}</select></label><label>方法<select data-change="method-filter"><option value="all">不限</option>${C.methods.map((m) => `<option value="${m.id}" ${m.id === ctx.view.filter ? "selected" : ""}>${m.name}</option>`).join("")}</select></label><div class="search-field">${ic("search")}<input type="text" value="${esc(ctx.view.search)}" data-input="search" placeholder="搜索材料或方法" aria-label="搜索材料或方法"></div></div><div class="unit-list">${items
        .slice(ctx.view.pageIndex * per, (ctx.view.pageIndex + 1) * per)
        .map(unitCard)
        .join(
          "",
        )}</div>${items.length ? "" : empty("暂时没有这组材料", "换一个筛选组合。未提供的课程不会被伪装成已覆盖。")}${pager(total)}<p class="status-line">42 份流程材料；复杂度为内部标签，不对应考试分数。</p>`
    );
  }
  return {
    sampleNotice,
    routeTeaser,
    routesPage,
    home,
    methods,
    pager,
    unitCard,
    methodPage,
    library,
  };
}
