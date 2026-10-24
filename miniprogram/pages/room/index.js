import data from "../../data/catalog.js";
import contents from "../../data/content/index.js";
import { STAGES } from "../../domain/session.js";
import {
  activeSentence,
  activeParagraph,
  activeGroup,
  toggleMark,
  markAt,
  paragraphsForMark,
} from "../../domain/learning.js";
import { time } from "../../utils/format.js";

// 听读室：先听、读懂、再听、背诵四步；mode=ride 时只有歌词式原文（行舟）。
// 进度、标记与阶段写回与 Web 版相同结构的记录；只记录实际操作。
Page({
  data: {
    stages: STAGES,
    stage: 0,
    ride: false,
    configured: true,
    title: "",
    summary: "",
    gist: "",
    lines: [],
    current: -1,
    scrollTo: "",
    marks: [],
    marked: false,
    reading: [],
    passages: [],
    position: 0,
    duration: 0,
    elapsed: "0:00",
    remaining: "0:00",
    paused: true,
    loop: true,
  },
  onLoad(query) {
    const app = getApp();
    const meta = data.catalog.find((c) => c.id === query.id);
    if (!meta) return wx.navigateBack();
    const content = contents[meta.id];
    this.chapter = { ...meta, ...content };
    const session = app.store.session(meta.id);
    if (query.stage) session.stage = Number(query.stage) || 0;
    app.store.state.active = meta.id;
    app.store.save();
    wx.setNavigationBarTitle({ title: meta.titleZh });
    this.setData({
      ride: query.mode === "ride",
      stage: session.stage,
      configured: app.audio.configured,
      title: meta.title,
      summary: content.learning.summary,
      lines: content.timing.sentences.map((s, i) => ({ i, text: s.text, start: s.start })),
      passages: content.learning.passages.map((p) => ({
        ...p,
        text: content.paragraphs[p.paragraph],
        meaning: content.meanings[p.paragraph],
      })),
    });
    this.refreshMarks();
    app.audio.load(meta.id);
    this.unsubscribe = app.audio.subscribe((status) => this.onStatus(status));
  },
  onUnload() {
    this.unsubscribe?.();
  },
  onStatus(status) {
    if (status.chapter?.id !== this.chapter.id) return;
    const c = this.chapter;
    const current = activeSentence(c, status.position);
    const group = c.learning.groups[activeGroup(c, status.position)];
    const patch = {
      position: status.position,
      duration: status.duration,
      elapsed: time(status.position),
      remaining: `-${time(Math.max(0, status.duration - status.position))}`,
      paused: status.paused,
      loop: status.loop,
      marked: markAt(getApp().store.session(c.id), status.position, c.duration) >= 0,
      gist: group?.gist || "开场、停顿或尚未对齐的部分。",
    };
    if (current >= 0 && current !== this.data.current) {
      patch.current = current;
      patch.scrollTo = `line-${Math.max(0, current - 2)}`;
    }
    this.setData(patch);
  },
  refreshMarks() {
    const c = this.chapter;
    const session = getApp().store.session(c.id);
    const indices = [...new Set(session.marks.flatMap((m) => paragraphsForMark(c, m)))].sort((a, b) => a - b);
    this.setData({
      marks: session.marks.map((m, i) => ({ i, label: `${time(m.start)}—${time(m.end)}`, start: m.start })),
      reading: indices.map((i) => ({ i, text: c.paragraphs[i], meaning: c.meanings[i] })),
    });
  },
  stage(event) {
    const n = Number(event.currentTarget.dataset.stage);
    const store = getApp().store;
    const session = store.session(this.chapter.id);
    session.stage = n;
    session.events.push({ type: "stage", stage: n, at: Date.now() });
    store.save();
    this.setData({ stage: n });
  },
  mark() {
    const app = getApp();
    const session = app.store.session(this.chapter.id);
    const added = toggleMark(session, this.chapter, app.audio.position);
    if (added === undefined) return;
    session.events.push({ type: added ? "mark-add" : "mark-remove", stage: session.stage, at: Date.now() });
    app.store.save();
    this.refreshMarks();
    this.setData({ marked: added });
  },
  seekLine(event) {
    getApp().audio.seek(Number(event.currentTarget.dataset.start));
  },
  seekMark(event) {
    getApp().audio.seek(Number(event.currentTarget.dataset.start));
  },
  slide(event) {
    getApp().audio.seek(event.detail.value);
  },
  toggle() {
    getApp().audio.toggle();
  },
  back() {
    getApp().audio.jump(-10);
  },
  forward() {
    getApp().audio.jump(10);
  },
  loop() {
    getApp().audio.toggleLoop();
  },
});
