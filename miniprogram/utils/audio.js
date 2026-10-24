import { AUDIO_BASE } from "../config.js";
import data from "../data/catalog.js";

// 唯一的音频实例。整篇循环默认开启：在 onEnded 里从头播放，和 Web 版一致。
export function createAudio(store) {
  const ctx = wx.createInnerAudioContext({ useWebAudioImplement: false });
  const listeners = new Set();
  let chapter = null;
  let loop = true;
  let saved = 0;
  const emit = () => {
    const status = {
      chapter,
      position: ctx.currentTime || 0,
      duration: ctx.duration || chapter?.duration || 0,
      paused: ctx.paused,
      loop,
    };
    listeners.forEach((fn) => fn(status));
  };
  ctx.onTimeUpdate(() => {
    if (chapter && Math.abs(ctx.currentTime - saved) > 5) {
      saved = ctx.currentTime;
      store.session(chapter.id).position = saved;
      store.save();
    }
    emit();
  });
  ctx.onPlay(emit);
  ctx.onPause(emit);
  ctx.onEnded(() => {
    if (loop) {
      ctx.seek(0);
      ctx.play();
    }
    emit();
  });
  ctx.onError(() => {
    wx.showToast({ title: "音频读取失败", icon: "none" });
    emit();
  });
  return {
    get configured() {
      return !!AUDIO_BASE;
    },
    load(id) {
      if (chapter?.id === id) return;
      chapter = data.catalog.find((c) => c.id === id) || null;
      if (!chapter || !AUDIO_BASE) return emit();
      ctx.src = AUDIO_BASE + chapter.audio;
      ctx.startTime = store.session(id).position || 0;
      emit();
    },
    toggle() {
      if (!chapter || !AUDIO_BASE) return;
      ctx.paused ? ctx.play() : ctx.pause();
    },
    seek(seconds) {
      ctx.seek(Math.max(0, Math.min(seconds, ctx.duration || seconds)));
    },
    jump(delta) {
      this.seek((ctx.currentTime || 0) + delta);
    },
    toggleLoop() {
      loop = !loop;
      emit();
    },
    get position() {
      return ctx.currentTime || 0;
    },
    subscribe(fn) {
      listeners.add(fn);
      emit();
      return () => listeners.delete(fn);
    },
  };
}
