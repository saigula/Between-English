import test from "node:test";
import assert from "node:assert/strict";
import { createPlayer } from "../../src/infrastructure/player.js";
import {
  emptySession,
  mergeListeningRange,
  hasListenedFully,
} from "../../src/domain/session.js";

class AudioFixture extends EventTarget {
  _currentTime = 0;
  duration = NaN;
  readyState = 0;
  paused = true;
  playbackRate = 1;
  loop = false;
  plays = 0;
  loads = 0;
  error = null;
  seeking = false;
  ended = false;
  constructor() {
    super();
    AudioFixture.current = this;
  }
  emit(name) {
    this.dispatchEvent(new Event(name));
  }
  get currentTime() {
    return this._currentTime;
  }
  set currentTime(value) {
    this._currentTime = value;
    this.seeking = true;
    this.emit("seeking");
    this.seeking = false;
    this.ended = false;
    this.emit("seeked");
  }
  advance(seconds, wallSeconds = seconds / this.playbackRate, emit = true) {
    this.clock(wallSeconds);
    this._currentTime += seconds;
    if (emit) this.emit("timeupdate");
  }
  metadata(duration) {
    this.duration = duration;
    this.readyState = 1;
    this.emit("loadedmetadata");
  }
  load() {
    this.loads++;
    this.error = null;
    this._currentTime = 0;
    this.duration = NaN;
    this.readyState = 0;
    this.emit("emptied");
  }
  async play() {
    this.plays++;
    this.paused = false;
    this.ended = false;
    this.readyState = 4;
    this.emit("play");
    this.emit("playing");
  }
  pause() {
    const wasPlaying = !this.paused;
    this.paused = true;
    if (wasPlaying) this.emit("pause");
  }
  removeAttribute(name) {
    if (name === "src") this.src = "";
  }
}
function fixture(t) {
  const previous = globalThis.Audio;
  globalThis.Audio = AudioFixture;
  const updates = [],
    saves = [],
    listens = [],
    sessions = {};
  let clock = 0;
  t.mock.method(performance, "now", () => clock);
  const player = createPlayer(
    (s) => updates.push(s),
    (id, position) => saves.push({ id, position }),
    (id, start, end) => {
      listens.push({ id, start, end });
      mergeListeningRange(
        (sessions[id] ||= emptySession()),
        start,
        end,
        audio.duration,
      );
    },
  );
  const audio = AudioFixture.current;
  audio.clock = (seconds) => (clock += seconds * 1000);
  t.after(() => {
    player.reset();
    if (previous === undefined) delete globalThis.Audio;
    else globalThis.Audio = previous;
  });
  return { player, audio, updates, saves, listens, sessions };
}
const chapter = { id: "a", duration: 100, audio: "assets/a.mp3" };

test("failed same-chapter audio retries at its last position; healthy playback continues", async (t) => {
  const { player, audio, updates } = fixture(t);
  player.load(chapter, 12);
  audio.metadata(100);
  await player.toggle();
  audio.currentTime = 42;
  player.load(chapter, 0);
  assert.equal(audio.loads, 1);
  assert.equal(audio.paused, false);
  audio.error = { code: 3 };
  audio.emit("error");
  assert.match(updates.at(-1).message, /无法读取/);
  player.load(chapter, 0);
  assert.equal(audio.loads, 2);
  assert.equal(player.position, 42);
  assert.equal(updates.at(-1).message, "");
  audio.metadata(100);
  assert.equal(player.position, 42);
  player.load({ ...chapter, id: "b" }, 18);
  audio.error = { code: 4 };
  audio.emit("error");
  player.load({ ...chapter, id: "b" }, 0);
  assert.equal(audio.loads, 4);
  assert.equal(player.position, 18);
});

