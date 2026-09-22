export function createPracticeView(ctx) {
  const {
    audioWidget,
    compactAudio,
    esc,
    ic,
    btn,
    method,
    tm,
    brand,
    E,
    A,
    record,
    currentUnit,
    currentStep,
    shell,
    home,
    canNext,
  } = ctx;

  function helpText(text) {
    return `<details class="helper" data-help="true"><summary>需要文字帮助</summary><div class="passage small">${esc(text)}</div></details>`;
  }
  function optionList(opts, r) {
    const last = r.attempts.at(-1);
    const selected =
      ctx.view.choice ?? (Number.isInteger(last?.value) ? last.value : null);
    return `<div class="option-list">${opts.map((t, i) => btn(`<span class="letter">${String.fromCharCode(65 + i)}</span><span>${esc(t)}</span>`, "choose", "option " + (selected === i ? "selected" : ""), `data-value="${i}" aria-pressed="${selected === i}"`)).join("")}</div>`;
  }
  function feedback(step, r) {
    const last = r.attempts.at(-1);
    if (!last) return "";
    const ok = E.evaluate(step, last.value);
    let msg = step.explain || "";
    if (step.type === "dialogue") {
      msg = step.feedback[last.value] || "";
      if (ok) msg += "\n" + step.reply;
    }
    return `<div class="feedback ${ok ? "" : "review"}" role="status"><strong>${ok ? (step.type === "recall" ? "与本题目标形式一致" : "这次回应符合任务") : step.type === "recall" ? "与目标形式不同，可以核对后再试" : "这一处还需要检查"}</strong>${esc(msg).replace(/\n/g, "<br>")}${step.type === "recall" && !ok ? `<div class="answer">${esc(step.targets[0])}</div><p class="tiny">这是指定表达的核对，不是在评价任意英语句子。</p>` : ""}</div>`;
  }
  function practiceBody(step, r) {
    let body = "";
    if (step.type === "listen")
      body =
        audioWidget(step.audio) +
        `<p class="prompt">${esc(step.prompt)}</p>${step.reflection ? `<label class="field-label" for="practice-note">写下已理解的主旨或卡点（可选）</label><textarea id="practice-note" data-input="note" placeholder="用中文或英文都可以。">${esc(r.note)}</textarea>` : ""}<p class="helper">播放次数只是练习条件，不作为掌握标准。${r.audioComplete ? " 已有一次完整播放。" : ""}</p>`;
    if (step.type === "analysis") {
      const index = Math.min(ctx.view.segment, step.segments.length - 1),
        sg = step.segments[index];
      body = `<div class="segment-counter"><span>逐句拆解</span><span>${index + 1} / ${step.segments.length}</span></div>${audioWidget(step.audio)}<div class="english">${esc(sg.en)}</div><p class="translation">${esc(sg.zh)}</p>${sg.note ? `<details class="why"><summary>词句说明</summary><p>${esc(sg.note)}</p></details>` : ""}<div class="segment-actions">${btn("上一句", "segment-prev", "secondary", `${index === 0 ? "disabled" : ""}`)}${btn(ic("play") + " 只听这一句", "segment-play", "text-button")}${btn("下一句", "segment-next", "secondary", `${index === step.segments.length - 1 ? "disabled" : ""}`)}</div><details class="helper"><summary>标记一句或写下笔记</summary><textarea data-input="note" placeholder="记下不认识的词、句子或你的理解。">${esc(r.note)}</textarea></details>`;
    }
    if (["choice", "evidence", "dialogue"].includes(step.type)) {
      if (step.type === "dialogue")
        body = `<div class="dialogue-line"><div class="speaker">${ic("profile")} 对方说</div><div class="english">${esc(step.line)}</div></div>`;
      if (step.audio)
        body +=
          step.type === "dialogue"
            ? compactAudio(step.audio)
            : audioWidget(step.audio);
      if (step.passage)
        body += `<div class="passage">${esc(step.passage)}</div>`;
      if (step.timed)
        body += `<div class="timer">${ic("clock")} <span data-timer>未计时</span>${btn("开始 / 重置计时", "timer-start", "text-button")}${btn("关闭", "timer-stop", "text-button")}</div>`;
      body +=
        `<p class="prompt">${esc(step.prompt)}</p>` +
        optionList(step.type === "evidence" ? step.sentences : step.options, r);
      body +=
        `${step.hidden ? helpText(step.hidden) : ""}` +
        feedback(step, r) +
        (step.type === "dialogue" &&
        r.attempts.length &&
        !r.attempts.some((a) => E.evaluate(step, a.value))
          ? `<div class="small-actions">${btn("需要一种有效问法", "dialogue-help", "text-button")}</div>`
          : "");
    }
    if (step.type === "passage")
      body =
        (step.audio ? audioWidget(step.audio) : "") +
        `<div class="english">${esc(step.en)}</div><details class="helper" data-help="true"><summary>中文说明</summary><div class="translation">${esc(step.zh)}</div></details>`;
    if (step.type === "recall")
      body =
        (step.audio ? audioWidget(step.audio) : "") +
        `<p class="prompt">${esc(step.prompt)}</p><label class="field-label" for="recall-input">先写出目标表达</label><textarea id="recall-input" data-input="answer" placeholder="不看答案，试着想起。">${esc(r.text)}</textarea><div class="small-actions">${btn(r.help ? "已查看提示" : "需要提示", "recall-help", "text-button")}</div>${r.revealed ? `<div class="feedback review"><span class="tiny">目标表达 · 已记录提示</span><div class="answer">${esc(step.targets[0])}</div></div>` : ""}${feedback(step, r)}`;
    if (step.type === "shadow") {
      const index = Math.min(ctx.view.segment, step.segments.length - 1),
        sg = step.segments[index];
      body = `<div class="segment-counter"><span>一句一练</span><span>${index + 1} / ${step.segments.length}</span></div>${audioWidget(step.audio)}<div class="english">${esc(sg.en)}</div><p class="translation">${esc(sg.zh)}</p><div class="segment-actions">${btn("上一句", "segment-prev", "secondary", `${index === 0 ? "disabled" : ""}`)}${btn("播放本句", "segment-play", "text-button")}${btn("下一句", "segment-next", "secondary", `${index === step.segments.length - 1 ? "disabled" : ""}`)}</div><div class="actions">${btn("我跟读了一次", "practiced", "secondary")}<span class="quiet">已自行记录 ${r.practiceCount || 0} 次</span></div><p class="helper">本版不录音、不评分。请自己比较节奏与主要意思。</p>`;
    }
    if (step.type === "order") {
      const chosen = r.order || [],
        remaining = step.blocks
          .map((x, i) => i)
          .filter((i) => !chosen.includes(i))
          .reverse();
      body = `<p class="prompt">${esc(step.prompt)}</p><div class="order-answer" aria-label="已排列的信息">${chosen.length ? chosen.map((i, j) => btn(`<b>${j + 1}.</b>${esc(step.blocks[i])}`, "order-remove", "order-item", `data-value="${i}"`)).join("") : '<span class="quiet">点击下面的信息块，按顺序放到这里。</span>'}</div><div class="order-bank">${remaining.map((i) => btn(esc(step.blocks[i]), "order-add", "order-item", `data-value="${i}"`)).join("")}</div><div class="small-actions">${btn("重新排列", "order-reset", "text-button")}</div>${feedback(step, r)}`;
    }
    if (step.type === "output") {
      const draft = Object.entries(ctx.state.active.records).find(
        ([id, x]) => currentUnit().steps.find((s) => s.id === id)?.draft,
      )?.[1];
      const draftText = draft?.firstText ?? draft?.text;
      body = `<p class="prompt">${esc(step.prompt)}</p>${step.revision && draftText ? `<details class="helper" open><summary>你的第一版（保留原样）</summary><div class="session-output">${esc(draftText)}</div></details>` : ""}${step.oral ? `<p class="quiet" style="margin-bottom:13px">可以先口头说，再记录要点。这里只做自查，没有自动口语评分。</p>` : ""}<label class="field-label" for="output-text">${step.draft ? "你的原始初稿" : step.revision ? "你的修订稿" : "你的表达或练习记录"}</label><textarea id="output-text" data-input="answer" placeholder="不用追求一次完美。写下这次真实能完成的部分。">${esc(r.text)}</textarea>${step.checklist.length ? `<div class="checklist">${step.checklist.map((t, i) => `<label><input type="checkbox" data-check="${i}" ${r.checks.includes(i) ? "checked" : ""}>${esc(t)}</label>`).join("")}</div>` : ""}${step.example ? `<details class="helper" data-help="true"><summary>最后再看一份示例</summary><div class="session-output">${esc(step.example)}</div></details>` : ""}<p class="helper">${step.draft ? "初稿会保留到修订页，不会被示例替换。" : "保存你的作品与自查，之后可以回来修改。"}</p>`;
    }
    if (step.type === "brief")
      body = `<span class="eyebrow">YOUR QUESTION</span><div class="english" style="font-family:inherit;font-size:23px">${esc(step.prompt)}</div><p class="subtitle">${esc(step.note)}</p>`;
    return body;
  }
  function practiceFooter() {
    const st = currentStep(),
      r = record(),
      u = currentUnit(),
      i = ctx.state.active.stepIndex;
    let action = "step-next",
      label =
        ctx.state.active.repairStepId || i === u.steps.length - 1
          ? "保存本次练习 " + ic("check")
          : "下一步 " + ic("arrow"),
      disabled = !canNext(st, r);
    if (
      ["choice", "dialogue", "evidence", "recall", "order"].includes(st.type) &&
      !r.skipped
    ) {
      const last = r.attempts.at(-1);
      let value = ["choice", "dialogue", "evidence"].includes(st.type)
        ? (ctx.view.choice ?? last?.value)
        : st.type === "order"
          ? r.order
          : r.text;
      const same = last && JSON.stringify(value) === JSON.stringify(last.value);
      const ready = Array.isArray(value)
        ? value.length === st.blocks.length
        : typeof value === "number" ||
          (typeof value === "string" && !!value.trim());
      if (
        !last ||
        !same ||
        (st.requireSuccess && !E.evaluate(st, last.value))
      ) {
        action = "submit";
        label =
          st.type === "recall"
            ? "核对表达"
            : st.type === "order"
              ? "检查顺序"
              : "确认选择";
        disabled =
          !ready || (same && st.requireSuccess && !E.evaluate(st, last.value));
      }
    }
    return `<div>${btn(ic("back") + " 上一步", "step-back", "secondary", `${i === 0 || ctx.state.active.repairStepId ? "disabled" : ""}`)}<span class="foot-note">一次只做当前这一步</span>${btn(label, action, "primary", `${disabled ? "disabled" : ""}`)}</div>`;
  }
  function practice() {
    const u = currentUnit();
    if (!u) {
      ctx.view.page = "home";
      return shell(home());
    }
    const step = currentStep(),
      r = record(),
      i = ctx.state.active.stepIndex;
    const graded = [
      "choice",
      "dialogue",
      "evidence",
      "recall",
      "order",
    ].includes(step.type);
    return `<header class="practice-header">${brand()}<span class="practice-label">${method(u.method).name}</span>${btn("暂存退出", "pause-session", "text-button")}</header><main class="practice" id="main-content"><div class="practice-top"><h2>${esc(u.title)}</h2><span class="quiet">${i + 1} / ${u.steps.length}</span></div><div class="step-progress" aria-label="第 ${i + 1} 步，共 ${u.steps.length} 步">${u.steps.map((_, n) => `<span class="${n < i ? "done" : n === i ? "current" : ""}"></span>`).join("")}</div><div class="lesson-title"><span class="eyebrow">${method(u.method).en}</span><h1 tabindex="-1">${step.title}</h1></div><details class="lesson-context"><summary>本次目标与学习条件</summary><p>${esc(u.objective || u.description)}</p>${ctx.state.active.transfer ? `<p class="quiet">${ctx.state.active.transfer.eligible ? "本次开始时满足间隔且未见；使用提示或跳过会另记条件。" : "本次按提前、已见或有先修缺口的练习记录，不计延迟独立样本。"}</p>` : ""}</details><section class="work-area">${practiceBody(step, r)}</section>${(graded && !step.requireSuccess) || step.type === "output" ? `<div class="small-actions">${btn("这一步先记为待练", "skip-step", "text-button")}${step.type === "output" && step.oral ? btn("我已口头练习，保存自查", "oral-done", "text-button") : ""}</div>` : ""}</main><footer class="practice-footer">${practiceFooter()}</footer>`;
  }
  return {
    helpText,
    optionList,
    feedback,
    practiceBody,
    practiceFooter,
    practice,
  };
}
