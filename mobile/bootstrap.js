import { Capacitor } from "@capacitor/core";
import { App } from "@capacitor/app";
import { Directory, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";

if (Capacitor.isNativePlatform()) {
  globalThis.__betweenNative = {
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
