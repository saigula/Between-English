export function createStorage({ key, engine, content, storage }) {
  let blocked = false,
    message = "";
  return {
    load() {
      try {
        const raw = storage().getItem(key);
        return raw
          ? engine.validateState(JSON.parse(raw), content)
          : engine.fresh();
      } catch (error) {
        blocked = true;
        message =
          "原存档暂时无法读取，已保护原数据。请先导出原存档，再尝试导入有效备份。";
        return engine.fresh();
      }
    },
    save(state) {
      if (blocked) return false;
      try {
        const encoded = JSON.stringify(state);
        if (new TextEncoder().encode(encoded).length > 12e6)
          throw Error("capacity");
        storage().setItem(key, encoded);
        message = "";
        return true;
      } catch (error) {
        message = "浏览器暂时无法保存。当前内容仍在内存中，请在离开前导出。";
        return false;
      }
    },
    replace(state) {
      try {
        const encoded = JSON.stringify(state);
        if (new TextEncoder().encode(encoded).length > 12e6)
          throw Error("capacity");
        storage().setItem(key, encoded);
        blocked = false;
        message = "";
        return true;
      } catch (error) {
        message = "替换未成功，原记录未被主动删除。请先导出备份。";
        return false;
      }
    },
    original() {
      try {
        return storage().getItem(key);
      } catch (error) {
        return null;
      }
    },
    get message() {
      return message;
    },
    get blocked() {
      return blocked;
    },
  };
}
