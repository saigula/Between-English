import { activeSentence } from "../domain/learning.js";
import { SLEEP_MINUTES } from "../domain/playback.js";
import { mergeListeningRange, sessionFor } from "../domain/session.js";
import { createPlayer } from "../infrastructure/player.js";
import { updateListenPlayback } from "../features/listen/views.js";
import { createSubtitlePlayback } from "../features/listen/subtitles.js";
import { updateStudyPlayback } from "../features/study/views.js";
import { time, updatePlayControl } from "../shared/ui.js";

export function createPlaybackController({
  $,
  catalog,
  practice,
  getRoute,
  getChapter,
  setChapter,
  getState,
  getNavId,
  loadChapter,
  save,
  notify,
}) {
  let playback = null;
  let sleepTimer = null;
  let sleepMinutes = practice.sleepMinutes;
  let studyRangeId = 0;
  let markQueue = null;
  let markQueueRun = 0;

  const subtitles = createSubtitlePlayback(() => player.position);

  function cancelMarkQueue() {
    markQueue = null;
  }

  async function playMarkAt(queue, index) {
    if (!markQueue || markQueue.runId !== queue.runId) return;
    if (index >= queue.items.length) {
      markQueue = null;
      notify("已连续回听全部书签");
      return;
    }
    queue.index = index;
    const item = queue.items[index];
    const loaded = await loadChapter(item.chapterId).catch(() => null);
    if (!loaded || !markQueue || markQueue.runId !== queue.runId) return;
    setChapter(loaded);
    player.load(loaded, item.start);
    await player.whenReady().catch(() => {});
    if (!markQueue || markQueue.runId !== queue.runId) return;
    player.playRange(item.start, item.end);
  }

  function updateMiniPlayer(status = playback) {
    const route = getRoute();
    const show =
      status?.chapter && route && !["listen", "study"].includes(route.name);
    $("mini-player").hidden = !show;
    document.body.classList.toggle("has-mini-player", !!show);
    if (!show) return;
    const c = status.chapter;
    $("mini-chapter").textContent = c.titleZh;
    $("mini-title").href = `#/listen/${c.id}`;
    $("mini-sub").textContent =
      `${time(status.position)} / ${time(status.duration)}`;
    updatePlayControl($("mini-play"), status.paused);
  }

  const player = createPlayer(
    (status) => {
      playback = status;
      const route = getRoute();
      const chapter = getChapter();
      if (route?.name === "listen" && chapter?.id === status.chapter?.id) {
        updateListenPlayback(
          $("main"),
          chapter,
          sessionFor(getState(), chapter.id),
          status,
        );
        subtitles.sync(status);
      }
      if (route?.name === "study" && chapter?.id === status.chapter?.id) {
        updateStudyPlayback($("main"), status);
      }
      updateMiniPlayer(status);
    },
    (id, pos) => {
      sessionFor(getState(), id).position = pos;
      save();
    },
    (id, start, end) =>
      mergeListeningRange(
        sessionFor(getState(), id),
        start,
        end,
        catalog.find((c) => c.id === id)?.duration || 0,
      ),
    () => {
      if (markQueue) playMarkAt(markQueue, markQueue.index + 1);
    },
  );

  player.rate(practice.rate);
  player.setWholeLoop(practice.wholeLoop);

  function setSleep(minutes, remainingMs = null) {
    clearTimeout(sleepTimer);
    sleepMinutes = minutes;
    const select = $("listen-sleep");
    if (select) select.value = String(minutes);
    const delay =
      remainingMs !== null ? remainingMs : minutes > 0 ? minutes * 60_000 : 0;
    if (minutes > 0 && delay > 0) {
      sleepTimer = setTimeout(() => {
        player.pause();
        setSleep(0);
        notify("睡眠定时已到，已自动暂停");
      }, delay);
    }
    if (remainingMs === null) practice.setSleepMinutes(minutes);
  }
  if (sleepMinutes && practice.sleepRemainingMs > 0)
    setSleep(sleepMinutes, practice.sleepRemainingMs);

  function seekListening(position, repeat = playback?.rangeLoop) {
    const chapter = getChapter();
    const sentences = chapter?.timing?.sentences;
    const sentence = repeat
      ? (sentences?.find((item) => position < item.end) ?? sentences?.at(-1))
      : null;
    player.seek(position, sentence);
  }

  function jumpPlayback(delta) {
    if (getRoute()?.name === "listen") seekListening(player.position + delta);
    else player.jump(delta);
  }

  function stepSentence(delta) {
    const chapter = getChapter();
    if (!chapter?.timing?.sentences?.length) {
      player.jump(delta * 8);
      return;
    }
    const list = chapter.timing.sentences;
    const cur = activeSentence(chapter, player.position);
    const nextIdx =
      cur < 0
        ? delta > 0
          ? 0
          : list.length - 1
        : (cur + delta + list.length) % list.length;
    if (getRoute()?.name === "listen") seekListening(list[nextIdx].start);
    else player.seek(list[nextIdx].start);
  }

  async function playStudyRange(actEl) {
    const chapter = getChapter();
    if (!chapter || getRoute()?.name !== "study") return;
    cancelMarkQueue();
    const index = Number(actEl.dataset.index);
    const span =
      actEl.dataset.kind === "sentence"
        ? chapter.timing.sentences?.[index]
        : chapter.timing.paragraphs?.[index];
    if (!span) return;
    const request = ++studyRangeId;
    const view = getNavId();
    if (actEl.dataset.state === "playing") {
      player.pause();
      return;
    }
    player.load(chapter, span.start);
    const played = await player.playRange(span.start, span.end);
    if (played === false && request === studyRangeId && view === getNavId())
      notify("暂时无法播放这个片段，请重试");
  }

  async function playReviewRange(actEl) {
    cancelMarkQueue();
    const cid = actEl.dataset.chapter;
    const request = getNavId();
    const loaded = await loadChapter(cid).catch(() => null);
    if (!loaded || request !== getNavId()) return;
    setChapter(loaded);
    player.load(loaded, 0);
    await player.whenReady().catch(() => {});
    if (request !== getNavId()) return;
    const range =
      actEl.dataset.kind === "sentence"
        ? loaded.timing?.sentences?.[Number(actEl.dataset.index)]
        : loaded.timing?.paragraphs?.[
            Number(actEl.dataset.index ?? actEl.dataset.paragraph)
          ];
    const start =
      actEl.dataset.start !== undefined
        ? Number(actEl.dataset.start)
        : range?.start;
    const end =
      actEl.dataset.end !== undefined ? Number(actEl.dataset.end) : range?.end;
    if (Number.isFinite(start) && Number.isFinite(end)) {
      player.playRange(start, end);
    }
  }

  function playMarkedRadio() {
    const state = getState();
    const items = catalog.flatMap((c) =>
      (state.sessions[c.id]?.marks || []).map((m) => ({
        chapterId: c.id,
        start: m.start,
        end: m.end,
      })),
    );
    if (!items.length) return;
    const queue = { items, index: 0, runId: ++markQueueRun };
    markQueue = queue;
    playMarkAt(queue, 0);
  }

  return {
    player,
    subtitles,
    get playback() {
      return playback;
    },
    get sleepMinutes() {
      return sleepMinutes;
    },
    setSleep,
    sleepChoices: SLEEP_MINUTES,
    cancelMarkQueue,
    updateMiniPlayer,
    seekListening,
    jumpPlayback,
    stepSentence,
    playStudyRange,
    playReviewRange,
    playMarkedRadio,
    closePlayer() {
      cancelMarkQueue();
      player.reset();
      playback = null;
      updateMiniPlayer(null);
    },
  };
}
