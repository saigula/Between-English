/**
 * Pure domain helpers for structural sentence anatomy, curated golden sentences,
 * reusable spoken patterns and dialogue scenarios.
 */

import { PATTERNS } from "./study-patterns.js";
import { FLAGSHIP_DIALOGUES } from "./study-dialogues.js";

const LINK_PARTNERS = new Set([
  "in",
  "on",
  "at",
  "of",
  "to",
  "out",
  "up",
  "down",
  "off",
  "over",
  "around",
  "along",
  "into",
  "from",
  "for",
  "with",
  "and",
  "is",
  "are",
  "was",
  "were",
  "it",
  "a",
  "an",
  "the",
]);

const CONTRAST_RE =
  /\b(rather than|instead of|not only|but also|even though|although|whereas|however|unless|without|against)\b/i;

const TIME_PLACE_RE =
  /^(In|On|At|By|During|After|Before|Around|Outside|Inside|Later|Today|Often|Sometimes|Near|Under|Across)\b/;

const CONDITION_RE = /^(If|When|While|As|Because|Since|Although|Though|Once)\b/;

const PART_ROLES = [
  {
    match: (seg, idx) => CONTRAST_RE.test(seg) && idx > 0,
    role: "对比 / 转折",
    note: "引出反差或补充限制，注意重读对比词",
  },
  {
    match: (seg) => CONDITION_RE.test(seg),
    role: "条件 / 背景",
    note: "先交代前提或时间触发点，再落到主句",
  },
  {
    match: (seg, idx) => idx === 0 && TIME_PLACE_RE.test(seg),
    role: "时间 / 场景",
    note: "先搭起画面坐标，听觉上通常有轻停顿",
  },
  {
    match: (seg, idx) =>
      idx > 0 &&
      /^(sliding|dropping|moving|holding|standing|looking|trying|using|making|pressing|telling|keeping|leaving)\b/i.test(
        seg,
      ),
    role: "伴随画面",
    note: "分词短语把静态事实变成正在发生的动作",
  },
  {
    match: (seg, idx) =>
      idx > 0 && /^(at|with|in|by|for|through|like)\b/i.test(seg),
    role: "方式 / 细节",
    note: "补充动作姿态、工具或具体尺度",
  },
];

function splitSegments(text) {
  const raw = String(text || "").trim();
  if (!raw) return [];
  const parts = [];
  let start = 0;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (ch === "," || ch === ";" || ch === "—" || ch === ":") {
      const next = raw[i + 1];
      if (!next || next === " ") {
        const piece = raw.slice(start, i + 1).trim();
        if (piece) parts.push(piece);
        start = i + 1;
      }
    }
  }
  const tail = raw.slice(start).trim();
  if (tail) parts.push(tail);
  // Merge tiny 1-2 word leading/trailing interjections into neighbor unless natural
  const merged = [];
  for (const seg of parts) {
    const words = seg.split(/\s+/).filter(Boolean);
    if (
      merged.length > 0 &&
      words.length <= 2 &&
      !CONTRAST_RE.test(seg) &&
      !TIME_PLACE_RE.test(seg)
    ) {
      merged[merged.length - 1] = `${merged[merged.length - 1]} ${seg}`;
    } else {
      merged.push(seg);
    }
  }
  return merged.length ? merged : [raw];
}

function classifySegment(seg, index, total) {
  for (const rule of PART_ROLES) {
    if (rule.match(seg, index, total)) {
      return { role: rule.role, note: rule.note };
    }
  }
  if (index === 0) {
    return {
      role: "核心主干",
      note: "先抓出「谁 / 什么事」的骨架动作",
    };
  }
  return {
    role: index === total - 1 ? "结果 / 延展" : "补充信息",
    note: "顺着主干继续补充细节或动作结果",
  };
}

