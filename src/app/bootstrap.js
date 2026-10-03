import { english as englishMarkup } from "../shared/english.js";
import { wordKey, toggleMark } from "../domain/learning.js";
import { mountWelcome } from "../features/welcome/motion.js";
import {
  catalog,
  collections,
  art,
  dictionary,
  loadChapter,
  loadDictionary,
} from "../infrastructure/catalog.js";
import { createStorage, download } from "../infrastructure/storage.js";
import { createPlayer } from "../infrastructure/player.js";
import {
  sessionFor,
  saveAttempt,
  toggleClip,
  validateState,
} from "../domain/session.js";
import { welcome, uiKit } from "../features/welcome/views.js";
import { library, story, browse } from "../features/library/views.js";
import { room, updateRoomPlayback } from "../features/room/views.js";
import { notebook } from "../features/notebook/views.js";
import { about } from "../features/about/views.js";
import { time, pad, routeLink, esc, action } from "../shared/ui.js";
import { shell } from "./shell.js";
import { parseRoute } from "./router.js";
export async function bootstrap() {
  let local;
  try {
    local = window.localStorage;
  } catch {
    local = {
      getItem() {
        throw Error("Unavailable");
      },
    };
  }
  const storage = createStorage(catalog, local);
  let state = storage.state,
    route,
    chapter,
    revealed = false,
    focused = false,
    pendingImport = null,
    toastTimer,
    playback = null,
    selectedWord = null,
    wordOpener = null,
    navigation = 0,
    importRequest = 0;
  document.querySelector("#app").innerHTML = shell();
  const $ = (id) => document.getElementById(id);
  function notify(message) {
    $("toast").textContent = message;
    $("toast").hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => ($("toast").hidden = true), 3500);
  }
  function save() {
    const saved = storage.save(state);
    $("storage-warning").hidden = !storage.blocked;
    $("storage-warning").textContent = storage.message;
    return saved;
  }
  const player = createPlayer(
    (status) => {
      playback = status;
      if (!status.chapter) return;
      $("player").hidden = false;
      document.body.classList.add("has-player");
      $("track-title").textContent = status.chapter.titleZh;
      $("track-title").href = `#/room/${status.chapter.id}`;
      $("track-number").textContent = pad(status.chapter.number);
      $("play").textContent = status.paused ? "播放" : "暂停";
      $("play").setAttribute("aria-label", status.paused ? "播放" : "暂停");
      $("seek").max = status.duration;
      $("seek").value = status.position;
      $("elapsed").textContent = time(status.position);
      $("duration").textContent = time(status.duration);
      $("speed").value = status.rate;
      $("loop").textContent = status.loop ? "整篇循环" : "循环关闭";
      $("loop").setAttribute("aria-pressed", String(status.loop));
      $("audio-status").textContent = status.message;
      if (route?.name === "room" && chapter?.id === status.chapter.id)
        updateRoomPlayback(
          $("main"),
          chapter,
          sessionFor(state, chapter.id),
          status.position,
          status.paused,
        );
    },
    (id, position) => {
      sessionFor(state, id).position = position;
      save();
    },
  );
  let unmountWelcome = () => {};
  function render() {
    unmountWelcome();
    const views = {
      welcome,
      ui: uiKit,
      library,
      catalog: browse,
      story,
      room,
      notebook,
      about,
    };
    $("main").innerHTML =
      views[route.name]?.({
        catalog,
        collections,
        route,
        art,
        state,
        chapter,
        session: route.name === "room" ? sessionFor(state, chapter.id) : null,
        revealed,
        english: (text) =>
          englishMarkup(text, state.words || [], dictionary, (w) =>
            wordKey(w, dictionary),
          ),
      }) ||
      `<section class="not-found"><h1 tabindex="-1">这条小路暂时走不通。</h1><p>篇目可能已调整，回声音馆重新选一段。</p>${routeLink("library", "返回声音馆", "button primary")}</section>`;
    $("main").dataset.route = route.id
      ? `${route.name}/${route.id}`
      : route.name;
    $("main").dataset.location = location.hash;
    $("main").setAttribute("aria-busy", "false");
    document.body.classList.toggle("is-landing", route.name === "welcome");
    unmountWelcome =
      route.name === "welcome" ? mountWelcome($("main")) : () => {};
    document.body.classList.toggle("is-room", route.name === "room");
    document.body.classList.toggle(
      "focus-mode",
      route.name === "room" && focused,
    );
    const focus = document.querySelector('[data-action="focus"]');
    if (focus) {
      focus.setAttribute("aria-pressed", String(focused));
      focus.textContent = focused ? "退出专注" : "专注模式";
    }
    document
      .querySelectorAll(".site-header nav a")
      .forEach((a) =>
        a.setAttribute(
          "aria-current",
          a.hash === `#/${route.name}` ||
            (a.hash === "#/library" && ["room", "story"].includes(route.name))
            ? "page"
            : "false",
        ),
      );
    if (route.name === "room" && playback?.chapter?.id === chapter.id)
      updateRoomPlayback(
        $("main"),
        chapter,
        sessionFor(state, chapter.id),
        playback.position,
        playback.paused,
      );
    document.title = `${chapter?.titleZh || { welcome: "听一个故事", ui: "UI 组件", library: "声音馆", catalog: "全部音频", notebook: "我的摘录", about: "关于句间" }[route.name] || "页面未找到"} · 句间 Between`;
  }
  async function navigate() {
    const request = ++navigation;
    const previousName = route?.name;
    const focusId = document.activeElement?.id;
    route = parseRoute(location.hash, catalog);
    $("word-dialog").close();
    $("vocabulary-dialog").close();
    chapter = catalog.find((c) => c.id === route.id);
    revealed = false;
    const loads = [];
    if (route.name === "room" && !chapter.paragraphs)
      loads.push(loadChapter(chapter.id));
    if (route.name === "notebook") {
      const ids =
        route.view === "attempts"
          ? catalog
              .filter((c) =>
                Object.values(state.sessions[c.id]?.drafts || {}).some(
                  (d) => d.first !== null,
                ),
              )
              .map((c) => c.id)
          : route.view === "notes"
            ? []
            : state.clips.map((c) => c.chapter);
      for (const id of new Set(ids)) {
        if (!catalog.find((c) => c.id === id).paragraphs)
          loads.push(loadChapter(id));
      }
    }
    if (
      route.name === "room" ||
      ((state.words || []).length &&
        ["welcome", "notebook"].includes(route.name))
    ) {
      if (!Object.keys(dictionary).length) loads.push(loadDictionary());
    }
    if (loads.length) {
      unmountWelcome();
      $("main").dataset.route = "loading";
      $("main").setAttribute("aria-busy", "true");
      $("main").innerHTML =
        '<section class="not-found" role="status"><h1 tabindex="-1">正在打开这段故事。</h1><p>正在读取随应用附带的内容。</p></section>';
      document.body.classList.remove("is-landing", "is-room", "focus-mode");
      try {
        await Promise.all(loads);
      } catch (error) {
        if (request !== navigation) return;
        $("main").dataset.route = "error";
        $("main").setAttribute("aria-busy", "false");
        $("main").innerHTML =
          `<section class="not-found"><h1 tabindex="-1">这段故事暂时没能打开。</h1><p>${esc(error.message)}</p>${action("retry-route", "重新读取", "", "button primary")}${routeLink("library", "返回声音馆", "text-link")}</section>`;
        $("main").querySelector("h1")?.focus();
        return;
      }
      if (request !== navigation) return;
    }
    if (route.name === "room") {
      const s = sessionFor(state, chapter.id);
      state.active = chapter.id;
      if (route.passage !== null && route.passage < chapter.paragraphs.length) {
        s.passage = route.passage;
        s.stage = 3;
      }
      player.load(chapter, s.position);
      save();
    }
    render();
    if (
      ["library", "catalog"].includes(route.name) &&
      (previousName === route.name || location.hash.includes("?"))
    ) {
      const form = $("library-filter");
      form.scrollIntoView({ block: "start" });
      ($(focusId) || form).focus({ preventScroll: true });
    } else {
      window.scrollTo(0, 0);
      $("main").querySelector("h1")?.focus({ preventScroll: true });
    }
  }
  function rerenderRoom() {
    const active = document.activeElement;
    const scroll = $("room-content")?.scrollTop || 0;
    render();
    if ($("room-content") && active?.id !== "show-transcript")
      $("room-content").scrollTop = scroll;
    if (active?.id) $(active.id)?.focus({ preventScroll: true });
    else if (active?.dataset.action) {
      const next = [...$("main").querySelectorAll("[data-action]")].find((b) =>
        Object.keys(active.dataset).every(
          (k) => b.dataset[k] === active.dataset[k],
        ),
      );
      (
        next ||
        $("mark-current") ||
        $("main").querySelector(".marks-list summary")
      )?.focus({ preventScroll: true });
    }
  }
  function changeStage(n) {
    const s = sessionFor(state, chapter.id);
    player.clearRange();
    s.stage = n;
    s.events.push({ type: "stage", at: Date.now(), stage: n });
    revealed = false;
    save();
    render();
    document
      .querySelector(`[data-stage="${n}"]`)
      ?.focus({ preventScroll: true });
  }
  function showWord(key) {
    selectedWord = key;
    const entry = Object.hasOwn(dictionary, key) ? dictionary[key] : null;
    const saved = (state.words || []).includes(key);
    $("word-content").innerHTML =
      `<h2 id="word-title">${esc(key)}</h2>${entry ? `<p>${esc(entry.phonetic)}</p><p class="word-senses preserve-space">${esc(entry.senses.join("\n"))}</p><details class="disclosure"><summary>英文释义</summary><p class="preserve-space">${esc(entry.definition)}</p></details>` : "<p>离线词典暂未收录此拼写，没有可显示的释义。</p>"}${action("toggle-word", saved ? "取消生词" : "收录生词", "", "button secondary")}<p class="fine-print">显示 ECDICT 收录的完整词条；词下提示为首条简释，不自动判断语境词义。</p>`;
    if (!$("word-dialog").open) $("word-dialog").showModal();
  }
  const handlers = {
    "retry-route": navigate,
    word: async (b) => {
      const request = navigation;
      wordOpener = b;
      try {
        await loadDictionary();
      } catch (error) {
        if (request === navigation) notify(error.message);
        return;
      }
      if (request !== navigation || !b.isConnected) return;
      if (route.name === "room") {
        const s = sessionFor(state, chapter.id);
        s.events.push({ type: "word-open", stage: s.stage, at: Date.now() });
        save();
      }
      showWord(wordKey(b.dataset.word, dictionary));
    },
    "toggle-word": () => {
      if (!selectedWord) return;
      const disclosures = [...$("main").querySelectorAll("details")].map(
        (d) => d.open,
      );
      state.words ||= [];
      const i = state.words.indexOf(selectedWord);
      if (i < 0) state.words.push(selectedWord);
      else state.words.splice(i, 1);
      if (route.name === "room")
        sessionFor(state, chapter.id).events.push({
          type: i < 0 ? "word-add" : "word-remove",
          stage: sessionFor(state, chapter.id).stage,
          at: Date.now(),
        });
      save();
      if (route.name === "room") rerenderRoom();
      else render();
      $("main")
        .querySelectorAll("details")
        .forEach((d, i) => {
          d.open = disclosures[i] ?? d.open;
        });
      if ($("vocabulary-dialog").open) showVocabulary();
      showWord(selectedWord);
      $("word-content").querySelector('[data-action="toggle-word"]').focus();
    },
    vocabulary: async () => {
      const request = navigation;
      try {
        await loadDictionary();
      } catch (error) {
        if (request === navigation) notify(error.message);
        return;
      }
      if (request !== navigation) return;
      showVocabulary();
      $("vocabulary-dialog").showModal();
    },
    "mark-current": () => {
      const s = sessionFor(state, chapter.id);
      const added = toggleMark(s, chapter, player.position);
      if (added === undefined) return;
      s.events.push({
        type: added ? "mark-add" : "mark-remove",
        at: Date.now(),
        stage: s.stage,
      });
      save();
      rerenderRoom();
    },
    "remove-mark": (b) => {
      const s = sessionFor(state, chapter.id);
      s.marks.splice(Number(b.dataset.index), 1);
      s.events.push({ type: "mark-remove", at: Date.now(), stage: s.stage });
      save();
      rerenderRoom();
    },
    "play-range": async (b) => {
      const s = sessionFor(state, chapter.id);
      const stage = s.stage;
      if (
        await player.playRange(Number(b.dataset.start), Number(b.dataset.end))
      ) {
        s.events.push({ type: "play-range", stage, at: Date.now() });
        save();
      }
    },
    "choose-passage": (b) => {
      sessionFor(state, chapter.id).passage = Number(b.dataset.paragraph);
      revealed = false;
      save();
      rerenderRoom();
    },
    "open-ui-dialog": () => $("ui-dialog").showModal(),
    stage: (b) => changeStage(Number(b.dataset.stage)),
    next: () => changeStage((sessionFor(state, chapter.id).stage + 1) % 4),
    reveal: () => {
      revealed = !revealed;
      if (!revealed) {
        const s = sessionFor(state, chapter.id);
        s.events.push({ type: "reveal", stage: s.stage, at: Date.now() });
        save();
      }
      rerenderRoom();
    },
    collect: (b) => {
      toggleClip(state, chapter.id, Number(b.dataset.paragraph));
      const saved = save();
      rerenderRoom();
      notify(saved ? "摘录已更新" : "摘录暂留在本页，尚未保存。请导出备份。");
    },
    "remove-clip": (b) => {
      toggleClip(state, b.dataset.chapter, Number(b.dataset.paragraph));
      const saved = save();
      render();
      notify(
        saved
          ? "已移除摘录，原文仍保留在篇目中"
          : "本页已移除摘录，尚未保存。请导出备份。",
      );
    },
    attempt: () => {
      if (saveAttempt(sessionFor(state, chapter.id), Date.now())) {
        const saved = save();
        rerenderRoom();
        notify(
          saved
            ? "尝试已保存；首次记录保持不变"
            : "尝试暂留在本页，尚未保存。请导出备份。",
        );
      } else notify("先写下一点你记住的内容");
    },
    focus: () => {
      focused = !focused;
      rerenderRoom();
    },
    play: () => player.toggle(),
    back: () => player.jump(-10),
    forward: () => player.jump(10),
    loop: () => player.loop(),
    export: () => {
      player.flush();
      download("between-backup.json", JSON.stringify(state, null, 2));
    },
    "export-notes": async () => {
      const snapshot = structuredClone(state);
      try {
        await Promise.all(
          [...new Set(snapshot.clips.map((x) => x.chapter))].map(loadChapter),
        );
      } catch (error) {
        notify(error.message);
        return;
      }
      const notes = catalog
        .filter((c) => snapshot.sessions[c.id]?.note)
        .map((c) => `# ${c.titleZh}\n${snapshot.sessions[c.id].note}`);
      const clips = snapshot.clips.map((x) => {
        const c = catalog.find((c) => c.id === x.chapter);
        return `# ${c.titleZh} · 段落 ${x.paragraph + 1}\n${c.paragraphs[x.paragraph]}`;
      });
      download(
        "between-notes.txt",
        [...notes, ...clips].join("\n\n") || "尚未保存摘录或手记。",
        "text/plain;charset=utf-8",
      );
    },
    "export-raw": () =>
      download(
        "between-original-record.txt",
        storage.raw ?? "没有可读取的原始记录",
        "text/plain;charset=utf-8",
      ),
    import: () => $("import-file").click(),
    "cancel-import": () => {
      importRequest++;
      $("confirm-import").close();
      pendingImport = null;
    },
    "confirm-import": async () => {
      if (!pendingImport) return;
      player.pause();
      try {
        storage.replace(pendingImport);
      } catch {
        $("storage-warning").hidden = !storage.blocked;
        $("storage-warning").textContent = storage.message;
        notify("未能保存备份，原记录没有被替换");
        return;
      }
      player.reset();
      $("player").hidden = true;
      document.body.classList.remove("has-player");
      state = pendingImport;
      pendingImport = null;
      $("confirm-import").close();
      $("storage-warning").hidden = true;
      if (state.active) {
        const c = catalog.find((c) => c.id === state.active);
        player.load(c, sessionFor(state, c.id).position);
      }
      await navigate();
      notify("备份已恢复");
    },
  };
  function showVocabulary() {
    $("vocabulary-content").innerHTML = (state.words || []).length
      ? state.words
          .map((w) =>
            action(
              "word",
              `${esc(w)} · ${esc(dictionary[w]?.short || "暂无释义")}`,
              `data-word="${esc(w)}"`,
              "text-button",
            ),
          )
          .join("")
      : "<p>读原文时点击单词，即可查看释义并收录。</p>";
  }
  $("word-dialog").addEventListener("close", () => {
    const active = document.activeElement;
    if (
      $("word-dialog").open ||
      (active !== document.body && !$("word-dialog").contains(active))
    )
      return;
    const scope = $("vocabulary-dialog").open
      ? $("vocabulary-content")
      : $("main");
    (wordOpener?.isConnected
      ? wordOpener
      : [...scope.querySelectorAll("[data-word]")].find(
          (b) => b.dataset.word === selectedWord,
        ) ||
        ($("vocabulary-dialog").open
          ? $("vocabulary-dialog").querySelector("form button")
          : $("main").querySelector("h1"))
    )?.focus({ preventScroll: true });
  });
  $("vocabulary-dialog").addEventListener("close", () => {
    const active = document.activeElement;
    if (
      $("vocabulary-dialog").open ||
      (active !== document.body && !$("vocabulary-dialog").contains(active))
    )
      return;
    $("main")
      .querySelector('[data-action="vocabulary"]')
      ?.focus({ preventScroll: true });
  });
  document.addEventListener("click", (event) => {
    if (event.target.closest(".skip-link")) {
      event.preventDefault();
      $("main").querySelector("h1")?.focus();
      return;
    }
    const b = event.target.closest("[data-action]");
    if (b) handlers[b.dataset.action]?.(b);
  });
  document.addEventListener("input", (event) => {
    const el = event.target;
    if (el.id === "seek") {
      player.seek(Number(el.value));
      return;
    }
    if (!chapter || route.name !== "room") return;
    const s = sessionFor(state, chapter.id);
    if (el.id === "note") {
      s.note = el.value;
      save();
    }
    if (el.id === "draft") {
      s.drafts[s.passage] ||= { first: null, current: "" };
      s.drafts[s.passage].current = el.value;
      save();
    }
  });
  function filterLibrary(form) {
    const data = new FormData(form);
    const params = new URLSearchParams();
    for (const name of [
      "collection",
      "length",
      "q",
      "topic",
      "difficulty",
      "sort",
    ]) {
      const value = String(data.get(name) || "").trim();
      if (value && value !== "all") params.set(name, value);
    }
    if (data.get("started")) params.set("started", "yes");
    location.hash = `#/${route.name === "library" ? "library" : "catalog"}${params.size ? "?" + params.toString() : ""}`;
  }
  document.addEventListener("submit", (event) => {
    if (event.target.id === "library-filter") {
      event.preventDefault();
      filterLibrary(event.target);
    }
  });
  document.addEventListener("change", (event) => {
    if (
      event.target.closest("#library-filter") &&
      event.target.id !== "library-search"
    )
      filterLibrary(event.target.form);
    if (
      route.name === "room" &&
      ["companion", "show-transcript"].includes(event.target.id)
    ) {
      const s = sessionFor(state, chapter.id);
      s[event.target.id === "companion" ? "companion" : "showTranscript"] =
        event.target.checked;
      if (event.target.checked)
        s.events.push({
          type: event.target.id === "companion" ? "companion" : "reveal",
          stage: s.stage,
          at: Date.now(),
        });
      save();
      rerenderRoom();
    }
    if (event.target.id === "speed") player.rate(Number(event.target.value));
    if (event.target.id === "passage") {
      sessionFor(state, chapter.id).passage = Number(event.target.value);
      revealed = false;
      save();
      rerenderRoom();
    }
  });
  $("import-file").addEventListener("change", async (event) => {
    const request = ++importRequest;
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;
    pendingImport = null;
    $("confirm-import").close();
    try {
      if (file.size > 5_000_000) throw Error("备份超过 5 MB，未导入");
      const parsed = validateState(JSON.parse(await file.text()), catalog);
      if (request !== importRequest) return;
      pendingImport = parsed;
      $("import-summary").textContent =
        `这个备份包含 ${Object.keys(parsed.sessions).length} 篇听读记录、${parsed.clips.length} 段摘录、${Object.values(parsed.sessions).reduce((n, s) => n + (s.marks?.length || 0), 0)} 处标记、${parsed.words?.length || 0} 个生词。`;
      $("confirm-import").showModal();
    } catch (error) {
      if (request !== importRequest) return;
      notify(
        error instanceof SyntaxError
          ? "文件不是有效的 JSON 备份"
          : error.message,
      );
    }
  });
  $("confirm-import").addEventListener("cancel", () => {
    importRequest++;
    pendingImport = null;
  });
  window.addEventListener("hashchange", navigate);
  window.addEventListener("pagehide", () => player.flush());
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) player.flush();
  });
  $("storage-warning").hidden = !storage.blocked;
  $("storage-warning").textContent = storage.message;
  await navigate();
}
