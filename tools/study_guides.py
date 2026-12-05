"""Compile source-bound study and recitation material from the 270 production notes."""

from collections import Counter
from pathlib import Path
import re


WORD = re.compile(r"[a-z]+(?:['’][a-z]+)?", re.I)
COVERAGE_WORD = re.compile(r"[^\W_]+(?:(?:[’'‐‑-]|(?<=\d)[.,](?=\d))[^\W_]+)*")
CORPUS = Path("assets/九大分类内容创作规范/第一版270篇文章源文件")
EXPRESSION_SECTION = re.compile(r"^## 语境词组[^\n]*\n([\s\S]*?)(?=^## |\Z)", re.M)
RECALL = re.compile(r"^\*\*复述选段\*\*\s*(.+)$", re.M)
RANGE = re.compile(r"第\s*([\d\s、至到–—-]+)\s*段")
SIMPLE_GLOSS = re.compile(r"^(?:在这里|在此处|在本句)?(?:指|意为)?[\u4e00-\u9fff]{1,7}[。]?$")
CONTEXT_CUE = re.compile(r"短语|搭配|从句|比喻|引申|转义|这里不是|不是指|词义|作动词|作名词|表示让步|（太阳）")
POINT_COUNTS = {"lighter": 8, "layered": 12, "challenging": 15}
STRUCTURES = [(label, re.compile(pattern, re.I), meaning) for label, pattern, meaning in (
    ("rather than · 对照取舍", r"\brather than\b", "rather than 连接两个可对照的行为、特征或说法，前面的成分是这里要说明的做法或事实。"),
    ("instead of · 替代", r"\binstead of\b", "instead of 引出被替代的做法，后面接名词或动词的 -ing 形式。句子的另一部分交代实际采用的做法。"),
    ("not A, but B · 澄清", r"\bnot (?!only\b)[^.!?;]{1,65},\s*but\b", "not 和 but 对照两个平行成分。前一项被排除，后一项给出说话人要强调的解释。"),
    ("not only … but also · 递进", r"\bnot only\b[^.!?;]{2,85}\bbut (?:also\b|[^.!?;]{2,20}\balso\b)", "not only 提出第一项，but also 在相同语法位置补上第二项。并列的两部分共同支撑句子的意思。"),
    ("although / even though · 让步", r"\b(?:even though|although)\b", "让步从句承认一个事实或条件。主句随后给出在这个条件下依然成立的判断或结果。"),
    ("even if · 假设让步", r"\beven if\b", "even if 把一种可能的情形当作假设。主句的判断在这个假设下也成立。"),
    ("as if · 描写观感", r"\bas if\b", "as if 引入一个想象中的情形，用来传达动作、外观或印象，和前半句一起读。"),
    ("by the time · 时间界点", r"\bby the time\b", "by the time 指定一个时间界点，主句交代到这个时候已经形成或将形成的情况。"),
    ("as soon as · 紧接发生", r"\bas soon as\b", "as soon as 交代触发时点。主句里的动作紧接着从句中的动作发生。"),
    ("once · 时间触发", r"\bonce (?:I|you|we|he|she|they|it)\b", "once 引出动作发生或状态达成的时点，主句接着交代随后的情况。"),
    ("if · 条件", r"^if\b[^,.!?]{4,100},", "句首的 if 从句设定条件。随后出现的主句才说明在这一条件下可能发生什么。"),
    ("when · 时间或情境", r"^when\b[^,.!?]{4,100},", "句首的 when 从句先交代时间或情境。主句的动作或判断要放回这个情境理解。"),
    ("because · 原因从句", r"\bbecause\b(?! of\b)", "because 后接带有主语和谓语的从句，交代主句动作或判断的原因。"),
    ("because of · 原因短语", r"\bbecause of\b", "because of 后面接名词性成分，把前面发生的事和它的原因连接起来。"),
    ("so that · 目的", r"\bso that (?:you|we|they|he|she|it|[iI]|the [a-z-]+) (?:can|could|would)\b", "so that 后面的从句说清前面做法所要实现的目标。can 或 could 常用来说明这一做法能带来什么。"),
    ("enough to · 达到程度", r"\benough(?: [a-z-]+){0,3} to\b", "enough 表示程度或数量达标。to 引出的动作给出判断够不够的具体尺度。"),
    ("less / more … than · 比较", r"\b(?:less|more|earlier|later|higher|lower|faster|slower|closer|better|longer|shorter)(?: [a-z-]+){0,3} than\b", "比较表达由两部分组成。前面的词给出比较的尺度，than 后面给出参照对象或数量。"),
    ("at least / at most · 数量边界", r"\bat (?:least|most) (?:[0-9]+|one|two|three|four|five|six|seven|eight|nine|ten|a|an)\b", "at least 给出下限，at most 给出上限。边界词要和紧接着的数量一起理解。"),
    ("such as / for example · 举例", r"\b(?:such as|for example|for instance)\b", "举例标记把抽象类别或概括性说明转成具体例子。例子后常接回原来的论述。"),
    ("however / yet · 转折", r"^(?:however,|yet\b)", "句首的 however 或 yet 承接上文，接着交代不同于前文预期的事实、限制或判断。"),
    ("in fact · 补充事实", r"\bin fact\b", "in fact 提醒读者接下来的事实与前文相关，可具体化、加强，也可修正刚形成的理解。"),
    ("used to · 过去的习惯", r"\b(?:I|you|he|she|we|they) used to [a-z]+\b", "used to 后接动词原形，交代过去常做的事或曾经存在的状态，常用来铺垫后面的变化。"),
    ("turn out · 后来发现", r"\b(?:it turns? out|it turned out)\b", "turn out 引出后来证实的情况。阅读时可把最初的判断和最终得到的事实分开。"),
    ("one of · 归入一组", r"\bone of (?:the|these|those|them|his|her|its|their|our|your)\b", "one 指其中一个，of 后面的成分说明它属于哪一组。理解主语时要区分被指的一个和整个群体。"),
    ("from … to · 范围", r"\bfrom (?:\d+(?:\.\d+)?|one|early|late)(?: [a-z-]+){0,3} to (?:\d+(?:\.\d+)?|another|early|late)\b", "from 与 to 分别标出起点和终点，交代数值、时间或变化的范围。"),
    ("that · 转述与发现", r"\b(?:said|wrote|found|showed|noticed|realized|realised|remembered|believed|learned|learnt) that\b", "that 从句交代前面那个动词的具体内容，例如说了什么、发现了什么或记住了什么。"),
    ("before / after · 先后顺序", r"^(?:before|after)\b[^,.!?]{4,100},", "before 或 after 先交代参照事件或时段，主句说明要讲的事情发生在这个参照的前面或后面。"),
)]
PHRASE_VERBS = {
    "be": ("is", "are", "was", "were", "been"),
    "come": ("comes", "came", "coming"),
    "fall": ("falls", "fell", "fallen", "falling"),
    "find": ("finds", "found", "finding"),
    "go": ("goes", "went", "gone", "going"),
    "get": ("gets", "got", "getting"),
    "keep": ("keeps", "kept", "keeping"),
    "lose": ("loses", "lost", "losing"),
    "run": ("runs", "ran", "running"),
    "see": ("sees", "saw", "seen", "seeing"),
    "stand": ("stands", "stood", "standing"),
    "take": ("takes", "took", "taken", "taking"),
}


