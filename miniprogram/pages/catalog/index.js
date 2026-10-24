import data from "../../data/catalog.js";
import { filterChapters, DIFFICULTIES } from "../../domain/library.js";
import { time } from "../../utils/format.js";

// 万卷：全部篇目，按九门与时长筛选；筛选只用 Web 版同一个 filterChapters。
Page({
  data: { boards: [], collection: "all", length: "all", list: [], total: 0 },
  onLoad() {
    this.setData({ boards: data.collections, total: data.catalog.length });
    this.refresh();
  },
  pick(event) {
    this.setData(event.currentTarget.dataset);
    this.refresh();
  },
  refresh() {
    const { collection, length } = this.data;
    this.setData({
      list: filterChapters(data.catalog, { collection, length }).map((c) => ({
        id: c.id,
        number: c.number,
        titleZh: c.titleZh,
        title: c.title,
        length: time(c.duration),
        difficulty: DIFFICULTIES[c.difficulty] || "",
      })),
    });
  },
  open(event) {
    wx.navigateTo({ url: `/pages/room/index?id=${event.currentTarget.dataset.id}` });
  },
});
