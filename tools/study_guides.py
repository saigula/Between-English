"""Compile source-bound study and recitation material from the 270 production notes."""

from collections import Counter
from pathlib import Path
import json
import re
import subprocess


WORD = re.compile(r"[a-z]+(?:['’][a-z]+)?", re.I)
COVERAGE_WORD = re.compile(r"[^\W_]+(?:(?:[’'‐‑-]|(?<=\d)[.,](?=\d))[^\W_]+)*")
CORPUS = Path("assets/九大分类内容创作规范/第一版270篇文章源文件")
EXPRESSION_SECTION = re.compile(r"^## 语境词组[^\n]*\n([\s\S]*?)(?=^## |\Z)", re.M)
RECALL = re.compile(r"^\*\*复述选段\*\*\s*(.+)$", re.M)
RANGE = re.compile(r"第\s*([\d\s、至到–—-]+)\s*段")
SIMPLE_GLOSS = re.compile(r"^(?:在这里|在此处|在本句)?(?:指|意为)?[\u4e00-\u9fff]{1,7}[。]?$")
CONTEXT_CUE = re.compile(r"短语|搭配|从句|比喻|引申|转义|这里不是|不是指|词义|作动词|作名词|表示让步|（太阳）")
POINT_COUNTS = {"lighter": 15, "layered": 20, "challenging": 25}
BASIC_WORDS = frozenset("""
    about above across again almost along already also although always another around because before
    below behind being between both bring brought could during early either enough every fifteen fifty
    first follow forty found given going happened having hundred inside instead larger later least leave
    little living longer looked looking making maybe never night nineteen ninety nothing often outside
    perhaps plenty really remember second several should since sixty smaller sometimes still taking
    their there these thing thirty those though thousand through together toward twenty twelve under
    until usually waiting wanted where which while without would years eleven thirteen fourteen
    sixteen seventeen eighteen seventy eighty number position people today tomorrow yesterday
""".split())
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
    ("even when · 条件仍成立", r"\beven when\b", "when 给出事情发生的情形，even 把这类情形标为容易让人意外的一种。主句说明在这种情形里仍然发生的事。"),
    ("until · 时间终点", r"\buntil\b", "until 把动作或状态的持续范围延伸到一个时间点。和 not 一起出现时，表示该动作到这一时点才发生。"),
    ("without + -ing · 省去动作", r"\bwithout [a-z]{3,}ing\b", "without 后用动词的 -ing 形式补充少了哪个动作。主句交代在这种情况下仍然做了什么。"),
    ("by + -ing · 实现方法", r"\bby (?:adding|using|making|choosing|looking|putting|taking|moving|leaving|reducing|increasing|changing|placing|turning)\b", "by 后用动词的 -ing 形式说明实现主句结果的方法，可以理解为「通过做……」。"),
    ("had + 过去分词 · 回溯", r"\bhad (?:already |just |never |always |once )?(?:been|become|begun|built|broken|come|done|fallen|found|gone|grown|heard|known|left|lost|made|met|put|read|seen|set|shown|spent|taken|told|thought|written|worked|changed|died|failed|returned)\b", "had 和过去分词组成过去完成时。叙述先有一个过去的观察点，再借这个结构回到更早的事件或状态。"),
    ("have / has + 过去分词 · 延伸到现在", r"\b(?:have|has) (?:already |just |never |always |recently )?(?:been|become|begun|built|changed|come|done|fallen|found|gone|grown|heard|known|left|lost|made|put|seen|shown|spent|taken|told|tried|written|worked)\b", "have 或 has 与过去分词构成现在完成时，把较早发生的事同叙述时的情况连起来。前面的名词或代词是这一变化涉及的主体。"),
    ("be + 过去分词 · 说明处理或来源", r"\b(?:is|are|was|were|be|been) (?:(?:first|later|originally|then) )?(?:made|built|written|drawn|recorded|painted|designed|invented|published|discovered|used|called|named|born|shown|found|sent|taken|kept|chosen|given|placed|opened|removed|formed)\b", "be 与过去分词把焦点放在受到动作影响的人或物上。执行者可以用 by 引出，时间和地点则补充动作发生的条件。"),
    ("there + be · 引入场景", r"\bthere (?:is|are|was|were|has been|have been)\b", "there be 用来引入第一次提到的人、事或现象，主要信息在 be 后面。这里的 there 是句式的一部分。"),
    ("who · 补充人物身份", r"\b(?:people|person|woman|man|child|children|scientist|researcher|teacher|mother|father|friend|writer|artist|leader|doctor|engineer|player|athlete|team|someone|anyone),? who\b", "who 引导的从句紧跟在人物之后。它说明涉及哪一类人，有逗号时也可补充已经明确的人物信息。"),
    ("called / named · 引入名称", r"\b(?:a|an|the) (?:book|plant|place|person|man|woman|scientist|researcher|city|town|village|island|method|process|sport|game|device|ship|company|project|festival|river|film|program) (?:called|named)\b", "called 或 named 短语跟在名词后面，引出这个人或事物的名称。读到名称后接回前面的句子主干。"),
    ("what X means / does · 整体作成分", r"\bwhat (?:I|you|he|she|we|they|it) (?:means?|says?|does?|saw|said|found|did|expected|wanted|needed|noticed|thought|felt|called)\b", "what 引导的部分合起来表示「……的内容、所做的事或具有的含义」。what 指代的内容同时是从句中动词的宾语。"),
    ("whether · 未定的可能", r"\b(?:wonder(?:s|ed)?|ask(?:s|ed)?|know|knew|decide(?:s|d)?|test(?:s|ed)?|check(?:s|ed)?|tell|determine(?:s|d)?|see) whether\b", "whether 把「是否」引成一个语法整体，作为前面词的内容。它保留两个可能，可与 or 所列选项一起读。"),
    ("no longer · 变化后的状态", r"\bno longer\b", "no longer 表示过去持续存在的状态或习惯已经结束。它与紧跟的谓语一起交代变化后的情况。"),
    ("still · 状态延续", r"\bstill (?:is|are|was|were|has|have|had|can|could|works?|remains?|exists?|lives?|stands?|wears?|runs?|needs?|uses?|holds?|waits?|matters?)\b", "still 表示一种情况延续到叙述中的时点。它把这里的状态和前文的变化、时间差或期待联系起来。"),
    ("more and more · 逐步变化", r"\bmore and more\b", "重复的比较结构写出程度或数量逐步变化。后面的形容词或名词指出在增加的具体内容。"),
    ("as … as · 比较同一尺度", r"\bas (?:much|many|fast|slow|old|young|big|small|large|wide|long|short|high|low|deep|bright|cold|hot|warm|close|far|strong|soft|hard|light|heavy) as\b", "两个 as 把比较尺度夹在中间，最后的成分提供参照。用于数量时，much 对应不可数名词，many 对应可数名词复数。"),
    ("as a result · 引出后果", r"^(?:as a result|therefore|consequently)\b", "这个句首标记把句子的内容连到前文原因。理解本句时，可以回到前一句找促成它的情况。"),
    ("meanwhile · 切到同时发生的事", r"^meanwhile\b", "meanwhile 把视线切向同一时段内的另一件事。它常用于交替叙述两条线索。"),
    ("for years / centuries · 持续时间", r"\bfor (?:years|decades|centuries|months|weeks|days|hours|a long time)\b", "for 引出的时长回答「持续了多久」。与一个具体时间点搭配的 since 相比，这里的信息是一段长度。"),
    ("later / eventually · 推进时间线", r"^(?:later|eventually|finally)\s*,", "句首时间词把叙述推进到后面的阶段。逗号之后是此时发生的新动作或得到的结果。"),
    ("the first … to · 首次完成", r"\bthe first (?:person|man|woman|player|athlete|team|country|ship|scientist) to\b", "first 限定后面的名词，to 短语说明判断「第一」所依据的具体行动。"),
    ("too … to · 程度限制", r"\btoo (?:[a-z-]+ ){1,3}to [a-z-]+\b", "too 提出超出合适范围的程度，后面的 to 短语说明因此受限的动作。"),
    ("in order to · 交代目的", r"\bin order to\b", "in order to 后用动词原形说明主句中的行为要达到的目标。"),
    ("despite / in spite of · 让步短语", r"\b(?:despite|in spite of)\b", "这里先给出与结果可能相冲突的背景。despite 和 in spite of 后通常跟名词性成分，再联系主句看实际发生的事。"),
    ("what makes … · 聚焦原因或特征", r"\bwhat makes\b", "what makes 引出理解对象特点的一组信息。makes 之后通常跟受影响的对象，以及描述它产生何种变化或特征的成分。"),
    ("according to · 标明信息来源", r"\baccording to\b", "according to 把后面的信息归给某人、某份记录或一种说法。读到这里可以分清事实陈述及它依据的来源。"),
    ("over the next … · 接下来一段时间", r"\bover the next\b", "over the next 设定接下来的一段时长。常用来交代期间发生的累积变化或一连串事件。"),
    ("over time · 渐进变化", r"\bover time\b", "over time 表明变化逐步积累，没有指明单个发生的日期。常用于解释一种状态怎样演变。"),
    ("would later · 从过去看后来", r"\bwould (?:later|eventually|go on to)\b", "这里沿用前面建立的过去时视角，提前交代人物或事物在后来达到的结果。"),
    ("kept + -ing · 延续动作", r"\b(?:keeps?|kept) (?:coming|going|moving|trying|working|turning|falling|asking|running|looking|thinking|changing|growing|adding|saying|getting)\b", "keep 后接动作的 -ing 形式，表示它持续或多次发生。用过去式 kept 时，这是过去叙事中的反复动作。"),
    ("it took … to · 所需时间", r"\bit took\b[^,.?!;]{1,48}\b(?:seconds?|minutes?|hours?|days?|weeks?|months?|years?|decades?) to\b", "it took 之后的量给出消耗的时间；to 引出的动作是这段时间最终用来做成的事。"),
    ("had to · 当时的必要性", r"\bhad to [a-z]+\b", "had to 指叙述中当时必须采取的行动。与它相连的原因通常可从前后语境里的限制找到。"),
    ("manage / fail to · 尝试的结果", r"\b(?:manages?|managed|fails?|failed) to [a-z]+\b", "这类动词先交代尝试成功或未能完成，to 后的动作说明尝试的具体内容。"),
    ("at the end of · 定位末尾", r"\bat the end of\b", "of 后的部分给出参照范围，at the end 指这个范围的末端，可指时间段或事物位置。"),
    ("either … or · 列出可能", r"\beither\b[^,.?!;]{2,48}\bor\b", "either 和 or 把两种可能放到同一位置。两项可以是名词、动作或整个从句。"),
    ("both … and · 条件并列", r"\bboth\b[^.?!;]{2,48}\band\b", "both 和 and 把两项同时列入。阅读时可辨认两项的并列范围以及它们共同承接的谓语。"),
    ("not yet · 尚未达到", r"\bnot yet\b", "yet 把「尚未」限制在叙述时点，语气保留后来可能达到该状态的空间。"),
    ("what began as · 从起点写变化", r"\bwhat (?:began|started) as\b", "what 从句表示后来发生变化的那件事。as 后面的成分概括了它最初的形态。"),
    ("as well as · 增补一项", r"\bas well as\b(?! (?:he|she|they|you|we|it) (?:can|could|did|do)\b)", "as well as 可以在已有一项后再补一项。确认两项所指的范围，有助于看清重点和次序。"),
    ("be likely to · 表达可能性", r"\b(?:is|are|was|were|be) (?:more |less )?likely to\b", "likely 表示可能性，to 后面说可能发生的动作。more 或 less 会改变这里判断的程度。"),
    ("known as / known for · 称呼与特征", r"\bknown (?:as|for)\b", "known as 后通常是名称或身份，known for 后说明令人熟知的原因或特征。读原句时先看介词。"),
    ("depend on · 找出影响因素", r"\b(?:depend|depends|depended) on\b", "depend on 后面的成分是前面的结果或判断所依赖的条件，常用于解释变化由什么因素决定。"),
    ("in terms of · 限定讨论角度", r"\bin terms of\b", "in terms of 后面的名词性成分指定衡量标准。它缩小了句子前半部分所谈论的范围。"),
    ("one reason … that · 从结论回到原因", r"\bone reason (?:is|was) that\b", "one reason 表示这个解释只是原因之一，that 从句随后把这一项原因交代完整。"),
    ("along with · 补充同列信息", r"\balong with\b", "along with 后补充一项伴随的人或物。若它插在主语后面，主语的中心通常仍在前面。"),
)]


