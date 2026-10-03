export function createPlayer(onUpdate, onSave) {
  const audio = new Audio();
  audio.preload = "metadata";
  let chapter = null,
    pending = 0,
    message = "",
    persisted = 0,
    ready = false,
    range = null,
    rangeTimer = null;
  const update = () =>
    onUpdate({
      chapter,
      position: ready ? audio.currentTime : pending,
      duration: Number.isFinite(audio.duration)
        ? audio.duration
        : chapter?.duration || 0,
      paused: audio.paused,
      rate: audio.playbackRate,
      loop: audio.loop,
      range,
      message,
    });
  function clearRange() {
    range = null;
    clearTimeout(rangeTimer);
    message = "";
  }
  function guardRange() {
    clearTimeout(rangeTimer);
    if (!range || audio.paused) return;
    const remaining = range.end - audio.currentTime;
    if (remaining <= 0.025) {
      audio.pause();
      audio.currentTime = range.end;
      update();
    } else
      rangeTimer = setTimeout(
        guardRange,
        (remaining / audio.playbackRate) * 1000,
      );
  }
  audio.addEventListener("loadedmetadata", () => {
    ready = audio.readyState >= 1;
    if (!ready) return;
    audio.currentTime = Math.min(pending, audio.duration);
    update();
  });
  audio.addEventListener("timeupdate", () => {
    guardRange();
    update();
    if (ready && Math.abs(audio.currentTime - persisted) > 5) {
      persisted = audio.currentTime;
      if (chapter && ready && audio.readyState >= 1)
        onSave(chapter.id, audio.currentTime);
    }
  });
  for (const event of ["play", "pause", "ended", "ratechange"])
    audio.addEventListener(event, () => {
      guardRange();
      update();
      if (chapter && ready && audio.readyState >= 1)
        onSave(chapter.id, audio.currentTime);
    });
  audio.addEventListener("error", () => {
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
          audio.currentTime = range.start;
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
    async playRange(start, end) {
      if (
        !chapter ||
        !Number.isFinite(start) ||
        !Number.isFinite(end) ||
        start < 0 ||
        end <= start ||
        end > chapter.duration + 2
      )
        return;
      if (!ready || audio.readyState < 1) {
        message = "音频仍在加载，请稍后重试分段播放。";
        update();
        return;
      }
      clearRange();
      audio.loop = false;
      const nextRange = { start, end: Math.min(end, audio.duration) };
      if (start >= nextRange.end) return;
      range = nextRange;
      audio.currentTime = start;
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
    seek(position) {
      clearRange();
      if (!Number.isFinite(position)) return;
      if (!ready && chapter) {
        pending = Math.max(0, Math.min(position, chapter.duration));
        update();
      } else if (Number.isFinite(audio.duration)) {
        audio.currentTime = Math.max(0, Math.min(position, audio.duration));
        if (chapter && audio.readyState >= 1)
          onSave(chapter.id, audio.currentTime);
        update();
      }
    },
    jump(delta) {
      this.seek(this.position + delta);
    },
    rate(value) {
      if ([0.75, 1, 1.25, 1.5].includes(value)) audio.playbackRate = value;
    },
    loop() {
      clearRange();
      audio.loop = !audio.loop;
      update();
    },
    reset() {
      clearRange();
      ready = false;
      audio.pause();
      chapter = null;
      audio.removeAttribute("src");
      audio.load();
    },
    pause() {
      audio.pause();
    },
    flush() {
      if (chapter && ready && audio.readyState >= 1)
        onSave(chapter.id, audio.currentTime);
    },
  };
}
