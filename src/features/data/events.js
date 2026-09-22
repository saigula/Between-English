export function createDataEvents(ctx) {
  const { $, C, E, Storage, save, toast, navigate, render, download } = ctx;
  return {
    actions: {
      reset: async (el) => {
        const a = el.dataset.action;

        ctx.view.modal = { type: a };
        render(true);
        return;
      },
      "reset-confirm": async (el) => {
        const fresh = E.fresh();
        if (!Storage.replace(fresh)) {
          toast(Storage.message);
          return;
        }
        ctx.state = fresh;
        ctx.storageOK = true;
        ctx.view.modal = null;
        ctx.view.result = null;
        navigate("home");
        toast("本版本记录已清空。");
        return;
      },
      "feedback-save": async (el) => {
        const text = $("#feedback-text").value.trim();
        if (!text) {
          toast("先写一条具体意见。");
          return;
        }
        ctx.state.feedback.push({
          at: Date.now(),
          text: text.slice(0, 5000),
        });
        save();
        ctx.view.modal = null;
        render(true);
        toast("已保存，导出进度时会一起带走。");
        return;
      },
      "export-original": async (el) => {
        const raw = Storage.original();
        if (raw)
          download("Between_original_backup.json", raw, "application/json");
        else toast("浏览器未允许读取原存档。");
        return;
      },
      export: async (el) => {
        ctx.state.lastExportAt = Date.now();
        save();
        download(
          "Between_v0.3_progress.json",
          JSON.stringify(ctx.state),
          "application/json",
        );
        return;
      },
      import: async (el) => {
        $("#import-file").click();
        return;
      },
      "import-confirm": async (el) => {
        if (ctx.pendingImport) {
          if (!Storage.replace(ctx.pendingImport)) {
            toast(Storage.message);
            return;
          }
          ctx.state = ctx.pendingImport;
          ctx.storageOK = true;
          ctx.pendingImport = null;
          ctx.view.modal = null;
          navigate("home");
          toast("存档已导入。");
        }
        return;
      },
    },
    inputs: {},
    changes: {
      "import-file": async (t) => {
        if (t.id === "import-file") {
          const f = t.files?.[0];
          if (!f) return;
          if (f.size > 12e6) {
            toast("文件超过 12 MB，未导入。");
            t.value = "";
            return;
          }
          try {
            ctx.pendingImport = E.validateState(JSON.parse(await f.text()), C);
            ctx.view.modal = { type: "import" };
            render(true);
          } catch (e) {
            toast("导入失败：" + e.message);
          }
          t.value = "";
        }
      },
    },
  };
}
