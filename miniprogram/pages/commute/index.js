import data from "../../data/catalog.js";
import { hasListenedFully } from "../../domain/session.js";
import { time } from "../../utils/format.js";

// 行舟：九块渡口牌排三行，江面只停靠所选的一个渡口；点船进入歌词式播放页。
Page({
  data: { boards: [], current: "", fleet: [] },
  onShow() {
    const store = getApp().store;
    const last = data.catalog.find((c) => c.id === store.state.active);
    this.setData({ boards: data.collections });
    this.show(this.data.current || last?.collection || data.collections[0].id);
  },
  pick(event) {
    this.show(event.currentTarget.dataset.board);
  },
  show(board) {
    const state = getApp().store.state;
    this.setData({
      current: board,
      fleet: data.catalog
        .filter((c) => c.collection === board)
        .map((c) => {
          const s = state.sessions[c.id];
          return {
            id: c.id,
            titleZh: c.titleZh,
            title: c.title,
            length: time(c.duration),
            state: !s ? "候渡" : hasListenedFully(s, c.duration) ? "已听完" : `已听到 ${time(s.position)}`,
          };
        }),
    });
  },
  ride(event) {
    wx.navigateTo({ url: `/pages/room/index?id=${event.currentTarget.dataset.id}&mode=ride` });
  },
  draw() {
    const pick = data.catalog[Math.floor(Math.random() * data.catalog.length)];
    wx.showModal({
      title: `竹签 · ${pick.titleZh}`,
      content: `全程 ${time(pick.duration)}。登舟听它？`,
      confirmText: "登舟",
      success: (r) => r.confirm && wx.navigateTo({ url: `/pages/room/index?id=${pick.id}&mode=ride` }),
    });
  },
});