export function annotateLinking(text) {
  const tokens = String(text || "")
    .split(/\s+/)
    .filter(Boolean);
  if (tokens.length < 2) return text || "";
  const out = [];
  for (let i = 0; i < tokens.length; i++) {
    const cur = tokens[i];
    const next = tokens[i + 1];
    out.push(cur);
    if (!next) continue;
    const curClean = cur.replace(/[^A-Za-z']/g, "").toLowerCase();
    const nextClean = next.replace(/[^A-Za-z']/g, "").toLowerCase();
    const endsConsonant = /[bcdfghjklmnpqrstvwxyz]$/i.test(curClean);
    const startsVowel = /^[aeiou]/i.test(nextClean);
    const hasPunct = /[,.;:!?—]$/.test(cur);
    const shouldLink =
      !hasPunct &&
      curClean.length > 0 &&
      nextClean.length > 0 &&
      ((endsConsonant &&
        startsVowel &&
        (LINK_PARTNERS.has(curClean) || LINK_PARTNERS.has(nextClean))) ||
        (curClean === "goes" && nextClean === "down") ||
        (curClean === "stay" && nextClean === "up") ||
        (curClean === "dropping" && nextClean === "out"));
    out.push(shouldLink ? "‿" : " ");
  }
  return out.join("");
}

export function analyzeSentence(text, editorialPhrases = []) {
  const segments = splitSegments(text);
  const parts = segments.map((seg, idx) => {
    const info = classifySegment(seg, idx, segments.length);
    return {
      index: idx,
      text: seg,
      role: info.role,
      note: info.note,
    };
  });
  const matchedPhrases = (editorialPhrases || []).filter(
    (p) => p?.quote && String(text || "").includes(p.quote),
  );
  return {
    text: String(text || ""),
    parts,
    breathChunks: segments,
    linkingText: annotateLinking(text),
    matchedPhrases,
  };
}

function sentenceWordCount(text) {
  return String(text || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

export function selectGoldenSentences(chapter, limit = 4) {
  const sentences = chapter?.timing?.sentences || [];
  if (!sentences.length) return [];
  const passages = chapter?.learning?.passages || [];
  const primaryParagraph = passages[0]?.paragraph ?? 0;
  const phrases = passages.flatMap((p) => p.phrases || []);
  const scored = sentences.map((s, idx) => {
    const wc = sentenceWordCount(s.text);
    let score = 0;
    const tags = [];
    const reasons = [];
    if (wc >= 9 && wc <= 26) {
      score += 3;
    } else if (wc >= 6 && wc <= 32) {
      score += 1;
    } else {
      score -= 2;
    }
    const phraseHit = phrases.find((p) => p.quote && s.text.includes(p.quote));
    if (phraseHit) {
      score += 5;
      tags.push("核心表达");
      reasons.push(`含重点表达「${phraseHit.quote}」`);
    }
    if (CONTRAST_RE.test(s.text)) {
      score += 4;
      tags.push("句式张力");
      reasons.push("包含对照转折结构，适合迁移造句");
    }
    if (s.paragraph === primaryParagraph) {
      score += 2;
      if (!tags.includes("精段核心")) tags.push("精段选句");
    }
    if (s.paragraph === 0 && idx < 4) {
      score += 1.5;
      if (!reasons.length) reasons.push("开篇钩子句，语言画面紧凑");
    }
    if (s.paragraph === (chapter.paragraphs?.length || 1) - 1) {
      score += 1.5;
      if (!reasons.length) reasons.push("收束升华句，节奏适合朗读收尾");
    }
    if (/,/.test(s.text) && wc >= 11) {
      score += 1;
      if (!tags.length) tags.push("意群节奏");
    }
    if (!reasons.length) {
      reasons.push("长度适中、语义完整，适合一口气跟读背诵");
    }
    if (!tags.length) tags.push("精选金句");
    return {
      sentenceIndex: idx,
      paragraph: s.paragraph,
      start: s.start,
      end: s.end,
      text: s.text,
      score,
      tags: tags.slice(0, 2),
      reason: reasons[0],
    };
  });

  const picked = [];
  const usedParagraphs = new Set();
  for (const item of scored.sort(
    (a, b) => b.score - a.score || a.sentenceIndex - b.sentenceIndex,
  )) {
    if (picked.length >= limit) break;
    // Prefer spreading across paragraphs unless only 1-2 paragraphs have strong candidates
    if (
      picked.length < 3 &&
      usedParagraphs.has(item.paragraph) &&
      scored.length > 6
    ) {
      continue;
    }
    picked.push(item);
    usedParagraphs.add(item.paragraph);
  }
  if (picked.length < Math.min(limit, scored.length)) {
    for (const item of scored) {
      if (picked.length >= limit) break;
      if (!picked.some((p) => p.sentenceIndex === item.sentenceIndex)) {
        picked.push(item);
      }
    }
  }
  return picked.sort((a, b) => a.sentenceIndex - b.sentenceIndex);
}

function matchedPatterns(sentences) {
  return PATTERNS.flatMap((p) => {
    const source = sentences.find((s) => p.regex.test(s.text));
    if (!source) return [];
    return [
      {
        id: p.id,
        pattern: p.pattern,
        meaning: p.meaning,
        sourceSentence: source.text,
        sourceExcerpt: source.text.match(p.regex)[0],
        paragraph: source.paragraph,
        examples: p.examples,
      },
    ];
  });
}

export function extractTransferPatterns(chapter) {
  const sentences = chapter?.timing?.sentences || [];
  const matched = matchedPatterns(sentences);
  const lesson = chapter?.learning?.passages?.[0];
  const phrases = (lesson?.phrases || []).filter(
    (p) => p.meaning !== "开篇核心表达",
  );
  if (matched.length || !phrases.length) return matched.slice(0, 4);
  return [
    {
      id: "curated-phrases",
      pattern: phrases.map((p) => p.quote).join(" / "),
      meaning: "从本篇选一个表达，换成自己的生活场景造句。",
      sourceSentence:
        chapter?.timing?.sentences?.find(
          (s) => s.paragraph === (lesson?.paragraph ?? 0),
        )?.text || "",
      examples: phrases.slice(0, 3).map((p) => ({
        scene: "原文表达",
        en: p.quote,
        zh: p.meaning,
      })),
    },
  ];
}

export function buildDialogueScenario(chapter) {
  if (!chapter) return { title: "真实情景对话", turns: [] };
  if (chapter.learning?.dialogue?.turns?.length)
    return chapter.learning.dialogue;
  if (FLAGSHIP_DIALOGUES[chapter.id]) return FLAGSHIP_DIALOGUES[chapter.id];
  const lesson = chapter.learning?.passages?.[0];
  const phrases = (lesson?.phrases || []).map((p) => p.quote).join("、");
  const evidence0 =
    lesson?.question?.evidence?.[0] ||
    chapter.timing?.sentences?.[0]?.text ||
    chapter.paragraphs?.[0] ||
    "";
  return {
    title: `日常聊起这篇故事 · 《${chapter.titleZh}》`,
    turns: [
      {
        speaker: "Friend",
        avatar: "A",
        en: `I noticed you've been listening to "${chapter.title}". What is it mainly about?`,
        zh: `看你一直在听《${chapter.titleZh}》，这篇主要讲了什么？`,
      },
      {
        speaker: "You",
        avatar: "我",
        isUser: true,
        intent: `用自己的英文概括这篇的核心大意：${chapter.learning?.summary || chapter.description}`,
        en: evidence0,
        zh: lesson?.question?.answer || chapter.learning?.summary || "",
      },
      {
        speaker: "Friend",
        avatar: "A",
        en: lesson?.question?.prompt
          ? `Interesting! ${lesson.question.prompt}`
          : "That sounds intriguing—what detail stood out most to you?",
        zh: lesson?.question?.prompt || "听起来挺有意思，哪处细节最打动你？",
      },
      {
        speaker: "You",
        avatar: "我",
        isUser: true,
        intent: phrases
          ? `试着把刚学的表达（${phrases}）用进你的回答里`
          : "选一个原文里印象最深的句子，换成聊天语气转述给朋友",
        en: lesson?.question?.answer
          ? `${evidence0} (${lesson.phrases?.[0]?.quote || ""})`
          : evidence0,
        zh:
          lesson?.question?.answer ||
          chapter.meanings?.[lesson?.paragraph ?? 0] ||
          "",
      },
    ],
  };
}