def transfer_rules(root):
    """Read the expressions and bilingual examples from the former Expression tab."""
    script = """
        import { PATTERNS } from './tools/study-patterns.mjs';
        process.stdout.write(JSON.stringify(PATTERNS.map(({regex, ...entry}) => ({
            ...entry, patternSource: regex.source,
        }))));
    """
    data = subprocess.check_output(["node", "--input-type=module", "-e", script], cwd=root)
    rules = []
    for item in json.loads(data):
        if item["id"] in {"against-odds", "not-but"}:
            continue
        pattern = re.compile(item["patternSource"], re.I)
        example = next((ex for ex in item["examples"] if pattern.search(ex["en"])), None)
        if example:
            rules.append((item["pattern"], pattern, item["meaning"], {"en": example["en"], "zh": example["zh"]}))
    return rules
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


def base_frequency(word, counts):
    stems = [word]
    for suffix in ("s", "es", "ed", "ing", "er", "ly"):
        if word.endswith(suffix):
            stem = word[:-len(suffix)]
            stems.extend((stem, stem + "e"))
            if stem.endswith(stem[-1:] * 2):
                stems.append(stem[:-1])
    if word.endswith(("ied", "ies")):
        stems.append(word[:-3] + "y")
    return max(100 if stem in BASIC_WORDS else counts[stem] for stem in stems)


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


