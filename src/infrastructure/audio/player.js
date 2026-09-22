export function createPlayer({
  media,
  A,
  getState,
  getView,
  record,
  save,
  saveAssessmentCondition,
  toast,
  $,
  tm,
  ic,
}) {
  const Player = {
    id: null,
    start: 0,
    end: 0,
    cycles: 0,
    limit: 1,
    clean: true,
    begun: false,
    seekInternal: false,
    epoch: 0,
    set(id, start = 0, end = null) {
      this.stop();
      this.id = id;
      this.start = start;
      this.end = end ?? A[id]?.duration ?? 0;
      this.cycles = 0;
      this.clean = start === 0 && end === null;
      this.begun = false;
      if (A[id]) {
        media.src = A[id].src;
        media.playbackRate = getState().settings.rate;
        this.seek(start);
      } else toast("没有找到这条音频。");
    },
    seek(t) {
      this.seekInternal = true;
      media.currentTime = t;
      setTimeout(() => (this.seekInternal = false), 80);
    },
    async play() {
      if (!this.id) return;
      if (media.currentTime >= this.end - 0.12) this.seek(this.start);
      this.begun = true;
      const r = getView().page === "practice" ? record() : null;
      if (r) {
        r.audioStarts++;
        if (media.playbackRate !== 1) r.audioSlow = true;
        save();
      }
      if (getView().page === "assessment" && media.playbackRate !== 1) {
        getView().assessmentSlow = true;
        saveAssessmentCondition();
      }
      const epoch = this.epoch;
      try {
        await media.play();
        if (this.epoch !== epoch) {
          media.pause();
          return;
        }
        this.sync();
      } catch (e) {
        const n = $("[data-audio-error]");
        if (n) n.textContent = "播放未成功。请再次点击，或选择文字帮助。";
      }
    },
    stop() {
      this.epoch++;
      media.pause();
      this.id = null;
      this.begun = false;
      this.sync();
    },
    pause() {
      media.pause();
      this.sync();
    },
    sync() {
      const b = $('[data-action="audio-toggle"]');
      if (b) {
        b.innerHTML = ic(media.paused ? "play" : "pause");
        b.setAttribute("aria-label", media.paused ? "播放音频" : "暂停音频");
      }
      const t = $("[data-audio-time]");
      if (t) t.textContent = tm(media.currentTime);
      const d = $("[data-audio-duration]");
      if (d) d.textContent = tm(this.end || A[this.id]?.duration);
      const rg = $('[data-input="audio-seek"]');
      if (rg) {
        rg.max = this.end || 0;
        rg.value = media.currentTime || 0;
      }
      const cyc = $("[data-audio-cycles]");
      if (cyc)
        cyc.textContent = `已完整播放 ${this.cycles} 次${this.start > 0 || this.end < (A[this.id]?.duration || 0) - 0.1 ? " · 片段" : ""}`;
    },
    endCycle() {
      if (!this.begun) return;
      this.begun = false;
      this.cycles++;
      const full =
        this.clean &&
        this.start === 0 &&
        this.end >= (A[this.id]?.duration || 0) - 0.1;
      if (full && getView().page === "practice") {
        const r = record();
        if (r) {
          r.audioComplete++;
          save();
        }
      }
      if (full && getView().page === "assessment") {
        getView().assessmentAudio = true;
        saveAssessmentCondition();
      }
      if (this.cycles < this.limit) {
        this.seek(this.start);
        this.begun = true;
        media.play().catch(() => this.pause());
      } else media.pause();
      this.sync();
    },
  };
  media.addEventListener("timeupdate", () => {
    Player.sync();
    if (Player.begun && media.currentTime >= Player.end - 0.045)
      Player.endCycle();
  });
  media.addEventListener("ended", () => Player.endCycle());
  media.addEventListener("pause", () => Player.sync());
  media.addEventListener("play", () => Player.sync());
  media.addEventListener("error", () => {
    const x = $("[data-audio-error]");
    if (x) x.textContent = "音频未能加载。可以尝试再次播放或转为文字辅助。";
  });

  return Player;
}
