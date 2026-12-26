import {
  emptyState,
  migrateV1,
  recoverUpdatedContent,
  retireMissing,
  validateState,
} from "../domain/session.js";
import { downloadFile } from "./files.js";
export const KEY = "between_listening_v2";
// 归档迁移前的原始记录只写入一次，之后从不改写。
export const ARCHIVE_KEY = "between_listening_v2_before_archive";
export const CONTENT_ARCHIVE_KEY = "between_listening_v2_before_270";

export function referencedChapters(value, catalog) {
  const ids = new Set(
    ["wordContexts", "recitations"].flatMap((field) =>
      Array.isArray(value?.[field])
        ? value[field].map((entry) => entry?.chapter)
        : [],
    ),
  );
  for (const [id, session] of Object.entries(value?.sessions || {}))
    if (Array.isArray(session?.sentenceNotes) && session.sentenceNotes.length)
      ids.add(id);
  return catalog.filter((chapter) => ids.has(chapter.id)).map((c) => c.id);
}

export function storedSourceChapters(storage, catalog) {
  try {
    return referencedChapters(safeParse(storage.getItem(KEY)), catalog);
  } catch {
    return [];
  }
}

export async function hydrateNativeStorage(storage) {
  if (!globalThis.__betweenNative?.restoreStorage) return false;
  try {
    if (storage.getItem(KEY) !== null) return false;
    const restored = await globalThis.__betweenNative.restoreStorage(KEY);
    if (typeof restored === "string" && restored.length > 0) {
      storage.setItem(KEY, restored);
      return true;
    }
  } catch {
    /* keep normal Web storage behavior if native mirror is unavailable */
  }
  return false;
}

export function createStorage(catalog, storage, previous = []) {
  let blocked = false,
    message = "",
    notice = "",
    unarchived = null,
    raw = null,
    legacyRaw = null;
  let state = emptyState();
  const conflictMessage =
    "另一页面修改了记录，已暂停保存。请先导出本页备份，再刷新读取新记录。";
  function write(next) {
    const serialized = JSON.stringify(next);
    if (unarchived !== null) {
      const archived = storage.getItem(unarchived);
      if (archived === null) storage.setItem(unarchived, raw);
      else if (unarchived === CONTENT_ARCHIVE_KEY && archived !== raw)
        throw Error("已有另一份旧版原始记录，无法自动更新。");
      checkConflict();
    }
    storage.setItem(KEY, serialized);
    raw = serialized;
    unarchived = null;
    try {
      globalThis.__betweenNative?.mirrorStorage?.(KEY, serialized);
    } catch {
      /* ignore mirror errors; Web storage remains authoritative */
    }
  }
  function checkConflict() {
    if (storage.getItem(KEY) !== raw) throw Error(conflictMessage);
  }
  let storageRead = false;
  try {
    raw = storage.getItem(KEY);
    storageRead = true;
    if (raw !== null) state = validateState(JSON.parse(raw), catalog);
    else {
      storageRead = false;
      const old = storage.getItem("between_listening_v1");
      storageRead = true;
      legacyRaw = old;
      if (old !== null) {
        state = migrateV1(old, catalog);
        message = "已读取上一版的笔记与进度，原记录仍保留。";
      }
    }
  } catch (error) {
    const parsed = safeParse(raw);
    const kept = retireMissing(parsed, catalog);
    const updated = !kept && recoverUpdatedContent(parsed, catalog, previous);
    if (kept) {
      state = kept;
      unarchived = ARCHIVE_KEY;
      notice = "下架篇目的学习记录已归档，原始记录已保留。";
    } else if (updated) {
      state = updated;
      unarchived = CONTENT_ARCHIVE_KEY;
      notice = "已恢复保存。受新版内容影响的旧进度已归档，原有笔记已保留。";
    } else {
      blocked = true;
      message = storageRead
        ? "本机记录无法通过校验，已暂停保存。"
        : "暂时无法读取本机存储，已暂停保存。";
      if (storageRead && error instanceof SyntaxError)
        message = "本机记录格式损坏，已暂停保存。";
    }
  }
  return {
    state,
    get message() {
      return message;
    },
    get notice() {
      return notice;
    },
    get blocked() {
      return blocked;
    },
    get recoveryPending() {
      return unarchived !== null;
    },
    get raw() {
      return raw ?? legacyRaw;
    },
    save(next) {
      if (blocked) return false;
      try {
        validateState(next, catalog);
      } catch {
        message = "本次修改无效，已有记录仍保留。";
        return false;
      }
      try {
        checkConflict();
        write(next);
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
        write(next);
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
function safeParse(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
export function download(name, content, type = "application/json") {
  return downloadFile(name, new Blob([content], { type }));
}
