import data from "../../data/catalog.js";
import { time } from "../../utils/format.js";

// 札记：只展示实际保存的记录（生词、未听懂标记、摘录），不推断能力、不计分。
Page({
  data: { words: [], marks: [], clips: 0, blocked: false },
  onShow() {
    const store = getApp().store;
    const state = store.state;
    const title = (id) => data.catalog.find((c) => c.id === id)?.titleZh || id;
    this.setData({
      blocked: store.blocked,
      clips: state.clips.length,
      words: (state.wordContexts || []).map((w, i) => ({
        key: i,
        word: w.word,
        meaning: w.meaning,
        quote: w.sourceQuote,
        source: title(w.chapter),
      })),
      marks: Object.entries(state.sessions)
        .filter(([, s]) => s.marks?.length)
        .map(([id, s]) => ({
          id,
          title: title(id),
          list: s.marks.map((m) => `${time(m.start)}—${time(m.end)}`).join("、"),
        })),
    });
  },
  open(event) {
    wx.navigateTo({ url: `/pages/room/index?id=${event.currentTarget.dataset.id}&stage=1` });
  },
});
