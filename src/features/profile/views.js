export function createProfile(ctx) {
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
    C,
    E,
    save,
    sampleNotice,
    home,
    download,
  } = ctx;
  function setup() {
    ctx.view.draft = ctx.view.draft || {
      ...(ctx.state.profile || {
        level: null,
        goal: null,
        focus: "balanced",
        minutes: 15,
      }),
    };
    let d = ctx.view.draft,
      i = ctx.view.profileStep;
    let body = "";
    if (i === 0)
      body = `<div class="select-grid">${C.levels.map((l) => `<button class="selection ${d.level === l.id ? "selected" : ""}" data-action="profile-level" data-value="${l.id}" aria-pressed="${d.level === l.id}"><span><h3>${l.name}</h3><p>${l.desc}</p></span><span class="radio-dot"></span></button>`).join("")}</div>`;
    if (i === 1)
      body = `<div class="select-grid goals">${C.goals.map((g) => `<button class="selection ${d.goal === g.id ? "selected" : ""}" data-action="profile-goal" data-value="${g.id}" aria-pressed="${d.goal === g.id}"><span class="icon-box">${ic(g.icon)}</span><span><h3>${g.name}</h3><p>${g.desc}</p></span><span class="radio-dot"></span></button>`).join("")}</div>`;
    if (i === 2)
      body = `<div class="select-grid focuses">${[{ id: "balanced", name: "暂不偏重，均衡安排" }, ...C.skills].map((f) => `<button class="selection ${d.focus === f.id ? "selected" : ""}" data-action="profile-focus" data-value="${f.id}" aria-pressed="${d.focus === f.id}"><h3>${f.name}</h3><span class="radio-dot"></span></button>`).join("")}</div><span class="small-label">每次大概留多少时间？</span><div class="time-options">${[5, 10, 15, 25].map((n) => btn(n + " 分钟", "profile-time", "time-option " + (d.minutes === n ? "selected" : ""), `data-value="${n}" aria-pressed="${d.minutes === n}"`)).join("")}</div>`;
    return `<div class="wizard"><div class="step-dots" aria-label="第 ${i + 1} 步，共 3 步">${[0, 1, 2].map((n) => `<span class="${n <= i ? "on" : ""}"></span>`).join("")}</div><div class="wizard-head"><span class="eyebrow">STEP ${i + 1} OF 3</span><h1 tabindex="-1">${["现在的你，在哪个起点？", "你主要想用英语做什么？", "这段时间，先练哪一项？"][i]}</h1><p class="subtitle">${["选最接近的一项即可，不需要填写过去的考试成绩。", "先选一个主要用途。之后随时可以更换。", "这是当前意愿，不是固定的“学习类型”。"][i]}</p></div>${body}<div class="wizard-footer">${btn(i ? "上一步" : "暂不设置", i ? "profile-prev" : "home", "text-button")}${btn(i === 2 ? "查看推荐 " + ic("arrow") : "下一步 " + ic("arrow"), "profile-next", "primary", `${(i === 0 && d.level === null) || (i === 1 && !d.goal) ? "disabled" : ""}`)}</div></div>`;
  }
  function planPage() {
    if (!ctx.state.profile) return setup();
    const candidate =
        ctx.view.candidate ||
        ctx.state.plan ||
        E.recommend(ctx.state.profile, C),
      a = method(candidate.main),
      b = method(candidate.side);
    return `<div class="wizard">${heading("YOUR STARTING PLAN", "先一主一辅，不必全部都练。", `${level(ctx.state.profile.level)} · ${goal(ctx.state.profile.goal)?.name} · ${ctx.state.profile.minutes} 分钟`)}<div class="suggestions"><section class="panel main">${tag("主练法", "sage")}<div class="icon-box">${ic(a.skill)}</div><h2>${a.name}</h2><p>${a.short}</p><details class="why"><summary>为什么推荐</summary><p>${candidate.reasons.map(esc).join("；")}。这是规则建议，可以覆盖。</p></details>${sampleNotice(E.pickUnit(a.id, ctx.state.profile, ctx.state.sessions, C))}</section><section class="panel">${tag("补充练法")}<div class="icon-box amber">${ic(b.skill)}</div><h2>${b.name}</h2><p>${b.short}</p>${sampleNotice(E.pickUnit(b.id, ctx.state.profile, ctx.state.sessions, C))}<div class="why">有余力或想换个角度时再练。</div></section></div><div class="actions">${btn("采用这条路线 " + ic("arrow"), "apply-plan")}${btn("自己去选方法", "methods", "text-button")}</div><details class="why"><summary>还想多了解自己的起点？</summary><p>可做 12 题短测。它只留下听辨、阅读和结构的当次样本，不替代正式测评，也不测口语发音。</p>${btn(ctx.state.assessment ? "继续短测" : "开始短测", "assessment-start", "text-button")}</details></div>`;
  }
  function profilePage() {
    const p = ctx.state.profile;
    return (
      heading(
        "MY SPACE",
        "让这条路，适合现在的你。",
        "档案与数据管理放在这里，不占用学习页面。",
      ) +
      `<div class="profile-grid"><section class="panel profile-summary"><div class="section-head"><h2>基础与用途</h2>${btn(p ? "修改" : "设置", "setup", "text-button")}</div>${
        p
          ? [
              ["当前基础（自述）", level(p.level)],
              ["主要用途", goal(p.goal)?.name],
              [
                "优先练习",
                p.focus === "balanced" ? "均衡安排" : skill(p.focus),
              ],
              ["每次时间", p.minutes + " 分钟"],
            ]
              .map(
                ([k, v]) =>
                  `<div class="definition"><span>${k}</span><strong>${v}</strong></div>`,
              )
              .join("")
          : `<p class="quiet">用三个简短步骤，得到一条暂拟路线。不需要个人身份、证书或联系方式。</p>`
      }<div class="actions">${btn(ctx.state.assessment ? "继续短测" : "做起点短测", "assessment-start", "secondary")}</div></section><section class="panel"><h2>我的学习数据</h2><p class="subtitle">只保存在浏览器，不上传。换设备前请导出。</p><p class="quiet">当前记录 ${(new TextEncoder().encode(JSON.stringify(ctx.state)).length / 1024).toFixed(0)} KB · ${ctx.state.lastExportAt ? "最近导出：" + date(ctx.state.lastExportAt) : "还没有导出过备份"}</p><div class="settings-actions">${btn(ic("download") + " 导出进度与反馈", "export", "secondary")}${btn(ic("upload") + " 导入 0.3 存档", "import", "secondary")}${btn("写下这次测试的意见", "feedback", "text-button")}</div><details class="why"><summary>清空本版本记录</summary><p>不会删除其他版本的记录。建议先导出。</p>${btn("清空 0.3 数据", "reset", "danger")}</details></section></div><details class="why"><summary>关于这个版本与使用边界</summary><p>${C.methods.length} 种独立练法，${C.units.length} 份练习单元；不是覆盖所有年龄和考试的完整课程。音频为离线合成样音。没有实时 AI、录音、自动口语评分、账号、支付或云同步。正式内容仍需语言与录音审校。</p><p>移动 HTML 文件或更换浏览器可能导致本地存档不再可见；导出 JSON 是当前的跨设备办法。</p>${btn("完整版本说明", "about", "text-button")}</details>`
    );
  }

  return { setup, planPage, profilePage };
}