def study_points(chapter, sentences, expressions, contexts, notes, rules, lexicon, counts, meanings):
    paragraphs = chapter["paragraphs"]
    by_paragraph = [[] for _ in paragraphs]
    for sentence in sentences:
        by_paragraph[sentence["paragraph"]].append(sentence["text"])

    def entry(kind, paragraph, quote, meaning=None, example=None, **extra):
        example = example or next((line for line in by_paragraph[paragraph] if quote in line), quote)
        return {"kind": kind, "paragraph": paragraph, "quote": quote, "example": example,
                **({"meaning": meaning} if meaning else {}), **extra}

    limit = POINT_COUNTS[chapter["difficulty"]]
    selected = []
    distribution = Counter()

    def take(item):
        paragraph, quote = item["paragraph"], item["quote"]
        existing = next((prior for prior in selected if prior["paragraph"] == paragraph
                         and (occurrence(prior["quote"], quote) or occurrence(quote, prior["quote"]))), None)
        if existing:
            if item.get("transfer"):
                existing.setdefault("transfer", item["transfer"])
            if item["kind"] == "context" and item["meaning"] != existing.get("meaning"):
                existing.setdefault("explanation", item["meaning"])
            return
        if len(selected) == limit:
            return
        selected.append(item)
        distribution[paragraph] += 1

    for note in notes:
        take(entry("close", **note))
    for item in expressions:
        take(entry("phrase", **item))
    for item in contexts:
        take(entry("context", item["paragraph"], item["quote"], item["meaning"],
                   label=item["word"], partOfSpeech=item["partOfSpeech"]))

    for label, pattern, meaning, transfer in rules:
        matches = [(sentence, anchor[0]) for sentence in sentences
                   if (anchor := pattern.search(sentence["text"]))]
        if not matches:
            continue
        # Attach a reusable example to the same source line when its structure is already taught there.
        taught = {item["example"] for item in selected
                  if (anchor := pattern.search(item["example"]))
                  and (occurrence(item["quote"], anchor[0]) or occurrence(anchor[0], item["quote"]))}
        sentence, quote = min(matches, key=lambda pair: (
            pair[0]["text"] not in taught,
            distribution[pair[0]["paragraph"]],
            abs(len(WORD.findall(pair[0]["text"])) - 19),
        ))
        take(entry("grammar", sentence["paragraph"], quote, meaning, example=sentence["text"],
                   label=label, **({"transfer": transfer} if transfer else {})))

    # Add only vocabulary whose concise dictionary sense occurs in the matching Chinese paragraph.
    vocabulary = {}
    for sentence in sentences:
        paragraph, text = sentence["paragraph"], sentence["text"]
        for match in WORD.finditer(text):
            quote = match[0]
            word = normalized(quote)
            term = lexicon.get(word)
            if not term or not quote.islower() or len(word) < 5 or base_frequency(word, counts) > 60 or word in vocabulary:
                continue
            senses = re.findall(r"[\u3400-\u9fff]{2,12}", term["short"])
            meaning = next((sense for sense in senses if sense in meanings[paragraph]), None)
            if meaning:
                vocabulary[word] = entry("vocabulary", paragraph, quote, meaning, example=text,
                                         phonetic=term.get("phonetic", ""))

    for item in sorted(vocabulary.values(), key=lambda e: (distribution[e["paragraph"]], base_frequency(e["quote"], counts))):
        if len(selected) == limit:
            break
        take(item)

    # Use the source's bilingual paragraphs for the remaining reading points.
    for paragraph in sorted(range(len(paragraphs)), key=lambda p: (distribution[p], p)):
        if len(selected) == limit:
            break
        used = {item["example"] for item in selected if item["paragraph"] == paragraph}
        example = min(by_paragraph[paragraph], key=lambda s: (s in used, len(WORD.findall(s)) < 7))
        take(entry("paragraph", paragraph, example))

    assert len(selected) == limit, f"Insufficient study points: {chapter['id']}"
    return sorted(selected, key=lambda item: (item["paragraph"], paragraphs[item["paragraph"]].index(item["quote"])))


