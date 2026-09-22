export function createAudioEvents(ctx) {
  const { $, A, record, save, toast, saveAssessmentCondition, Player, media } =
    ctx;
  return {
    actions: {
      "audio-toggle": async (el) => {
        if (!Player.id) {
          const w = $("[data-audio-id]");
          if (w) Player.set(w.dataset.audioId);
        }
        if (media.paused) await Player.play();
        else Player.pause();
        return;
      },
      "audio-ab": async (el) => {
        const st = Number($("#audio-a").value),
          en = Number($("#audio-b").value);
        if (
          !Number.isFinite(st) ||
          !Number.isFinite(en) ||
          st < 0 ||
          en - st < 0.25 ||
          en > (A[Player.id]?.duration || 0) + 0.1
        ) {
          toast("请设置有效片段：B 晚于 A，且在音频长度内。");
          return;
        }
        Player.start = st;
        Player.end = Math.min(en, A[Player.id].duration);
        Player.cycles = 0;
        Player.clean = false;
        Player.pause();
        Player.seek(st);
        Player.sync();
        toast("片段已设置，点击播放开始。");
        return;
      },
      "audio-full": async (el) => {
        const id = Player.id;
        Player.set(id);
        const aa = $("#audio-a"),
          bb = $("#audio-b");
        if (aa) aa.value = 0;
        if (bb) bb.value = A[id].duration.toFixed(1);
        Player.sync();
        return;
      },
    },
    inputs: {
      "audio-seek": async (t) => {
        const k = "audio-seek";

        if (k === "audio-seek") {
          Player.clean = false;
          Player.seek(Number(t.value));
          Player.sync();
        }
      },
    },
    changes: {
      "audio-rate": async (t) => {
        const k = "audio-rate";

        if (k === "audio-rate") {
          media.playbackRate = Number(t.value);
          ctx.state.settings.rate = Number(t.value);
          if (
            ctx.view.page === "practice" &&
            ctx.state.active &&
            media.playbackRate !== 1
          )
            record().audioSlow = true;
          if (ctx.view.page === "assessment" && media.playbackRate !== 1) {
            ctx.view.assessmentSlow = true;
            saveAssessmentCondition();
          }
          save();
        }
      },
      "audio-loop": async (t) => {
        const k = "audio-loop";

        if (k === "audio-loop") {
          Player.limit = Number(t.value);
          Player.cycles = 0;
          Player.sync();
        }
      },
    },
  };
}
