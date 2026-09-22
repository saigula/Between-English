export function createAssessment(ctx) {
  const {
    esc,
    ic,
    btn,
    date,
    brand,
    heading,
    empty,
    C,
    E,
    A,
    save,
    navigate,
    render,
    shell,
    home,
    audioWidget,
    helpText,
    Player,
  } = ctx;
  function assessment() {
    const run = ctx.state.assessment;
    if (!run) {
      ctx.view.page = "home";
      return shell(home());
    }
    const f = C.forms.find((x) => x.id === run.formId),
      item = f.items[run.index];
    return `<header class="practice-header">${brand()}<span class="practice-label">起点与复查 · ${f.id} 卷${run.familiar ? "（已见）" : ""}</span>${btn("暂停短测", "assessment-pause", "text-button")}</header><main class="practice"><div class="practice-top"><h2>任务短测 · 不是等级认证</h2><span class="quiet">${run.index + 1} / ${f.items.length}</span></div><div class="step-progress">${f.items.map((_, n) => `<span class="${n < run.index ? "done" : n === run.index ? "current" : ""}"></span>`).join("")}</div><div class="lesson-title"><span class="eyebrow">ONE SAMPLE AT A TIME</span><h1 tabindex="-1">${{ listening: "先听，再判断", reading: "读文，抓住意思", structure: "分清结构与词义", recall: "有提示的句子复现" }[item.dimension]}</h1></div><section class="work-area">${item.dimension === "listening" ? audioWidget(item.id) : item.stimulus ? `<div class="passage">${esc(item.stimulus)}</div>` : ""}<p class="prompt">${esc(item.prompt)}</p>${item.type === "choice" ? `<div class="option-list">${item.options.map((t, i) => btn(`<span class="letter">${String.fromCharCode(65 + i)}</span><span>${esc(t)}</span>`, "assess-choose", "option " + (ctx.view.assessmentChoice === i ? "selected" : ""), `data-value="${i}" aria-pressed="${ctx.view.assessmentChoice === i}"`)).join("")}</div>` : `<textarea data-input="assessment-answer" aria-label="短测回答" placeholder="只核对指定句型，不评分自由写作。">${esc(ctx.view.assessmentText)}</textarea>`}${item.dimension === "listening" ? helpText(item.stimulus) : ""}</section><div class="small-actions">${btn("不会 / 暂不测这题", "assess-skip", "text-button")}</div></main><footer class="practice-footer"><div><span class="foot-note">先保留真实起点，本卷结束前不显示答案。</span>${btn(run.index === f.items.length - 1 ? "查看当次样本" : "保存并继续 " + ic("arrow"), "assess-next", "primary", `${item.type === "choice" ? (ctx.view.assessmentChoice === null ? "disabled" : "") : !ctx.view.assessmentText.trim() ? "disabled" : ""}`)}</div></footer>`;
  }
  function assessmentReport() {
    const run = ctx.view.report || ctx.state.assessments.at(-1);
    if (!run)
      return empty(
        "还没有短测样本",
        "可先按自己的基础与用途选择路线。",
        btn("开始短测", "assessment-start"),
      );
    const st = E.assessmentStats(run, C);
    return `<div class="wizard">${heading("YOUR CURRENT SAMPLES", "先看样本，不急着贴等级。", `${date(run.endedAt)} · ${run.formId} 卷 · ${run.familiar ? "已见题复查" : "本应用内首次接触"}`)}<section class="panel report-bars">${[
      ["listening", "听辨理解"],
      ["reading", "阅读理解"],
      ["structure", "词义与结构"],
      ["recall", "提示句子复现"],
    ]
      .map(([id, t]) => {
        const v = st[id];
        return `<div class="report-item"><div class="head"><strong>${t}</strong><span>${v.ratio === null ? "有效样本不足" : `${v.k} / ${v.n} 命中`}</span></div><div class="bar"><i style="width:${v.ratio === null ? 0 : v.ratio * 100}%"></i></div><small>${id === "listening" ? `完整原速且未转文字才纳入；${v.assisted} 题转为辅助或条件不足。` : id === "recall" ? "这不是开放写作、口语或发音评分。" : "只代表本卷题目，不是整体能力分数。"}</small></div>`;
      })
      .join(
        "",
      )}</section><div class="actions">${btn(ctx.state.profile ? "结合样本看看建议" : "先选择基础与用途", ctx.state.profile ? "reconsider" : "setup")}${btn("返回复习", "review", "secondary")}</div><details class="why"><summary>怎么理解这份结果？</summary><p>三套卷未经难度等值，不直接用前后分数差宣布进步。口语、开放写作与发音仍未客观测量。看过答案的卷以后会标记为已见。</p></details></div>`;
  }
  function nextAssessment(skip = false) {
    const t = ctx.state.assessment,
      f = C.forms.find((f) => f.id === t.formId),
      it = f.items[t.index];
    t.answers[it.id] = {
      value:
        it.type === "choice"
          ? ctx.view.assessmentChoice
          : ctx.view.assessmentText,
      skip,
      help: ctx.view.assessmentHelp,
      audioComplete: ctx.view.assessmentAudio,
      slow: ctx.view.assessmentSlow,
    };
    Player.stop();
    if (t.index === f.items.length - 1) {
      t.status = "completed";
      t.endedAt = Date.now();
      ctx.state.assessments.push(t);
      ctx.view.report = t;
      ctx.state.assessment = null;
      save();
      navigate("assessment-report");
    } else {
      t.index++;
      resetAssVars();
      save();
      render();
      window.scrollTo(0, 0);
    }
  }
  function saveAssessmentCondition() {
    const t = ctx.state.assessment;
    if (!t) return;
    const f = C.forms.find((f) => f.id === t.formId),
      id = f.items[t.index].id;
    t.conditions = t.conditions || {};
    t.draft = {
      index: t.index,
      value: ctx.view.assessmentChoice ?? ctx.view.assessmentText,
    };
    t.conditions[id] = {
      help: !!ctx.view.assessmentHelp,
      audioComplete: !!ctx.view.assessmentAudio,
      slow: !!ctx.view.assessmentSlow,
    };
    save();
  }
  function resetAssVars() {
    ctx.view.assessmentChoice = null;
    ctx.view.assessmentText = "";
    const t = ctx.state.assessment,
      id = t ? C.forms.find((f) => f.id === t.formId).items[t.index].id : null,
      c = t?.conditions?.[id] || {};
    if (t?.draft?.index === t.index) {
      if (typeof t.draft.value === "number")
        ctx.view.assessmentChoice = t.draft.value;
      else ctx.view.assessmentText = t.draft.value || "";
    }
    ctx.view.assessmentHelp = !!c.help;
    ctx.view.assessmentAudio = !!c.audioComplete;
    ctx.view.assessmentSlow = !!c.slow;
  }
  return {
    assessment,
    assessmentReport,
    nextAssessment,
    saveAssessmentCondition,
    resetAssVars,
  };
}
