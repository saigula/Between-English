import data from "../../data/catalog.js";
import { boards } from "../../domain/library.js";
import { time } from "../../utils/format.js";

// 书斋：九门书橱，三乘三，每格一门；点书进听读室。
Page({
  data: { boards: [], resume: null },
  onShow() {
    const store = getApp().store;
    const active = data.catalog.find((c) => c.id === store.state.active);
    this.setData({
      resume: active
        ? { id: active.id, titleZh: active.titleZh, at: time(store.state.sessions[active.id]?.position) }
        : null,
      boards: boards(data.catalog, data.collections).map((b) => ({
        id: b.id,
        label: b.label,
        title: b.title,
        books: b.chapters.map((c) => ({ id: c.id, titleZh: c.titleZh, length: time(c.duration) })),
      })),
    });
  },
  open(event) {
    wx.navigateTo({ url: `/pages/room/index?id=${event.currentTarget.dataset.id}` });
  },
});