def normalized(word):
    return word.lower().replace("’", "'")


def occurrence(text, quote):
    return re.search(r"(?<![A-Za-z])" + re.escape(quote) + r"(?![A-Za-z])", text, re.I)


def inflected_occurrence(text, quote):
    match = re.fullmatch(r"([a-z]{2,})( [a-z][A-Za-z' -]+)", quote, re.I)
    if not match:
        return None
    verb, rest = match.groups()
    verb = verb.lower()
    if verb in PHRASE_VERBS:
        forms = PHRASE_VERBS[verb]
    elif verb.endswith("e"):
        forms = (verb + "s", verb + "d", verb[:-1] + "ing")
    else:
        forms = (verb + "s", verb + "ed", verb + "ing")
    return re.search(r"(?<![A-Za-z])(?:" + "|".join(forms) + ")" + re.escape(rest) + r"(?![A-Za-z])", text, re.I)


def manuscript_phrases(card, paragraphs):
    section = EXPRESSION_SECTION.search(card)
    if not section:
        return []
    expressions = []
    for line in section[1].splitlines():
        if not line.startswith("|") or not line.endswith("|"):
            continue
        columns = [part.strip().strip("`") for part in line[1:-1].split("|")]
        if len(columns) not in (2, 3):
            continue
        quote, meaning = columns[0], columns[-1]
        if not WORD.search(quote) or not re.search(r"[\u4e00-\u9fff]", meaning):
            continue
        preferred = re.fullmatch(r"第\s*(\d+)\s*段", columns[1]) if len(columns) == 3 else None
        found = [(index, match[0]) for index, paragraph in enumerate(paragraphs)
                 if (match := occurrence(paragraph, quote))]
        if preferred:
            index = int(preferred[1]) - 1
            assigned = [pair for pair in found if pair[0] == index]
            variant = None if assigned or not 0 <= index < len(paragraphs) else inflected_occurrence(paragraphs[index], quote)
            found = assigned or ([(index, variant[0])] if variant else (found if len(found) == 1 else []))
        elif len(found) != 1:
            variants = [(index, match[0]) for index, paragraph in enumerate(paragraphs)
                        if not found and (match := inflected_occurrence(paragraph, quote))]
            found = variants if len(variants) == 1 else []
        for paragraph, exact in found:
            expressions.append({"paragraph": paragraph, "quote": exact, "meaning": meaning})
    return expressions


