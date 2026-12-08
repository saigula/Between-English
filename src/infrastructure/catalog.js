import { validRecitation, validStudyPoints } from "../domain/study-guide.js";
import { validateChapterWordTimings } from "../domain/word-timings.js";
import manifest from "../../build/content-manifest.json";

export const desktopBackdrops = manifest.desktopBackdrops;
export const collections = manifest.collections;
export const legacyCatalog = manifest.legacyCatalog;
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
const filled = (v) => typeof v === "string" && v.trim().length > 0;
const review = (v, available, version) =>
  record(v) &&
  v.version === version &&
  Number.isFinite(v.boundaryToleranceSeconds) &&
  v.boundaryToleranceSeconds >= 0 &&
  v.boundaryToleranceSeconds <= 0.5 &&
  (available
    ? typeof v.rangeSha256 === "string" && /^[a-f0-9]{64}$/.test(v.rangeSha256)
    : v.rangeSha256 === null) &&
  (v.status === (available ? "pending" : "unavailable")
    ? [v.reviewer, v.reviewedAt, v.firstWordComplete, v.lastWordComplete].every(
        (field) => field === null,
      )
    : available &&
      v.status === "reviewed" &&
      filled(v.reviewer) &&
      typeof v.reviewedAt === "string" &&
      /(?:Z|[+-]\d{2}:\d{2})$/.test(v.reviewedAt) &&
      Number.isFinite(Date.parse(v.reviewedAt)) &&
      v.firstWordComplete === true &&
      v.lastWordComplete === true);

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
      !Array.isArray(data.meanings) ||
      data.meanings.length !== chapter.paragraphCount ||
      data.meanings.some(
        (p) => !filled(p) || p.length > 20000 || !/[\u3400-\u9fff]/.test(p),
      ) ||
      !record(data.meaningSource) ||
      data.meaningSource.kind !== "project-paragraph-meaning" ||
      data.meaningSource.textSha256 !== data.timing?.textSha256 ||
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
    if (data.timing.sentences !== undefined) {
      if (!Array.isArray(data.timing.sentences))
        throw Error("篇目逐句时间轴无效。");
      const offsets = data.paragraphs.map(() => 0);
      let previousParagraph = -1;
      for (const s of data.timing.sentences) {
        if (
          !range(s, chapter.duration) ||
          s.start < end ||
          !Number.isInteger(s.paragraph) ||
          s.paragraph < previousParagraph ||
          !filled(s.text) ||
          !data.paragraphs[s.paragraph]?.includes(s.text)
        )
          throw Error("篇目逐句时间轴无效。");
        const paragraph = data.paragraphs[s.paragraph];
        const offset = paragraph.indexOf(s.text, offsets[s.paragraph]);
        if (offset < 0 || paragraph.slice(offsets[s.paragraph], offset).trim())
          throw Error("篇目逐句原文位置无效。");
        offsets[s.paragraph] = offset + s.text.length;
        previousParagraph = s.paragraph;
        end = s.end;
      }
      if (
        data.paragraphs.some((text, index) => text.slice(offsets[index]).trim())
      )
        throw Error("篇目逐句原文不完整。");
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
    const learning = data.learning,
      timing = data.timing;
    if (
      !filled(learning.sourceVersion) ||
      ["audioSha256", "textSha256"].some(
        (key) =>
          !/^[a-f0-9]{64}$/.test(learning[key] || "") ||
          learning[key] !== timing[key],
      ) ||
      !Array.isArray(learning.passages) ||
      !learning.passages.length ||
      !Array.isArray(learning.contexts)
    )
      throw Error("学习注释来源不完整。");
    for (const [ranges, reviews] of [
      [timing.paragraphs, timing.paragraphReviews],
      [timing.groups, timing.groupReviews],
    ]) {
      if (
        !Array.isArray(ranges) ||
        !Array.isArray(reviews) ||
        ranges.length !== reviews.length ||
        reviews.some(
          (r, i) => !review(r, ranges[i] !== null, learning.sourceVersion),
        )
      )
        throw Error("音频复核记录无效。");
    }
    const passageIds = new Set();
    for (const p of learning.passages) {
      const text = data.paragraphs[p?.paragraph],
        anchor = timing.paragraphs[p?.paragraph];
      if (
        !record(p) ||
        !filled(p.id) ||
        passageIds.has(p.id) ||
        !Number.isInteger(p.paragraph) ||
        !text ||
        !range(p, chapter.duration) ||
        p.start !== anchor?.start ||
        p.end !== anchor?.end ||
        !review(p.review, true, learning.sourceVersion) ||
        p.review.rangeSha256 !==
          timing.paragraphReviews[p.paragraph].rangeSha256 ||
        ["title", "objective", "rationale", "structure", "listening"].some(
          (key) => !filled(p[key]),
        ) ||
        !Array.isArray(p.phrases) ||
        !p.phrases.length ||
        p.phrases.some(
          (phrase) =>
            !record(phrase) ||
            !filled(phrase.quote) ||
            !text.includes(phrase.quote) ||
            !filled(phrase.meaning),
        ) ||
        !record(p.question) ||
        !filled(p.question.prompt) ||
        !filled(p.question.answer) ||
        !Array.isArray(p.question.evidence) ||
        !p.question.evidence.length ||
        p.question.evidence.some((q) => !filled(q) || !text.includes(q)) ||
        !record(p.output) ||
        !["retell", "transfer", "shadow", "memorize"].includes(p.output.kind) ||
        !filled(p.output.purpose) ||
        !filled(p.output.prompt)
      )
        throw Error("教学片段无效。");
      passageIds.add(p.id);
    }
    const contextIds = new Set();
    for (const context of learning.contexts) {
      if (
        !record(context) ||
        !filled(context.id) ||
        contextIds.has(context.id) ||
        !Number.isInteger(context.paragraph) ||
        !data.paragraphs[context.paragraph]?.includes(context.quote) ||
        ["word", "quote", "partOfSpeech", "meaning", "inlineMeaning"].some(
          (key) => !filled(context[key]),
        ) ||
        context.inlineMeaning.length > 12 ||
        !/^[a-z]+(?:'[a-z]+)?$/.test(context.word)
      )
        throw Error("语境词义无效。");
      contextIds.add(context.id);
    }
    const guide = learning.guide;
    if (
      !record(guide) ||
      !Array.isArray(guide.contexts) ||
      guide.contexts.length > 3 ||
      new Set(guide.contexts).size !== guide.contexts.length ||
      guide.contexts.some((id) => !contextIds.has(id)) ||
      !validStudyPoints(
        guide.points,
        data.paragraphs,
        data.meanings,
        chapter.difficulty,
      ) ||
      !validRecitation(guide.recitation, data.paragraphs, timing)
    )
      throw Error("研读要点与背诵选材无效。");
    if (learning.dialogue !== undefined && learning.dialogue !== null) {
      const dlg = learning.dialogue;
      if (
        !record(dlg) ||
        !filled(dlg.title) ||
        !Array.isArray(dlg.turns) ||
        dlg.turns.length < 4 ||
        dlg.turns.some(
          (t) =>
            !record(t) ||
            ["speaker", "avatar", "en", "zh"].some((k) => !filled(t[k])) ||
            (t.isUser && !filled(t.intent)),
        )
      )
        throw Error("情景对话数据无效。");
    }
  });
  Object.assign(chapter, {
    paragraphs: payload.paragraphs,
    timing: payload.timing,
    learning: payload.learning,
    meanings: payload.meanings,
    meaningSource: payload.meaningSource,
    wordTiming: validateChapterWordTimings(payload.wordTiming, payload.timing)
      ? payload.wordTiming
      : undefined,
  });
  return chapter;
}

const loadedDictionaryShards = new Set();

function validateDictionaryShard(data) {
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
}

export async function loadDictionary(target) {
  const shards = manifest.dictionaryShards || {};
  let letters;
  if (typeof target === "string") {
    const ch = target
      .trim()
      .toLowerCase()
      .replace(/^[^a-z]+/, "")[0];
    letters = ch && shards[ch] ? [ch] : [];
  } else if (Array.isArray(target)) {
    letters = [
      ...new Set(
        target
          .map(
            (w) =>
              String(w || "")
                .trim()
                .toLowerCase()
                .replace(/^[^a-z]+/, "")[0],
          )
          .filter((ch) => ch && shards[ch]),
      ),
    ];
  } else {
    letters = Object.keys(shards);
  }
  const pending = letters.filter((ch) => !loadedDictionaryShards.has(ch));
  if (!pending.length) return dictionary;
  const payloads = await Promise.all(
    pending.map((ch) => loadContent(shards[ch], validateDictionaryShard)),
  );
  pending.forEach((ch, idx) => {
    Object.assign(dictionary, payloads[idx]);
    loadedDictionaryShards.add(ch);
  });
  return dictionary;
}
