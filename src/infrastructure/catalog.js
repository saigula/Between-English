import manifest from "../../build/content-manifest.json";

export const art = manifest.art;
export const collections = manifest.collections;
export const catalog = manifest.catalog.map((c) => ({
  ...c,
  book: collections.find((b) => b.id === c.collection),
}));
export const dictionary = Object.create(null);
const requests = new Map();

// Classic local scripts also work under file://; fetch and module imports do not.
function loadContent(resource, validate) {
  if (requests.has(resource.key)) return requests.get(resource.key);
  const request = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    const registry = (globalThis.__betweenContent ||= Object.create(null));
    let settled = false;
    const finish = (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      script.onload = script.onerror = null;
      script.remove();
      const payload = registry[resource.key];
      delete registry[resource.key];
      try {
        if (error) throw error;
        validate(payload);
        resolve(payload);
      } catch (failure) {
        requests.delete(resource.key);
        reject(failure);
      }
    };
    const timer = setTimeout(
      () => finish(Error("内容读取超时，请重试。")),
      20000,
    );
    script.src = resource.path;
    script.onload = () => finish();
    script.onerror = () =>
      finish(Error("内容文件无法读取，请确认完整保留应用文件夹。"));
    document.head.append(script);
  });
  requests.set(resource.key, request);
  return request;
}

const record = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const range = (v, duration) =>
  record(v) &&
  Number.isFinite(v.start) &&
  Number.isFinite(v.end) &&
  v.start >= 0 &&
  v.end > v.start &&
  v.end <= duration;

export async function loadChapter(id) {
  const chapter = catalog.find((c) => c.id === id);
  if (!chapter) throw Error("这个篇目暂不可用。");
  if (chapter.paragraphs) return chapter;
  const payload = await loadContent(manifest.chapters[id], (data) => {
    if (
      !record(data) ||
      data.id !== id ||
      !Array.isArray(data.paragraphs) ||
      data.paragraphs.length !== chapter.paragraphCount ||
      data.paragraphs.some((p) => typeof p !== "string" || !p.trim()) ||
      !record(data.learning) ||
      typeof data.learning.summary !== "string" ||
      !data.learning.summary.length ||
      data.learning.summary.length > 100 ||
      !Array.isArray(data.learning.groups) ||
      !data.learning.groups.length ||
      !record(data.timing) ||
      !Array.isArray(data.timing.paragraphs) ||
      data.timing.paragraphs.length !== chapter.paragraphCount
    )
      throw Error("篇目内容不完整，请重新获取完整应用文件夹。");
    let cursor = 0,
      end = 0;
    for (const p of data.timing.paragraphs) {
      if (p === null) continue;
      if (!range(p, chapter.duration) || p.start < end)
        throw Error("篇目时间轴无效。");
      end = p.end;
    }
    end = 0;
    for (const g of data.learning.groups) {
      if (
        !record(g) ||
        g.from !== cursor ||
        !Number.isInteger(g.to) ||
        g.to <= g.from ||
        g.to > chapter.paragraphCount ||
        typeof g.gist !== "string" ||
        !g.gist.length ||
        g.gist.length > 30 ||
        !range(g, chapter.duration) ||
        g.start < end
      )
        throw Error("篇目分段无效。");
      cursor = g.to;
      end = g.end;
    }
    if (cursor !== chapter.paragraphCount) throw Error("篇目分段不完整。");
  });
  Object.assign(chapter, {
    paragraphs: payload.paragraphs,
    timing: payload.timing,
    learning: payload.learning,
  });
  return chapter;
}

export async function loadDictionary() {
  if (Object.keys(dictionary).length) return dictionary;
  const payload = await loadContent(manifest.dictionary, (data) => {
    if (
      !record(data) ||
      !Object.keys(data).length ||
      Object.entries(data).some(
        ([key, entry]) =>
          !/^[a-z]+(?:'[a-z]+)?$/.test(key) ||
          !record(entry) ||
          typeof entry.short !== "string" ||
          !entry.short.trim() ||
          !Array.isArray(entry.senses) ||
          !entry.senses.length ||
          entry.senses.some((s) => typeof s !== "string" || !s.trim()) ||
          typeof entry.definition !== "string" ||
          typeof entry.phonetic !== "string",
      )
    )
      throw Error("离线词典不完整，请重新获取完整应用文件夹。");
  });
  Object.assign(dictionary, payload);
  return dictionary;
}