def recall_range(card, total):
    match = RECALL.search(card)
    suggested = set()
    if match:
        for span in RANGE.findall(match[1]):
            for part in span.split("、"):
                numbers = [int(number) for number in re.findall(r"\d+", part)]
                if numbers:
                    suggested.update(range(max(0, numbers[0] - 1), min(total, numbers[-1])))
    return suggested


def select_contexts(annotations, expressions, counts, total_chapters):
    """Prioritize source expressions and meaning shifts, with a small per-chapter cutoff."""
    ranked = []
    for index, annotation in enumerate(annotations):
        word = normalized(annotation["word"])
        common = counts[word] * 10 >= total_chapters
        contextual = bool(CONTEXT_CUE.search(annotation["meaning"]))
        in_expression = any(
            item["paragraph"] == annotation["paragraph"]
            and len(WORD.findall(item["quote"])) > 1
            and occurrence(item["quote"], word)
            for item in expressions
        )
        if (common or SIMPLE_GLOSS.fullmatch(annotation["meaning"])) and not (contextual or in_expression):
            continue
        ranked.append((not contextual, not in_expression, counts[word], index, annotation))
    picked, per_paragraph = [], Counter()
    for *_, annotation in sorted(ranked):
        paragraph = annotation["paragraph"]
        if per_paragraph[paragraph] == 2:
            continue
        picked.append(annotation["id"])
        per_paragraph[paragraph] += 1
        if len(picked) == 3:
            break
    return picked


def study_points(chapter, sentences, focus, expressions, contexts, notes):
    paragraphs = chapter["paragraphs"]
    by_paragraph = [[] for _ in paragraphs]
    for sentence in sentences:
        by_paragraph[sentence["paragraph"]].append(sentence["text"])

    def entry(kind, paragraph, quote, meaning=None, example=None, **extra):
        example = example or next((line for line in by_paragraph[paragraph] if quote in line), quote)
        return {"kind": kind, "paragraph": paragraph, "quote": quote, "example": example,
                **({"meaning": meaning} if meaning else {}), **extra}

    candidates = [entry("close", **note) for note in notes]
    candidates.extend(entry("phrase", **item) for item in expressions)
    candidates.extend(entry("context", item["paragraph"], item["quote"], item["meaning"],
                            label=item["word"], partOfSpeech=item["partOfSpeech"])
                      for item in contexts)
    for label, pattern, meaning in STRUCTURES:
        matches = [(sentence, anchor[0]) for sentence in sentences
                   if (anchor := pattern.search(sentence["text"]))]
        if not matches:
            continue
        sentence, quote = min(matches, key=lambda pair: (
            pair[0]["paragraph"] not in focus,
            abs(len(WORD.findall(pair[0]["text"])) - 19),
        ))
        candidates.append(entry("grammar", sentence["paragraph"], quote, meaning,
                                example=sentence["text"], label=label))

    limit = POINT_COUNTS[chapter["difficulty"]]
    selected = []
    distribution = Counter()

    def take(item):
        paragraph, quote = item["paragraph"], item["quote"].lower()
        if len(selected) == limit or any(
            existing["paragraph"] == paragraph
            and (quote in existing["quote"].lower() or existing["quote"].lower() in quote)
            for existing in selected
        ):
            return
        selected.append(item)
        distribution[paragraph] += 1

    for quota in (2, 3):
        for item in candidates:
            if distribution[item["paragraph"]] < quota:
                take(item)

    # Use the source's bilingual paragraphs for the remaining reading points.
    for paragraph in sorted(range(len(paragraphs)), key=lambda p: (distribution[p], p not in focus, p)):
        if len(selected) == limit:
            break
        used = {item["example"] for item in selected if item["paragraph"] == paragraph}
        example = min(by_paragraph[paragraph], key=lambda s: (s in used, len(WORD.findall(s)) < 7))
        selected.append(entry("paragraph", paragraph, example))

    assert len(selected) == limit, f"Insufficient study points: {chapter['id']}"
    return sorted(selected, key=lambda item: (item["paragraph"], paragraphs[item["paragraph"]].index(item["quote"])))


