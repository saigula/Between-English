import { download, referencedChapters } from "../infrastructure/storage.js";
import {
  validateState,
  migrateV1,
  retireMissing,
  recoverUpdatedContent,
} from "../domain/session.js";

export function createBackupController({
  $,
  catalog,
  legacyCatalog,
  storage,
  getState,
  setState,
  loadChapter,
  notify,
  render,
}) {
  let pendingImport = null;
  let importRequest = 0;

  function exportJson() {
    if (storage.blocked && storage.raw !== null) return exportRaw();
    const snapshot = JSON.stringify(getState(), null, 2);
    download("between-listening-backup.json", snapshot).then(
      (ok) => ok && notify("已导出听读备份"),
      () => notify("导出失败，请重试"),
    );
  }

  function exportRaw() {
    const raw = storage.raw;
    if (raw === null) return notify("当前没有可导出的原始记录");
    download("between-listening-raw.json", raw).then(
      (ok) => ok && notify("已导出原始记录"),
      () => notify("导出失败，请重试"),
    );
  }

  async function handleFileSelect(file) {
    if (!file) return;
    const req = ++importRequest;
    pendingImport = null;
    if (file.size > 5 * 1024 * 1024) {
      notify("备份文件超过 5 MB 上限");
      return;
    }
    try {
      const text = await file.text();
      if (req !== importRequest) return;
      const parsed = JSON.parse(text);
      await Promise.all(referencedChapters(parsed, catalog).map(loadChapter));
      if (req !== importRequest) return;
      let validated;
      try {
        validated =
          parsed?.version === 1
            ? migrateV1(text, catalog)
            : validateState(parsed, catalog);
      } catch {
        validated =
          retireMissing(parsed, catalog) ||
          recoverUpdatedContent(parsed, catalog, legacyCatalog);
      }
      if (!validated) throw Error("备份结构无效");

      pendingImport = validated;
      const sessionsCount = Object.keys(validated.sessions).length;
      const wordsCount =
        (validated.wordContexts?.length || 0) + (validated.words?.length || 0);
      const notesCount = Object.values(validated.sessions).reduce(
        (total, session) => total + (session.sentenceNotes?.length || 0),
        0,
      );
      $("import-summary").textContent =
        `将导入 ${sessionsCount} 篇学习进度、${notesCount} 条原文批注、${validated.clips.length} 段摘录、${wordsCount} 条生词（${validated.wordFavorites?.length || 0} 条收藏）、${validated.favorites?.length || 0} 篇篇目收藏和 ${validated.recitations?.length || 0} 条背诵收藏。`;
      $("confirm-import").showModal();
    } catch (error) {
      pendingImport = null;
      notify(error.message || "备份文件无法导入，原有记录未改动");
    }
  }

  function confirmImport() {
    if (!pendingImport) return;
    try {
      storage.replace(pendingImport);
      setState(pendingImport);
      pendingImport = null;
      $("confirm-import").close();
      notify("已恢复备份");
      render();
    } catch {
      $("confirm-import").close();
      notify("恢复失败，原记录受保护");
    }
  }

  function cancelImport() {
    pendingImport = null;
    if ($("confirm-import").open) $("confirm-import").close();
  }

  return {
    exportJson,
    exportRaw,
    handleFileSelect,
    confirmImport,
    cancelImport,
  };
}
