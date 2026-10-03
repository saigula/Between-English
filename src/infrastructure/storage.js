import { emptyState, migrateV1, validateState } from "../domain/session.js";
export const KEY = "between_listening_v2";
export function createStorage(catalog, storage) {
  let blocked = false,
    message = "",
    raw = null,
    legacyRaw = null;
  let state = emptyState();
  const conflictMessage =
    "另一页面修改了记录，已暂停保存。请先导出本页备份，再刷新读取新记录。";
  function checkConflict() {
    if (storage.getItem(KEY) !== raw) throw Error(conflictMessage);
  }
  try {
    raw = storage.getItem(KEY);
    if (raw !== null) state = validateState(JSON.parse(raw), catalog);
    else {
      const old = storage.getItem("between_listening_v1");
      legacyRaw = old;
      if (old !== null) {
        state = migrateV1(old, catalog);
        message = "已读取上一版的笔记与进度，原记录仍保留。";
      }
    }
  } catch {
    blocked = true;
    message =
      "本地记录异常或存储不可用。为保护数据，已暂停自动保存。请先导出原始记录。";
  }
  return {
    state,
    get message() {
      return message;
    },
    get blocked() {
      return blocked;
    },
    get raw() {
      return raw ?? legacyRaw;
    },
    save(next) {
      if (blocked) return false;
      try {
        validateState(next, catalog);
        checkConflict();
        const serialized = JSON.stringify(next);
        storage.setItem(KEY, serialized);
        raw = serialized;
        message = "已保存到此浏览器";
        return true;
      } catch (error) {
        blocked = true;
        message =
          error.message === conflictMessage
            ? conflictMessage
            : "保存失败。请导出备份，避免丢失本次修改。";
        return false;
      }
    },
    replace(next) {
      validateState(next, catalog);
      try {
        checkConflict();
        const serialized = JSON.stringify(next);
        storage.setItem(KEY, serialized);
        raw = serialized;
        blocked = false;
        message = "已恢复备份";
      } catch (error) {
        blocked = true;
        message =
          error.message === conflictMessage
            ? conflictMessage
            : "恢复失败。原记录仍保留，请先导出备份。";
        throw error;
      }
    },
  };
}
export function download(name, content, type = "application/json") {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
