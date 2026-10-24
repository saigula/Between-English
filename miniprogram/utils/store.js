import { emptyState, validateState, sessionFor } from "../domain/session.js";
import data from "../data/catalog.js";

// 与 Web 版同一个 key 与结构（between_listening_v2）。读到损坏或不合法的记录时只读，不覆盖。
const KEY = "between_listening_v2";

export function createStore() {
  let blocked = false;
  let state = emptyState();
  try {
    const raw = wx.getStorageSync(KEY);
    if (raw) state = validateState(JSON.parse(raw), data.catalog);
  } catch (error) {
    blocked = true;
    state = emptyState();
  }
  return {
    get state() {
      return state;
    },
    get blocked() {
      return blocked;
    },
    session(id) {
      return sessionFor(state, id);
    },
    save() {
      if (blocked) return false;
      try {
        wx.setStorageSync(KEY, JSON.stringify(state));
        return true;
      } catch (error) {
        return false;
      }
    },
  };
}