test("chapter changes never save queued old media positions to new records", async (t) => {
  const { player, audio, updates, saves } = fixture(t);
  player.load(chapter, 12);
  audio.metadata(100);
  await player.toggle();
  audio.currentTime = 60;
  audio.emit("timeupdate");
  player.load(chapter, 0);
  assert.equal(player.position, 60);
  assert.equal(audio.paused, false);

  player.load({ ...chapter, id: "b", duration: 200 }, 8);
  // Simulate queued events with stale HAVE_METADATA before the new metadata event.
  audio.readyState = 1;
  audio.duration = 100;
  audio.currentTime = 60;
  audio.emit("pause");
  audio.emit("timeupdate");
  player.flush();
  assert.equal(player.position, 8);
  assert.equal(updates.at(-1).position, 8);
  assert.equal(
    saves.some((s) => s.id === "b"),
    false,
  );
  assert.equal(saves.at(-1).id, "a");
  assert.equal(saves.at(-1).position, 60);

  player.seek(25);
  audio.metadata(200);
  assert.equal(player.position, 25);
  player.flush();
  assert.deepEqual(saves.at(-1), { id: "b", position: 25 });
});

test("range playback stops at its end, replays, and rejects unavailable ranges", async (t) => {
  const { player, audio, updates } = fixture(t);
  player.load(chapter);
  audio.metadata(100);
  for (const [start, end] of [
    [NaN, 20],
    [-1, 20],
    [20, 10],
    [20, 103],
  ])
    await player.playRange(start, end);
  assert.equal(audio.plays, 0);
  await player.playRange(10, 20);
  assert.equal(audio.currentTime, 10);
  assert.equal(audio.paused, false);
  assert.deepEqual(updates.at(-1).range, { start: 10, end: 20 });
  audio.currentTime = 20.5;
  audio.emit("timeupdate");
  assert.equal(audio.paused, true);
  assert.equal(audio.currentTime, 20);
  await player.toggle();
  assert.equal(audio.currentTime, 10);
  player.clearRange();
  assert.equal(updates.at(-1).range, null);
  assert.equal(updates.at(-1).message, "");
  player.pause();
});

test("a fragment requested before metadata plays from its source boundary", async (t) => {
  const { player, audio, updates } = fixture(t);
  player.load(chapter, 1);
  const playback = player.playRange(90, 100);
  assert.equal(audio.plays, 1);
  assert.equal(player.position, 90);
  audio.metadata(99.8);
  assert.equal(await playback, true);
  assert.equal(audio.currentTime, 90);
  assert.deepEqual(updates.at(-1).range, { start: 90, end: 99.8 });
  audio.advance(10);
  assert.equal(audio.paused, true);
  assert.equal(audio.currentTime, 99.8);
});

test("repeat stays within the selected range and resets on full playback or chapter change", async (t) => {
  const { player, audio, updates } = fixture(t);
  player.load(chapter);
  player.seek(12, { start: 10, end: 20 });
  audio.metadata(100);
  assert.equal(audio.currentTime, 12);
  assert.equal(audio.paused, true);
  await player.toggle();
  audio.currentTime = 20.1;
  audio.emit("timeupdate");
  assert.equal(audio.currentTime, 10);
  assert.equal(audio.paused, false);
  assert.equal(audio.loop, false);
  assert.equal(updates.at(-1).rangeLoop, true);
  player.setWholeLoop(false);
  assert.equal(audio.paused, false);
  assert.equal(updates.at(-1).range, null);
  assert.equal(updates.at(-1).rangeLoop, false);
  assert.equal(updates.at(-1).loop, false);
  player.seek(92, { start: 90, end: 100 });
  audio.paused = true;
  audio.currentTime = 100;
  audio.emit("ended");
  await Promise.resolve();
  assert.equal(audio.currentTime, 90);
  assert.equal(audio.paused, false);
  player.load({ ...chapter, id: "b" });
  assert.equal(updates.at(-1).range, null);
  assert.equal(updates.at(-1).rangeLoop, false);
});

test("source replay waits for native metadata and fails on an audio error", async (t) => {
  const { player, audio } = fixture(t);
  player.load(chapter);
  const loading = player.whenReady();
  audio.metadata(100);
  await loading;
  player.load({ ...chapter, id: "b" });
  const failed = player.whenReady();
  audio.error = { code: 4 };
  audio.emit("error");
  await assert.rejects(failed, /未能加载/);
});

