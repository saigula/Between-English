/**
 * Source patterns and bilingual examples compiled into the chapter study points.
 */

export const PATTERNS = [
  {
    id: "rather-than",
    pattern: "A rather than B",
    regex: /\brather than\b/i,
    meaning:
      "强调「选择或呈现 A，而不是通常以为的 B」，比单纯说 not B 更地道、更有画面感。",
    examples: [
      {
        scene: "职场沟通",
        en: "Let's talk it through in person rather than trading twenty emails.",
        zh: "咱们当面过一遍吧，别来回发二十封邮件了。",
      },
      {
        scene: "日常生活",
        en: "We walked along the river rather than taking the crowded subway.",
        zh: "我们沿着河边走，没去挤地铁。",
      },
      {
        scene: "学习方式",
        en: "Retell the idea in your own words rather than memorizing every letter.",
        zh: "用自己的话把意思复述出来，而不是逐字死背。",
      },
    ],
  },
  {
    id: "instead-of",
    pattern: "instead of + doing / noun",
    regex: /\binstead of\b/i,
    meaning:
      "表示「用后者替代前者」，口语里经常放在句首或句尾直接点出改变的做法。",
    examples: [
      {
        scene: "日常选择",
        en: "Instead of checking the dictionary right away, listen to the sentence once more.",
        zh: "先别急着翻词典，把这句再听一遍。",
      },
      {
        scene: "朋友聊天",
        en: "I stayed home and cooked instead of ordering takeout.",
        zh: "我留在家里自己做了饭，没点外卖。",
      },
    ],
  },
  {
    id: "not-but",
    pattern: "not A, but B",
    regex: /\bnot\b[^.?!]{1,40}\bbut\b/i,
    meaning:
      "先否定常见误解（not A），紧接着给出真正的核心（but B），用来解释现象特别清晰。",
    examples: [
      {
        scene: "表达观点",
        en: "What matters is not how fast you read, but how clearly you can explain it.",
        zh: "重要的不是读得多快，而是能不能讲清楚。",
      },
      {
        scene: "澄清误会",
        en: "It's not that the word is rare, but that it blends into the words around it.",
        zh: "不是这个词生僻，而是它和旁边的词连读在了一起。",
      },
    ],
  },
  {
    id: "enough-to",
    pattern: "enough + noun/adj + to do",
    regex: /\benough\b[^.?!]{0,30}\bto\s+[a-z]+/i,
    meaning:
      "「足够……去做某事」，日常形容时间、光线、预算或把握刚够用时极高频。",
    examples: [
      {
        scene: "日常表达",
        en: "There's enough time to grab a coffee before the train leaves.",
        zh: "火车开之前还有足够的时间买杯咖啡。",
      },
      {
        scene: "学习反馈",
        en: "The audio is clear enough to catch every pause.",
        zh: "这段音频足够清楚，连每次停顿都听得出来。",
      },
    ],
  },
  {
    id: "against-odds",
    pattern: "keep going / against odds",
    regex: /\b(?:keep|kept) going\b|\bagainst (?:all |the )?odds\b/i,
    meaning: "讲述「顶住困难继续推进」或「起初如何、后来反转」的叙事连接方式。",
    examples: [
      {
        scene: "个人经历",
        en: "At first it sounded too fast, but after three listens the rhythm clicked.",
        zh: "起初觉得语速太快，听完三遍后节奏一下子就通了。",
      },
      {
        scene: "鼓励朋友",
        en: "Keep going—you're closer to speaking smoothly than you think.",
        zh: "继续练下去——你离流利开口比自己以为的更近。",
      },
    ],
  },
  ...[
    [
      "used-to",
      "used to + 动词原形",
      /\b(?:I|you|he|she|we|they) used to \w+/i,
      "说过去常有的习惯或状态，常和现在的情况搭配。",
      ["I used to take the bus to work.", "我以前常坐公交去上班。"],
      ["We used to meet here every Friday.", "我们以前每周五都在这儿见面。"],
    ],
    [
      "as-if",
      "as if + 从句",
      /\bas if\b/i,
      "用「仿佛……」描述说话人看到、听到或感到的样子。",
      ["It looks as if it's going to rain.", "看起来像是要下雨了。"],
      ["He spoke as if he knew the answer.", "他讲得好像已经知道答案了。"],
    ],
    [
      "by-the-time",
      "by the time + 从句",
      /\bby the time\b/i,
      "以一件事发生的时刻为界，说明另一件事在此之前已发生或将完成。",
      [
        "By the time I got home, the bread had cooled.",
        "我到家时，面包已经凉了。",
      ],
      [
        "By the time you arrive, I'll have finished dinner.",
        "等你到的时候，我已经吃完晚饭了。",
      ],
    ],
    [
      "as-soon-as",
      "as soon as + 从句",
      /\bas soon as\b/i,
      "说明一个动作一发生，另一个动作就紧跟着发生。",
      ["Call me as soon as you arrive.", "你一到就给我打电话。"],
      ["The baby smiled as soon as she saw her dad.", "宝宝一看见爸爸就笑了。"],
    ],
    [
      "turned-out",
      "it turns out / it turned out",
      /\bit turn(?:s|ed) out\b/i,
      "引出后来发现的事实，常用于讲故事时揭示结果。",
      [
        "It turned out that we were on the same train.",
        "后来才发现我们坐的是同一趟火车。",
      ],
      [
        "It turns out you don't need a ticket after six.",
        "原来六点以后不用买票。",
      ],
    ],
    [
      "end-up",
      "end up + doing / 地点",
      /\b(?:end|ends|ended|ending) up\b/i,
      "交代事情最后的结果，尤其适合说和初衷有变化的经历。",
      ["We ended up making dinner at home.", "我们最后还是在家做了晚饭。"],
      [
        "If you follow that path, you'll end up by the river.",
        "沿着那条路走，最后会到河边。",
      ],
    ],
    [
      "at-least",
      "at least",
      /\bat least\b/i,
      "给出你能确定的最低数量，或在不顺利的情况下点出一件有利的事。",
      [
        "Give yourself at least ten minutes to get there.",
        "给自己留至少十分钟走过去。",
      ],
      [
        "The café was closed, but at least we found somewhere to sit.",
        "咖啡馆关门了，但我们总算找到了坐的地方。",
      ],
    ],
    [
      "about-to",
      "be about to + 动词原形",
      /\b(?:is|are|was|were|am) about to\b/i,
      "表示行动就在眼前，适合接一个突然出现的情况。",
      [
        "I'm about to leave. Can I call you later?",
        "我正要出门，晚点给你打电话可以吗？",
      ],
      [
        "We were about to sit down when the bell rang.",
        "我们刚要坐下，铃就响了。",
      ],
    ],
    [
      "at-the-same-time",
      "at the same time",
      /\bat the same time\b/i,
      "连接同时发生的动作，也可以并列并存的两种感受。",
      [
        "We both reached for the book at the same time.",
        "我们俩同时伸手去拿那本书。",
      ],
      ["I felt nervous and excited at the same time.", "我既紧张又兴奋。"],
    ],
    [
      "at-first",
      "at first",
      /\bat first\b/i,
      "引出事情开始时的情况，后面常接后来发生的变化。",
      [
        "At first I found the route confusing, but it soon became familiar.",
        "起初我觉得这条路线很绕，后来很快就熟了。",
      ],
      [
        "At first, she thought the shop was closed.",
        "一开始，她以为那家店已经关门了。",
      ],
    ],
    [
      "in-fact",
      "in fact",
      /\bin fact\b/i,
      "补充能让前一句更具体的事实，也可以引出修正。",
      [
        "The walk is short. In fact, it only takes five minutes.",
        "路很短，其实只要走五分钟。",
      ],
      [
        "I thought I'd met her before. In fact, it was her sister.",
        "我以为我见过她，其实我见过的是她姐姐。",
      ],
    ],
    [
      "run-out",
      "run out of + 名词",
      /\b(?:run|runs|ran|running) out of\b/i,
      "说明手头的时间、材料或物品用完了。",
      ["We ran out of milk this morning.", "今天早上我们的牛奶喝完了。"],
      [
        "We're running out of time. Let's choose one option.",
        "时间快用完了，咱们选一个吧。",
      ],
    ],
    [
      "even-if",
      "even if + 从句",
      /\beven if\b/i,
      "提出一个可能的情况，说明主句里的决定或结果依然成立。",
      ["I'll go for a walk even if it rains.", "即使下雨我也会去散步。"],
      [
        "Even if we miss this bus, we can take the next one.",
        "即使错过这班车，我们也可以坐下一班。",
      ],
    ],
    [
      "for-the-first-time",
      "for the first time",
      /\bfor the first time\b/i,
      "表达第一次经历某件事，常放在句末突出这个细节。",
      ["I tried making bread for the first time.", "我第一次尝试做面包。"],
      [
        "We saw snow for the first time that winter.",
        "那年冬天我们第一次看到了雪。",
      ],
    ],
    [
      "stand-out",
      "stand out",
      /\b(?:stand|stands|stood) out\b/i,
      "形容某人或某个特点特别显眼，让人一下注意到。",
      ["The red cover stood out on the shelf.", "红色封面在书架上很显眼。"],
      [
        "What makes this design stand out is its simplicity.",
        "这个设计最醒目的地方是它够简洁。",
      ],
    ],
    [
      "every-time",
      "every time + 从句",
      /\bevery time (?:I|you|he|she|we|they|the)\b/i,
      "把经常出现的情境和随后发生的动作连起来。",
      [
        "Every time I pass this shop, I remember that summer.",
        "每次经过这家店，我都会想起那个夏天。",
      ],
      [
        "She writes down a question every time she reads a chapter.",
        "她每读完一章就记下一个问题。",
      ],
    ],
    [
      "not-a-single",
      "not a single + 可数名词",
      /\bnot a single\b/i,
      "用在否定句里，强调一个都没有。",
      ["There wasn't a single seat left.", "一个空位都没剩。"],
      [
        "He didn't say a single word on the way home.",
        "回家的路上他一个字也没说。",
      ],
    ],
    [
      "full-of",
      "be full of + 名词",
      /\b(?:is|are|was|were) full of\b/i,
      "描述某处充满什么，或某人有很多某种感受、想法。",
      [
        "The kitchen was full of the smell of fresh bread.",
        "厨房里满是新鲜面包的香气。",
      ],
      [
        "Her notebook is full of little sketches.",
        "她的笔记本里画满了小速写。",
      ],
    ],
    [
      "for-granted",
      "take … for granted",
      /\b(?:take|takes|took)\b[^.!?]{1,65}\bfor granted\b/i,
      "把习以为常的东西视作理所当然，常用来提醒别人重新注意它。",
      [
        "I used to take hot water for granted.",
        "我以前觉得有热水是理所当然的。",
      ],
      ["Don't take her help for granted.", "别把她的帮忙当成理所当然。"],
    ],
    [
      "one-of",
      "one of the + 复数名词",
      /\bone of the\b/i,
      "从一组人、物或经历中挑出一个。one 是主语时，动词按单数搭配。",
      [
        "This is one of my favourite places to read.",
        "这是我最喜欢的阅读地点之一。",
      ],
      ["One of the windows was still open.", "其中一扇窗户还开着。"],
    ],
  ].map(([id, pattern, regex, meaning, ...examples]) => ({
    id,
    pattern,
    regex,
    meaning,
    examples: examples.map(([en, zh]) => ({ en, zh })),
  })),
];
