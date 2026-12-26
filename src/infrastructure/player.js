import { SPEEDS } from "../domain/playback.js";

export function createPlayer(
  onUpdate,
  onSave,
  onListen = () => {},
  onRangeEnd = () => {},
) {
  const audio = new Audio();
  audio.preload = "metadata";
  let chapter = null,
    pending = 0,
    message = "",
    persisted = 0,
    ready = false,
    range = null,
    rangeLoop = false,
    rangeTimer = null,
    listenSample = null,
    lastNative = { playing: null, title: null },
    lastMediaChapter = null,
    lastMediaState = null,
    lastPositionSync = -Infinity,
    // 整篇循环默认开启。不用原生 audio.loop：原生回绕会丢掉结尾最后一次采样，
    // 让完整播放证据永远差一点；改为在 ended 先记下收尾，再从头播放。
    wholeLoop = true;
  const canListen = () =>
    chapter &&
    ready &&
    audio.readyState >= 3 &&
    !audio.paused &&
    !audio.seeking &&
    !audio.ended;
  const listeningPosition = () =>
    Math.min(audio.currentTime, chapter.duration, range?.end ?? Infinity);
  function beginListening() {
    listenSample = canListen()
      ? {
          id: chapter.id,
          position: listeningPosition(),
          clock: performance.now(),
          rate: audio.playbackRate,
        }
      : null;
  }
  function sampleListening() {
    if (!listenSample) return;
    if (!chapter || !ready || audio.seeking || listenSample.id !== chapter.id) {
      listenSample = null;
      return;
    }
    const position = listeningPosition();
    const clock = performance.now();
    const elapsed = (clock - listenSample.clock) / 1000;
    const advance = position - listenSample.position;
    // A seek must never turn skipped media into listening evidence. Native
    // seeking events and our own seeks reset this anchor; the clock also
    // rejects position discontinuities arriving before those native events.
    if (
      Number.isFinite(position) &&
      elapsed >= 0 &&
      advance > 0 &&
      advance <= elapsed * listenSample.rate + 0.1
    )
      onListen(chapter.id, listenSample.position, position);
    listenSample = canListen()
      ? { id: chapter.id, position, clock, rate: audio.playbackRate }
      : null;
  }
  function seekNative(position) {
    sampleListening();
    listenSample = null;
    audio.currentTime = position;
  }
  const syncMediaSession = (forcePosition = false) => {
    const playing = !audio.paused && !!chapter;
    const title = chapter?.titleZh || chapter?.title || "句间 Between";
    if (playing !== lastNative.playing || title !== lastNative.title) {
      lastNative = { playing, title };
      try {
        globalThis.Capacitor?.Plugins?.BackgroundAudio?.setPlaying?.({
          playing,
          title,
        });
      } catch {
        /* ignore non-Capacitor environments */
      }
    }
    if (
      typeof navigator === "undefined" ||
      !("mediaSession" in navigator) ||
      !navigator.mediaSession
    )
      return;
    try {
      const chapterId = chapter?.id || null;
      if (chapterId !== lastMediaChapter) {
        lastMediaChapter = chapterId;
        if (chapter && typeof MediaMetadata === "function") {
          navigator.mediaSession.metadata = new MediaMetadata({
            title,
            artist: chapter.book?.title || "句间听读",
            album: "句间 Between",
          });
        } else if (!chapter) {
          navigator.mediaSession.metadata = null;
        }
      }
      const nextState = !chapter ? "none" : audio.paused ? "paused" : "playing";
      if (nextState !== lastMediaState) {
        lastMediaState = nextState;
        navigator.mediaSession.playbackState = nextState;
      }
      const duration = Number.isFinite(audio.duration)
        ? audio.duration
        : chapter?.duration || 0;
      const now = performance.now();
      if (
        chapter &&
        ready &&
        duration > 0 &&
        typeof navigator.mediaSession.setPositionState === "function" &&
        (forcePosition || now - lastPositionSync >= 5000)
      ) {
        lastPositionSync = now;
        const pos = Math.max(0, Math.min(audio.currentTime || 0, duration));
        navigator.mediaSession.setPositionState({
          duration,
          playbackRate: audio.playbackRate || 1,
          position: pos,
        });
      }
    } catch {
      /* ignore unsupported MediaSession fields */
    }
  };
  if (
    typeof navigator !== "undefined" &&
    "mediaSession" in navigator &&
    navigator.mediaSession?.setActionHandler
  ) {
    try {
      navigator.mediaSession.setActionHandler("play", () =>
        audio.play().catch(() => {}),
      );
      navigator.mediaSession.setActionHandler("pause", () => audio.pause());
      navigator.mediaSession.setActionHandler("seekbackward", () =>
        seekNative(Math.max(0, audio.currentTime - 10)),
      );
      navigator.mediaSession.setActionHandler("seekforward", () =>
        seekNative(
          Math.min(
            Number.isFinite(audio.duration)
              ? audio.duration
              : chapter?.duration || 0,
            audio.currentTime + 10,
          ),
        ),
      );
    } catch {
      /* ignore browser action handler restrictions */
    }
  }
  const update = (forcePosition = false) => {
    syncMediaSession(forcePosition);
    onUpdate({
      chapter,
      ready,
      position: ready ? audio.currentTime : pending,
      duration: Number.isFinite(audio.duration)
        ? audio.duration
        : chapter?.duration || 0,
      paused: audio.paused,
      rate: audio.playbackRate,
      loop: wholeLoop,
      range,
      rangeLoop,
      message,
    });
  };
  function clearRange() {
    range = null;
    rangeLoop = false;
    clearTimeout(rangeTimer);
    message = "";
  }
  function guardRange() {
    clearTimeout(rangeTimer);
    if (!ready || !range || audio.paused) return;
    const remaining = range.end - audio.currentTime;
    if (remaining <= 0.025) {
      if (rangeLoop) {
        seekNative(range.start);
        rangeTimer = setTimeout(
          guardRange,
          ((range.end - range.start) / audio.playbackRate) * 1000,
        );
      } else {
        const finished = { chapter, range };
        audio.pause();
        seekNative(range.end);
        update(true);
        onRangeEnd(finished);
        return;
      }
      update(true);
    } else
      rangeTimer = setTimeout(
        guardRange,
        (remaining / audio.playbackRate) * 1000,
      );
  }
  audio.addEventListener("loadedmetadata", () => {
    ready = audio.readyState >= 1;
    if (!ready) return;
    if (range && Number.isFinite(audio.duration)) {
      range.end = Math.min(range.end, audio.duration);
      if (range.start >= range.end) {
        clearRange();
        audio.pause();
        message = "片段在音频范围之外";
      }
    }
    seekNative(Math.min(pending, audio.duration));
    guardRange();
    update(true);
  });
  audio.addEventListener("playing", beginListening);
  audio.addEventListener("seeking", () => (listenSample = null));
  audio.addEventListener("seeked", () => {
    beginListening();
    syncMediaSession(true);
  });
  audio.addEventListener("waiting", () => {
    sampleListening();
    listenSample = null;
  });
  for (const event of ["emptied", "abort"])
    audio.addEventListener(event, () => (listenSample = null));
  audio.addEventListener("timeupdate", () => {
    sampleListening();
    guardRange();
    update();
    if (ready && Math.abs(audio.currentTime - persisted) > 5) {
      persisted = audio.currentTime;
      if (chapter && ready && audio.readyState >= 1)
        onSave(chapter.id, audio.currentTime);
    }
  });
  audio.addEventListener("ended", async () => {
    sampleListening();
    listenSample = null;
    if (!range && wholeLoop && chapter) {
      seekNative(0);
      try {
        await audio.play();
      } catch {
        message = "整篇循环暂时无法继续，请手动播放";
      }
      update();
      return;
    }
    if (!range || !rangeLoop) {
      if (range && !rangeLoop) {
        const finished = { chapter, range };
        update(true);
        onRangeEnd(finished);
      }
      return;
    }
    seekNative(range.start);
    try {
      await audio.play();
    } catch {
      message = "片段暂时无法重复播放，请重试";
    }
    update();
  });
  for (const event of ["play", "pause", "ended", "ratechange"])
    audio.addEventListener(event, () => {
      if (event === "pause" || event === "ratechange") sampleListening();
      if (event === "pause") listenSample = null;
      guardRange();
      update(true);
      if (chapter && ready && audio.readyState >= 1)
        onSave(chapter.id, audio.currentTime);
    });
  audio.addEventListener("error", () => {
    sampleListening();
    listenSample = null;
    message =
      "音频无法读取。请确认 assets 文件夹与应用一同保留，再重新进入篇目。";
    update();
  });
  return {
    load(next, position = 0) {
      if (chapter?.id === next.id) {
        if (!audio.error) return;
        position = ready ? audio.currentTime : pending;
      }
      sampleListening();
      listenSample = null;
      if (chapter && ready && audio.readyState >= 1)
        onSave(chapter.id, audio.currentTime);
      clearRange();
      ready = false;
      audio.pause();
      chapter = next;
      pending = position;
      persisted = position;
      message = "";
      audio.src = next.audio.replace(
        "data:application/octet-stream;",
        "data:audio/mpeg;",
      );
      audio.load();
      update();
    },
    async toggle() {
      if (!chapter) return;
      if (!audio.paused) audio.pause();
      else {
        if (
          range &&
          (audio.currentTime >= range.end - 0.05 ||
            audio.currentTime < range.start)
        )
          seekNative(range.start);
        message = "";
        try {
          await audio.play();
        } catch (e) {
          if (e.name !== "AbortError")
            message = "暂时无法播放，请再次点击播放。";
        }
        update();
      }
    },
    whenReady() {
      const id = chapter?.id;
      if (ready) return Promise.resolve();
      return new Promise((resolve, reject) => {
        const finish = () => {
          if (chapter?.id !== id || audio.error)
            done(Error("音频未能加载，请重试。"));
          else if (ready) done();
        };
        const done = (error) => {
          clearTimeout(timeout);
          audio.removeEventListener("loadedmetadata", finish);
          audio.removeEventListener("error", finish);
          error ? reject(error) : resolve();
        };
        const timeout = setTimeout(
          () => done(Error("音频读取超时，请重试。")),
          20000,
        );
        audio.addEventListener("loadedmetadata", finish);
        audio.addEventListener("error", finish);
      });
    },
    async playRange(start, end) {
      if (
        !chapter ||
        !Number.isFinite(start) ||
        !Number.isFinite(end) ||
        start < 0 ||
        end <= start ||
        end > chapter.duration + 2 ||
        audio.error
      )
        return false;
      const duration =
        ready && Number.isFinite(audio.duration)
          ? audio.duration
          : chapter.duration;
      const nextRange = { start, end: Math.min(end, duration) };
      if (start >= nextRange.end) return false;
      clearRange();
      range = nextRange;
      // Enter play() during the gesture even if metadata is still loading.
      if (ready) seekNative(start);
      else pending = start;
      let played = false;
      try {
        await audio.play();
        if (range !== nextRange) return;
        played = true;
        message = "片段播放，到结尾自动停止";
      } catch {
        if (range !== nextRange) return;
        message = "片段暂时无法播放，请重试";
      }
      guardRange();
      update();
      return played;
    },
    clearRange() {
      clearRange();
      update();
    },
    get position() {
      return ready ? audio.currentTime : pending;
    },
    seek(position, repeat = null) {
      if (!Number.isFinite(position)) return;
      clearRange();
      if (repeat && chapter) {
        const limit = ready ? audio.duration : chapter.duration;
        const end = Math.min(repeat.end, limit);
        if (repeat.start < end) {
          range = { start: repeat.start, end };
          rangeLoop = true;
          if (position < range.start || position >= range.end)
            position = range.start;
        }
      }
      if (!ready && chapter) {
        pending = Math.max(0, Math.min(position, chapter.duration));
        update();
      } else if (Number.isFinite(audio.duration)) {
        seekNative(Math.max(0, Math.min(position, audio.duration)));
        if (chapter && audio.readyState >= 1)
          onSave(chapter.id, audio.currentTime);
        guardRange();
        update();
      }
    },
    jump(delta) {
      this.seek(this.position + delta);
    },
    volume(value) {
      if (!Number.isFinite(value)) return;
      audio.volume = Math.max(0, Math.min(1, value));
      if (audio.volume > 0) audio.muted = false;
      return { volume: audio.volume, muted: audio.muted };
    },
    toggleMute() {
      audio.muted = !audio.muted;
      return { volume: audio.volume, muted: audio.muted };
    },
    rate(value) {
      if (SPEEDS.includes(value)) {
        sampleListening();
        audio.playbackRate = value;
        if (listenSample) listenSample.rate = value;
      }
    },
    setWholeLoop(enabled) {
      if (rangeLoop) clearRange();
      wholeLoop = enabled;
      update();
    },
    reset() {
      sampleListening();
      listenSample = null;
      clearRange();
      ready = false;
      audio.pause();
      chapter = null;
      audio.removeAttribute("src");
      audio.load();
      syncMediaSession(true);
    },
    pause() {
      sampleListening();
      listenSample = null;
      audio.pause();
    },
    flush() {
      sampleListening();
      if (chapter && ready && audio.readyState >= 1)
        onSave(chapter.id, audio.currentTime);
    },
  };
}