test("seeking to the end or receiving ended alone never proves a full listen", async (t) => {
  const { player, audio, sessions, listens } = fixture(t);
  player.load(chapter);
  audio.metadata(100);
  player.seek(100);
  audio.paused = true;
  audio.ended = true;
  audio.emit("ended");
  assert.deepEqual(listens, []);
  assert.equal(hasListenedFully(sessions.a || emptySession(), 100), false);
  player.seek(0);
  await player.toggle();
  audio._currentTime = 100; // A discontinuity before a queued seek event.
  audio.emit("timeupdate");
  audio.emit("ended");
  assert.deepEqual(listens, []);
});

test("a play request without native playing does not create listening evidence", (t) => {
  const { player, audio, listens } = fixture(t);
  player.load(chapter);
  audio.metadata(100);
  audio.paused = false;
  audio.readyState = 4;
  audio.emit("play");
  audio.advance(100);
  audio.paused = true;
  audio.ended = true;
  audio.emit("ended");
  assert.deepEqual(listens, []);
});

test("real continuous playback accumulates across route reloads and native ending", async (t) => {
  const { player, audio, sessions } = fixture(t);
  player.load(chapter);
  audio.metadata(100);
  await player.toggle();
  audio.advance(40);
  player.load(chapter, 0); // Revisiting the room must preserve current playback.
  assert.equal(audio.loads, 1);
  audio.advance(59.9);
  audio.advance(0.1, 0.1, false);
  audio.paused = true;
  audio.ended = true;
  audio.emit("ended");
  assert.deepEqual(sessions.a.listenRanges, [{ start: 0, end: 100 }]);
  assert.equal(hasListenedFully(sessions.a, 100), true);
});

test("seek gaps remain unheard while replaying them can complete coverage", async (t) => {
  const { player, audio, sessions } = fixture(t);
  player.load(chapter);
  audio.metadata(100);
  await player.toggle();
  audio.advance(20);
  audio.currentTime = 50; // Native seeking/seeked also reset continuity.
  audio.advance(50);
  assert.deepEqual(sessions.a.listenRanges, [
    { start: 0, end: 20 },
    { start: 50, end: 100 },
  ]);
  assert.equal(hasListenedFully(sessions.a, 100), false);
  player.seek(20);
  audio.advance(30);
  assert.equal(hasListenedFully(sessions.a, 100), true);
});

test("native playback rate changes and final flush or pause retain actual advance", async (t) => {
  const { player, audio, sessions } = fixture(t);
  player.load(chapter);
  audio.metadata(100);
  await player.toggle();
  audio.advance(15, 15, false);
  audio.playbackRate = 1.3;
  audio.emit("ratechange");
  audio.advance(26, 20);
  player.rate(0.7);
  assert.equal(audio.playbackRate, 0.7);
  player.rate(1.5);
  assert.equal(audio.playbackRate, 0.7);
  audio.emit("ratechange");
  audio.advance(28, 40, false);
  player.flush();
  assert.deepEqual(sessions.a.listenRanges, [{ start: 0, end: 69 }]);
  audio.advance(31, 31 / 0.7, false);
  audio.pause();
  assert.equal(hasListenedFully(sessions.a, 100), true);
});

test("range repetition and replay jumps count the played range without filling outside it", async (t) => {
  const { player, audio, sessions } = fixture(t);
  player.load(chapter);
  audio.metadata(100);
  player.seek(10, { start: 10, end: 20 });
  await player.toggle();
  audio.advance(10);
  assert.equal(audio.currentTime, 10);
  audio.advance(10);
  assert.deepEqual(sessions.a.listenRanges, [{ start: 10, end: 20 }]);
  assert.equal(hasListenedFully(sessions.a, 100), false);
  await player.playRange(10, 20);
  audio.advance(10);
  assert.equal(audio.paused, true);
  await player.toggle();
  audio.advance(5);
  player.pause();
  assert.deepEqual(sessions.a.listenRanges, [{ start: 10, end: 20 }]);
});

