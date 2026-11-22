// Native wrappers provide a system save/share sheet; browsers keep normal downloads.
export async function downloadFile(name, blob) {
  if (globalThis.__betweenNative?.saveFile) {
    try {
      return await globalThis.__betweenNative.saveFile({ name, blob });
    } catch {
      globalThis.alert("文件未能导出。原有记录仍保存在本机，请稍后重试。");
      return false;
    }
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}