def recommended_recitation(paragraphs, timing, primary, authored, points):
    paragraph_words = [len(COVERAGE_WORD.findall(p)) for p in paragraphs]
    total = sum(paragraph_words)
    point_count = Counter(item["paragraph"] for item in points if item["kind"] != "paragraph")
    windows = []
    for first in range(len(paragraphs)):
        covered = 0
        for last in range(first, len(paragraphs)):
            if not timing["paragraphs"][last]:
                break
            covered += paragraph_words[last]
            if covered * 100 > total * 70:
                break
            if covered * 100 >= total * 50:
                indices = range(first, last + 1)
                rank = (primary not in indices, -len(authored.intersection(indices)),
                        abs(covered * 5 - total * 3), -sum(point_count[p] for p in indices), first)
                windows.append((rank, indices, covered))
    assert windows, "No continuous bilingual recitation range within 50–70 percent"
    _, best, covered = min(windows, key=lambda window: window[0])
    return {"paragraphs": list(best), "coveredWords": covered, "totalWords": total}


def compile_guides(root, catalog, editorial, timings, explanations, lexicon, meanings):
    cards = {path.parent.name[:6].lower(): path for path in (root / CORPUS).glob("C0?-*/C0?-*/制作说明.md")}
    if set(cards) != {chapter["id"] for chapter in catalog}:
        raise ValueError("Study guide sources do not cover the chapter catalogue")
    counts = Counter(word for chapter in catalog for word in {
        normalized(word) for word in WORD.findall(" ".join(chapter["paragraphs"]))
    })
    rules = [(label, pattern, meaning, None) for label, pattern, meaning in STRUCTURES] + transfer_rules(root)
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

        expressions = [
            {"paragraph": p["paragraph"], **phrase}
            for p in entry["passages"] for phrase in p["phrases"]
            if phrase["meaning"] != "开篇核心表达"
        ]
        expressions.extend(manuscript_phrases(source, paragraphs))
        expressions = list({(p["paragraph"], p["quote"].lower()): p for p in reversed(expressions)}.values())[::-1]
        contexts = select_contexts(entry["contexts"], expressions, counts, len(catalog))
        notes = explanations.get(cid, [])
        for note in notes:
            assert note["quote"] in paragraphs[note["paragraph"]], f"Unbound study explanation: {cid}"
            assert all(isinstance(note.get(k), str) and note[k].strip()
                       for k in ("quote", "meaning", "explanation")), f"Incomplete study explanation: {cid}"
        points = study_points(chapter, timing["sentences"], expressions,
                              [item for item in entry["contexts"] if item["id"] in contexts],
                              notes, rules, lexicon, counts, meanings[cid]["paragraphs"])
        guides[cid] = {
            "contexts": contexts,
            "points": points,
            "recitation": recommended_recitation(paragraphs, timing, primary, authored, points),
        }
    return guides