test("waiting and chapter replacement cannot attribute gaps or old audio to a new chapter", async (t) => {
  const { player, audio, sessions, listens } = fixture(t);
  player.load(chapter);
  audio.metadata(100);
  await player.toggle();
  audio.advance(10);
  audio.emit("waiting");
  audio.advance(20); // No native playing event means no listening evidence.
  audio.emit("playing");
  audio.advance(10);
  player.load({ ...chapter, id: "b" }, 60);
  audio.readyState = 4;
  audio.duration = 100;
  audio._currentTime = 90;
  audio.emit("playing");
  audio.emit("timeupdate");
  player.flush();
  assert.equal(
    listens.some(({ id }) => id === "b"),
    false,
  );
  assert.deepEqual(sessions.a.listenRanges, [
    { start: 0, end: 10 },
    { start: 30, end: 40 },
  ]);
  audio.metadata(100);
  await player.toggle();
  audio.advance(40);
  assert.deepEqual(sessions.b.listenRanges, [{ start: 60, end: 100 }]);
  assert.equal(hasListenedFully(sessions.b, 100), false);
});

test("whole-chapter loop is on by default and keeps the final listening sample", async (t) => {
  const { player, audio, sessions, updates } = fixture(t);
  player.load(chapter);
  audio.metadata(100);
  assert.equal(updates.at(-1).loop, true);
  await player.toggle();
  audio.advance(99.9);
  audio.advance(0.1, 0.1, false);
  audio.paused = true;
  audio.ended = true;
  audio.emit("ended");
  await Promise.resolve();
  assert.deepEqual(sessions.a.listenRanges, [{ start: 0, end: 100 }]);
  assert.equal(audio.currentTime, 0);
  assert.equal(audio.paused, false);
  player.setWholeLoop(false);
  assert.equal(updates.at(-1).loop, false);
  audio.advance(100);
  audio.paused = true;
  audio.ended = true;
  audio.emit("ended");
  await Promise.resolve();
  assert.equal(audio.paused, true);
});

test("media session and native bridge deduplicate repeated timeupdates and notify range end", async (t) => {
  const nativeCalls = [];
  let metadataConstructed = 0;
  const prevCap = globalThis.Capacitor;
  const prevMeta = globalThis.MediaMetadata;
  const prevNav = globalThis.navigator;
  globalThis.Capacitor = {
    Plugins: {
      BackgroundAudio: {
        setPlaying(payload) {
          nativeCalls.push(payload);
        },
      },
    },
  };
  globalThis.MediaMetadata = class {
    constructor(init) {
      metadataConstructed++;
      Object.assign(this, init);
    }
  };
  const mediaSession = {
    metadata: null,
    playbackState: "none",
    setActionHandler() {},
    setPositionState() {},
  };
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: { mediaSession },
  });
  const previousAudio = globalThis.Audio;
  globalThis.Audio = AudioFixture;
  let rangeEnded = 0;
  let clock = 0;
  t.mock.method(performance, "now", () => clock);
  const player = createPlayer(
    () => {},
    () => {},
    () => {},
    () => rangeEnded++,
  );
  const audio = AudioFixture.current;
  audio.clock = (s) => (clock += s * 1000);
  t.after(() => {
    player.reset();
    globalThis.Audio = previousAudio;
    if (prevCap === undefined) delete globalThis.Capacitor;
    else globalThis.Capacitor = prevCap;
    if (prevMeta === undefined) delete globalThis.MediaMetadata;
    else globalThis.MediaMetadata = prevMeta;
    Object.defineProperty(globalThis, "navigator", {
      configurable: true,
      value: prevNav,
    });
  });

  player.load({ ...chapter, titleZh: "测试篇" });
  audio.metadata(100);
  await player.toggle();
  const callsAfterPlay = nativeCalls.length;
  const metaAfterPlay = metadataConstructed;
  for (let i = 0; i < 10; i++) audio.advance(0.25);
  assert.equal(nativeCalls.length, callsAfterPlay);
  assert.equal(metadataConstructed, metaAfterPlay);

  await player.playRange(5, 8);
  audio.advance(3.1);
  assert.equal(rangeEnded, 1);
});