def recommended_recitation(paragraphs, timing, focus, authored, points):
    paragraph_words = [len(COVERAGE_WORD.findall(p)) for p in paragraphs]
    total = sum(paragraph_words)
    point_count = Counter(item["paragraph"] for item in points if item["kind"] != "paragraph")
    rank = sorted(range(len(paragraphs)), key=lambda p: (
        p not in authored,
        p not in focus,
        not (23 <= paragraph_words[p] <= 110),
        -point_count[p],
        p,
    ))
    selected_paragraphs, selected_sentences, covered = set(), [], 0
    for p in rank:
        size = paragraph_words[p]
        if timing["paragraphs"][p] and (covered + size) * 100 <= total * 50:
            selected_paragraphs.add(p)
            covered += size

    candidates = []
    for index, sentence in enumerate(timing["sentences"]):
        text, paragraph = sentence["text"], sentence["paragraph"]
        if paragraph in selected_paragraphs:
            continue
        words = len(COVERAGE_WORD.findall(text))
        cue = next((item["quote"] for item in points
                    if item["paragraph"] == paragraph and item["kind"] in ("phrase", "context", "close")
                    and item["quote"] in text and len(WORD.findall(item["quote"])) <= 8), None)
        rank = (not (8 <= words <= 30), cue is None,
                paragraph not in authored and paragraph not in focus, abs(words - 17), index)
        candidates.append((rank, index, words, cue))

    for _, index, words, cue in sorted(candidates):
        if (covered + words) * 100 <= total * 66:
            selected_sentences.append({"index": index, **({"cue": cue} if cue else {})})
            covered += words
            if covered * 100 >= total * 59:
                break

    assert selected_paragraphs and selected_sentences and total * 50 <= covered * 100 <= total * 70
    return {"paragraphs": sorted(selected_paragraphs),
            "sentences": sorted(selected_sentences, key=lambda item: item["index"]),
            "coveredWords": covered, "totalWords": total}


def compile_guides(root, catalog, editorial, timings, explanations):
    cards = {path.parent.name[:6].lower(): path for path in (root / CORPUS).glob("C0?-*/C0?-*/制作说明.md")}
    if set(cards) != {chapter["id"] for chapter in catalog}:
        raise ValueError("Study guide sources do not cover the chapter catalogue")
    counts = Counter(word for chapter in catalog for word in {
        normalized(word) for word in WORD.findall(" ".join(chapter["paragraphs"]))
    })
    guides = {}
    for chapter in catalog:
        cid = chapter["id"]
        paragraphs = chapter["paragraphs"]
        source = cards[cid].read_text(encoding="utf-8")
        entry = editorial[cid]
        passage = entry["passages"][0]
        timing = timings[cid]
        primary = passage["paragraph"]
        authored = recall_range(source, len(paragraphs))
        outline = re.search(r"^\|\s*核心结构\s*\|\s*(.*?)\s*\|\s*$", source, re.M)

        expressions = [
            {"paragraph": p["paragraph"], **phrase}
            for p in entry["passages"] for phrase in p["phrases"]
            if phrase["meaning"] != "开篇核心表达"
        ]
        expressions.extend(manuscript_phrases(source, paragraphs))
        expressions = list({(p["paragraph"], p["quote"].lower()): p for p in reversed(expressions)}.values())[::-1]
        by_paragraph = Counter(item["paragraph"] for item in expressions)

        candidates = [
            p for p, span in enumerate(timing["paragraphs"])
            if span and p != primary
        ]
        # Prefer the manuscript's recall range and a paragraph containing grounded expressions.
        secondary = min(candidates, key=lambda p: (
            p not in authored,
            not (22 <= len(WORD.findall(paragraphs[p])) <= 85),
            -by_paragraph[p],
            p == 0 or p == len(paragraphs) - 1,
            abs(p - primary),
            p,
        ))

        focus = [primary, secondary]
        contexts = select_contexts(entry["contexts"], expressions, counts, len(catalog))
        notes = explanations.get(cid, [])
        for note in notes:
            assert note["quote"] in paragraphs[note["paragraph"]], f"Unbound study explanation: {cid}"
            assert all(isinstance(note.get(k), str) and note[k].strip()
                       for k in ("quote", "meaning", "explanation")), f"Incomplete study explanation: {cid}"
        points = study_points(chapter, timing["sentences"], focus, expressions,
                              [item for item in entry["contexts"] if item["id"] in contexts], notes)
        guides[cid] = {
            "focus": focus,
            "outline": [item.strip(" 。") for item in outline[1].split("→") if item.strip(" 。")] if outline else [],
            "expressions": sorted(expressions, key=lambda item: item["paragraph"]),
            "contexts": contexts,
            "points": points,
            "recitation": recommended_recitation(paragraphs, timing, focus, authored, points),
        }
    return guides
