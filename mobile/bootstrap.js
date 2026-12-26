import { Capacitor } from "@capacitor/core";
import { App } from "@capacitor/app";
import { Directory, Encoding, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";

if (Capacitor.isNativePlatform()) {
  let mirrorChain = Promise.resolve();

  globalThis.__betweenNative = {
    mirrorStorage(key, raw) {
      const safeKey = String(key).replace(/[^a-zA-Z0-9._-]/g, "_");
      mirrorChain = mirrorChain
        .then(() =>
          Filesystem.writeFile({
            path: `storage-mirror/${safeKey}.json`,
            data: raw,
            directory: Directory.Data,
            encoding: Encoding.UTF8,
            recursive: true,
          }),
        )
        .catch(() => {});
      return mirrorChain;
    },
    async restoreStorage(key) {
      const safeKey = String(key).replace(/[^a-zA-Z0-9._-]/g, "_");
      try {
        const result = await Filesystem.readFile({
          path: `storage-mirror/${safeKey}.json`,
          directory: Directory.Data,
          encoding: Encoding.UTF8,
        });
        return typeof result?.data === "string" ? result.data : null;
      } catch {
        return null;
      }
    },
    async saveFile({ name, blob }) {
      const data = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result.split(",")[1]);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
      const safeName = name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const { uri } = await Filesystem.writeFile({
        path: `exports/${crypto.randomUUID()}/${safeName}`,
        data,
        directory: Directory.Cache,
        recursive: true,
      });
      try {
        await Share.share({
          title: name,
          files: [uri],
          dialogTitle: "保存或导出句间文件",
        });
        return true;
      } catch (error) {
        if (/cancel|not shared/i.test(error.message || "")) return false;
        throw error;
      }
    },
  };

  if (Capacitor.getPlatform() === "android") {
    App.addListener("backButton", ({ canGoBack }) => {
      const dialog = document.querySelector("dialog[open]");
      if (dialog) {
        dialog.dispatchEvent(new Event("cancel", { cancelable: true }));
        if (dialog.open) dialog.close();
      } else if (canGoBack) {
        history.back();
      } else {
        App.minimizeApp();
      }
    });
  }
}
