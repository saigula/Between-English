export function createDialogs(ctx) {
  const { C, unit, esc, date, btn, ic } = ctx;
  function modal() {
    const m = ctx.view.modal;
    if (!m) return "";
    let body = "",
      title = "";
    if (m.type === "about") {
      title = "句间 0.3 · 多方法版";
      body = `<p>不同基础与用途，共用一个平台；每种方法有自己的练习过程。</p><div class="checklist"><p><strong>${C.methods.length} 种练法 / ${C.units.length} 份练习单元</strong><br>听力、口语、阅读、写作、词汇与语法。</p><p><strong>离线预设，无实时 AI</strong><br>没有 API Key、录音、联网评分、账号或支付。</p><p><strong>这是原型，不是能力认证</strong><br>音频为合成样音；题库与路线尚需教师审校和真人验证。并非覆盖所有年龄、考试与专业需求的完整课程。</p></div><p style="margin-top:16px">浏览器无法保存时请导出。旧版数据保持独立，不自动映射为新能力。</p>`;
    }
    if (m.type === "reset") {
      title = "清空本版本记录？";
      body = `<p>将删除 0.3 的档案、练习、复习和反馈。旧版数据不受影响。建议先导出备份。</p><div class="actions">${btn("取消", "close-modal", "secondary")}${btn("确认清空", "reset-confirm", "danger")}</div>`;
    }
    if (m.type === "switch") {
      title = "先保存当前练习？";
      body = `<p>切换材料前，会把当前步骤保存为暂停记录，不记为完成。</p><div class="actions">${btn("继续当前练习", "resume", "secondary")}${btn("保存并切换", "switch-confirm", "primary", `data-id="${m.id}"`)}</div>`;
    }
    if (m.type === "readiness") {
      const u = unit(m.id),
        r = m.ready;
      title = r.missing.length
        ? "先了解这份练习的衔接"
        : "这份新情境现在怎样记录";
      body = `<p>${r.missing.length ? "建议先完成：" + r.missing.map((id) => esc(unit(id).title)).join("、") + "。" : r.familiar ? "你已经接触过这份材料，再做会记为同题练习。" : `这份复查建议在 ${date(r.due)} 后进行，且距相关材料的最近接触达到 ${u.transfer.delayDays} 天。`}</p><p>可以现在预览或练习，但不会记作未见材料的延迟独立样本。</p><div class="actions">${btn("返回", "close-modal", "secondary")}${btn("现在练习，如实记录", "start-preview", "primary", `data-id="${u.id}"`)}</div>`;
    }
    if (m.type === "resume-saved") {
      title = "保存当前练习，继续历史暂停项？";
      body = `<p>当前步骤会保留为暂停记录；历史暂停项的答案与草稿会恢复。</p><div class="actions">${btn("取消", "close-modal", "secondary")}${btn("保存并继续", "resume-saved-confirm", "primary", `data-id="${m.id}"`)}</div>`;
    }
    if (m.type === "feedback") {
      title = "这一版哪里还不顺？";
      body = `<p>请写具体页面、操作与期待的结果。只保存在本地，可随进度一起导出。</p><label class="field-label" for="feedback-text">测试意见</label><textarea id="feedback-text" placeholder="例如：写作初稿页的……"></textarea><div class="actions">${btn("保存意见", "feedback-save")}</div>`;
    }
    if (m.type === "import") {
      title = "替换为导入的存档？";
      body = `<p>文件已通过 0.3 结构检查。继续会替换本浏览器当前记录，而不是自动合并。</p><div class="actions">${btn("取消", "close-modal", "secondary")}${btn("确认替换", "import-confirm")}</div>`;
    }
    return `<div class="modal-wrap"><section role="dialog" aria-modal="true" aria-labelledby="modal-title" class="modal"><div class="modal-head"><h2 id="modal-title">${title}</h2>${btn(ic("close"), "close-modal", "round", 'aria-label="关闭弹窗"')}</div>${body}</section></div>`;
  }
  return { modal };
}
