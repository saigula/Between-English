import { downloadFile } from "./files.js";

// Personal recitations stay on this device; each save adds an immutable take.
export function createRecorder(catalog, onChange, previous = []) {
  const state = {
    status: "idle",
    error: "",
    records: [],
    activeId: null,
    elapsed: 0,
  };
  let database,
    blocked = false,
    pending = 0,
    capture = null,
    timer,
    stopTimer;
  let playback;
  let playbackUrl,
    playbackRequest = 0;
  const changed = (tick = false) => onChange(state, tick);
  const releasePlayback = () => {
    playbackRequest++;
    playback?.pause();
    playback?.removeAttribute("src");
    if (playbackUrl) URL.revokeObjectURL(playbackUrl);
    playbackUrl = null;
    state.activeId = null;
  };
  function valid(take) {
    const c = catalog.find((c) => c.id === take?.chapter);
    const old = previous.find((c) => c.id === take?.chapter);
    return (
      c &&
      typeof take.id === "string" &&
      /^[a-z0-9-]{1,100}$/.test(take.id) &&
      Number.isInteger(take.paragraph) &&
      take.paragraph >= 0 &&
      take.paragraph < Math.max(c.paragraphCount, old?.paragraphCount ?? 0) &&
      typeof take.isFirst === "boolean" &&
      Number.isFinite(take.createdAt) &&
      take.createdAt > 0 &&
      Number.isFinite(take.duration) &&
      take.duration > 0 &&
      take.duration <= 602 &&
      typeof take.mimeType === "string" &&
      take.mimeType.startsWith("audio/") &&
      take.mimeType.length < 100 &&
      [take.audioSha256, take.textSha256].every(
        (v) => typeof v === "string" && /^[a-f0-9]{64}$/.test(v),
      ) &&
      take.blob instanceof Blob &&
      take.blob.size > 0 &&
      take.blob.size <= 25 * 1024 * 1024
    );
  }
  function db() {
    return (database ||= new Promise((resolve, reject) => {
      let request,
        settled = false;
      const timeout = setTimeout(() => fail(), 4000);
      const fail = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        reject(Error("录音存储暂不可用。新录音会暂留本页，请及时下载。"));
      };
      try {
        request = indexedDB.open("between_recitations_v1", 1);
      } catch {
        fail();
        return;
      }
      request.onupgradeneeded = () =>
        request.result.createObjectStore("takes", { keyPath: "id" });
      request.onerror = request.onblocked = fail;
      request.onsuccess = () => {
        if (settled) {
          request.result.close();
          return;
        }
        settled = true;
        clearTimeout(timeout);
        request.result.onversionchange = () => request.result.close();
        resolve(request.result);
      };
    }));
  }
  async function read() {
    const connection = await db();
    const takes = await new Promise((resolve, reject) => {
      const request = connection
        .transaction("takes")
        .objectStore("takes")
        .getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(Error("无法读取原有录音，记录保持不变。"));
    });
    if (takes.some((take) => !valid(take))) {
      blocked = true;
      throw Error("原有录音记录异常，已保护原记录。新录音请下载保存。 ");
    }
    const memory = state.records.filter((take) => !take.saved);
    state.records = [
      ...takes.map((take) => ({ ...take, saved: true })),
      ...memory,
    ].sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
  }
  async function save(take) {
    try {
      await read();
      if (blocked) throw Error("原有录音受保护，新录音请下载保存。");
      const connection = await db();
      await new Promise((resolve, reject) => {
        const transaction = connection.transaction("takes", "readwrite");
        const store = transaction.objectStore("takes"),
          request = store.getAll();
        request.onsuccess = () => {
          if (request.result.some((r) => !valid(r))) {
            blocked = true;
            transaction.abort();
            return;
          }
          take.isFirst = !request.result.some(
            (r) => r.chapter === take.chapter && r.paragraph === take.paragraph,
          );
          try {
            store.add(take);
          } catch {
            transaction.abort();
          }
        };
        transaction.oncomplete = resolve;
        transaction.onerror = transaction.onabort = () =>
          reject(Error("录音保存失败，原记录保持不变。请下载本次录音。"));
      });
      take.saved = true;
    } catch (error) {
      state.error = error.message;
      take.saved = false;
    }
    if (!take.saved)
      take.isFirst = !state.records.some(
        (r) => r.chapter === take.chapter && r.paragraph === take.paragraph,
      );
    state.records.push(take);
    state.status = "idle";
    changed();
  }
  function stop() {
    if (state.status === "requesting") {
      pending++;
      state.status = "idle";
      changed();
      return;
    }
    if (!capture || capture.recorder.state === "inactive") return;
    state.status = "saving";
    clearInterval(timer);
    clearTimeout(stopTimer);
    state.elapsed = Math.min(600, (performance.now() - capture.started) / 1000);
    capture.recorder.stop();
    capture.stream.getTracks().forEach((track) => track.stop());
    changed();
  }
  return {
    state,
    async load() {
      try {
        await read();
      } catch (error) {
        state.error = error.message;
      }
      changed();
    },
    async start(chapter, paragraph) {
      if (state.status !== "idle") return;
      if (
        !chapter?.timing?.paragraphs[paragraph] ||
        !chapter.paragraphs[paragraph]
      ) {
        state.error = "请选择有原音定位的背诵段落。";
        changed();
        return;
      }
      if (
        !navigator.mediaDevices?.getUserMedia ||
        typeof MediaRecorder === "undefined"
      ) {
        state.error =
          "当前浏览器无法录音。请用支持录音的浏览器通过 HTTPS 或本机地址打开。";
        changed();
        return;
      }
      releasePlayback();
      const request = ++pending;
      state.status = "requesting";
      state.error = "";
      state.elapsed = 0;
      changed();
      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (request !== pending) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        const recorder = new MediaRecorder(stream),
          chunks = [];
        const context = {
          chapter: chapter.id,
          paragraph,
          audioSha256: chapter.timing.audioSha256,
          textSha256: chapter.timing.textSha256,
          createdAt: Date.now(),
        };
        capture = { recorder, stream, started: performance.now() };
        let bytes = 0,
          failed = false;
        recorder.addEventListener("dataavailable", (event) => {
          if (event.data.size) {
            chunks.push(event.data);
            bytes += event.data.size;
          }
          if (bytes > 24 * 1024 * 1024) {
            state.error = "录音已到大小上限，已停止录制。";
            stop();
          }
        });
        recorder.addEventListener("error", () => {
          failed = true;
          state.error =
            "录音被设备中断，请检查麦克风后重试。已有录音保持不变。";
          stop();
        });
        recorder.addEventListener("stop", () => {
          const duration = Math.min(
            600,
            (performance.now() - capture.started) / 1000,
          );
          clearInterval(timer);
          clearTimeout(stopTimer);
          stream.getTracks().forEach((track) => track.stop());
          capture = null;
          const mimeType = recorder.mimeType || chunks[0]?.type || "audio/webm";
          const take = {
            ...context,
            id: crypto.randomUUID(),
            duration,
            mimeType,
            isFirst: false,
            blob: new Blob(chunks, { type: mimeType }),
          };
          if (failed || !valid(take)) {
            state.status = "idle";
            state.error ||= "没有取得可保存的录音，请重试。";
            changed();
            return;
          }
          save(take);
        });
        recorder.start(1000);
        state.status = "recording";
        changed();
        timer = setInterval(() => {
          state.elapsed = (performance.now() - capture.started) / 1000;
          changed(true);
        }, 1000);
        // ponytail: cap a single take at ten minutes; longer recitations need a streaming recorder.
        stopTimer = setTimeout(stop, 600000);
        stream
          .getTracks()
          .forEach((track) =>
            track.addEventListener("ended", stop, { once: true }),
          );
      } catch (error) {
        stream?.getTracks().forEach((track) => track.stop());
        if (request !== pending) return;
        capture = null;
        state.status = "idle";
        state.error =
          error.name === "NotAllowedError"
            ? "尚未获得麦克风权限，请在浏览器中允许后再点击录音。"
            : error.name === "NotFoundError"
              ? "没有可用麦克风，请连接设备后重试。"
              : "录音无法启动，请检查设备与浏览器权限后重试。";
        changed();
      }
    },
    stop,
    pause() {
      playbackRequest++;
      playback?.pause();
      if (state.activeId !== null) {
        state.activeId = null;
        changed();
      }
    },
    async play(id) {
      const take = state.records.find((r) => r.id === id);
      if (!take || state.status !== "idle") return;
      if (state.activeId === id) {
        playback.pause();
        state.activeId = null;
        changed();
        return;
      }
      releasePlayback();
      if (!playback) {
        playback = new Audio();
        playback.addEventListener("ended", () => {
          state.activeId = null;
          changed();
        });
        playback.addEventListener("error", () => {
          state.error = "这次录音暂时无法播放，可以下载后使用设备播放器。";
          state.activeId = null;
          changed();
        });
      }
      playbackUrl = URL.createObjectURL(take.blob);
      playback.src = playbackUrl;
      const request = playbackRequest;
      try {
        await playback.play();
        if (request !== playbackRequest) return;
        state.activeId = id;
      } catch {
        if (request !== playbackRequest) return;
        state.error = "录音暂时无法播放，可以下载后重试。";
      }
      changed();
    },
    download(id) {
      const take = state.records.find((r) => r.id === id);
      if (!take) return;
      const extension = take.mimeType.includes("mp4")
        ? "m4a"
        : take.mimeType.includes("ogg")
          ? "ogg"
          : "webm";
      return downloadFile(
        `between-${take.chapter}-${take.paragraph + 1}-${take.id}.${extension}`,
        take.blob,
      );
    },
    leave() {
      stop();
      releasePlayback();
    },
  };
}
