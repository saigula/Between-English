import test from "node:test";
import assert from "node:assert/strict";
import { createPlayer } from "../../src/infrastructure/player.js";

class AudioFixture extends EventTarget {
  currentTime = 0;
  duration = NaN;
  readyState = 0;
  paused = true;
  playbackRate = 1;
  loop = false;
  plays = 0;
  loads = 0;
  error = null;
  constructor() {
    super();
    AudioFixture.current = this;
  }
  emit(name) {
    this.dispatchEvent(new Event(name));
  }
  metadata(duration) {
    this.duration = duration;
    this.readyState = 1;
    this.emit("loadedmetadata");
  }
  load() {
    this.loads++;
    this.error = null;
    this.currentTime = 0;
    this.duration = NaN;
    this.readyState = 0;
  }
  async play() {
    this.plays++;
    this.paused = false;
    this.emit("play");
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
    saves = [];
  const player = createPlayer(
    (s) => updates.push(s),
    (id, position) => saves.push({ id, position }),
  );
  t.after(() => {
    player.reset();
    if (previous === undefined) delete globalThis.Audio;
    else globalThis.Audio = previous;
  });
  return { player, audio: AudioFixture.current, updates, saves };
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
  await player.playRange(10, 20);
  assert.equal(audio.plays, 0);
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
