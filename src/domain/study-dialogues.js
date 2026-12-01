/**
 * Curated flagship dialogue scenarios (per-chapter dialogues in learning-editorial.json take precedence).
 */

export const FLAGSHIP_DIALOGUES = {
  "c04-19": {
    title: "咖啡馆闲聊 · 讲讲在冰岛熬夜看日落",
    turns: [
      {
        speaker: "Friend",
        avatar: "A",
        en: "Did you actually get much sleep when you visited Iceland in June?",
        zh: "你六月去冰岛玩的时候，真的睡得着觉吗？",
      },
      {
        speaker: "You",
        avatar: "我",
        isUser: true,
        intent:
          "回应：头几天熬夜守着看日落，太阳贴着天边以低角度慢慢滑，而不是直接落下去。",
        en: "Barely! I stayed up to watch the sunset around midnight—it slid along the edge of the sky at a low angle rather than dropping out of sight.",
        zh: "几乎没睡！我熬夜等到午夜看日落，它以很低的角度沿着天边滑行，而不是直接掉出视线。",
      },
      {
        speaker: "Friend",
        avatar: "A",
        en: "So did it get pitch dark right after midnight?",
        zh: "那午夜一过，天就彻底黑下来了吗？",
      },
      {
        speaker: "You",
        avatar: "我",
        isUser: true,
        intent:
          "补充画面：完全没有黑，天空一直淡亮，坐在海港长椅上都亮得足够看书。",
        en: "Not at all. The sky stayed pale all night—on a bench by the harbour, there was actually enough light to read a book.",
        zh: "完全没有。整夜天空都是淡亮的——坐在海港边的长椅上，亮得居然足够看书。",
      },
    ],
  },
  "c01-23": {
    title: "分享一个真实故事 · 从反复失败里找线索",
    turns: [
      {
        speaker: "Friend",
        avatar: "A",
        en: "How did Tu Youyou's team finally crack the problem after so many failed tests?",
        zh: "屠呦呦团队在那么多次实验失败之后，最后是怎么找到突破口的？",
      },
      {
        speaker: "You",
        avatar: "我",
        isUser: true,
        intent:
          "解释起初的不稳定：青蒿起初很有希望，但结果总是不稳定、没法复现。",
        en: "At first, sweet wormwood looked really promising, but the results would not stay still whenever they repeated the test.",
        zh: "一开始青蒿看起来很有希望，但每次团队重复实验，结果总是不稳定。",
      },
      {
        speaker: "Friend",
        avatar: "A",
        en: "So what made her go back to the old medical texts?",
        zh: "那后来是什么促使她重新翻回古医书的？",
      },
      {
        speaker: "You",
        avatar: "我",
        isUser: true,
        intent:
          "点出关键线索：古方里提到了冷水绞汁，让她意识到高温煮沸可能破坏了有效成分。",
        en: "One short instruction mentioned soaking the plant in cool water rather than boiling it, which gave her the crucial clue.",
        zh: "一句简短的古方提到用冷水浸泡绞汁而不是煮沸，正好给了她最关键的线索。",
      },
    ],
  },
  "c02-19": {
    title: "翻旧相册 · 讲讲那张奇特的全家福",
    turns: [
      {
        speaker: "Friend",
        avatar: "A",
        en: "Wait—why is there a random glove sitting on the bench in your family photo?",
        zh: "等等——你们家这张合影的长椅上怎么孤零零摆着一只手套？",
      },
      {
        speaker: "You",
        avatar: "我",
        isUser: true,
        intent:
          "揭秘线索：其实爸在跑回来之前早就把位置算好了，手套就是他留下的站位标记。",
        en: "Look closely—Dad wasn't blurred at all. He left the glove there on purpose so he could run back and find his way back into the exact frame.",
        zh: "你仔细看——爸爸一点都没糊。那是他故意留在那里的标记，这样按下定时快门后跑回来还能准确找回位置。",
      },
      {
        speaker: "Friend",
        avatar: "A",
        en: "Haha, no wonder he looks slightly out of breath in the picture!",
        zh: "哈哈，难怪照片里他看起来稍微有点喘！",
      },
      {
        speaker: "You",
        avatar: "我",
        isUser: true,
        intent: "收尾感叹：对，虽然只差几秒钟，但他正好站回了原本预留的位置。",
        en: "Exactly—slightly out of breath, with one hand in his pocket, standing right where he had meant to stand.",
        zh: "没错——稍微有点气喘，一只手插在口袋里，正好站在他原本打算站的位置上。",
      },
    ],
  },
  "c03-23": {
    title: "聊音频与声音 · 声音到底是怎么传到耳朵里的？",
    turns: [
      {
        speaker: "Friend",
        avatar: "A",
        en: "When someone speaks across the room, does the air from their mouth actually hit your ear?",
        zh: "别人在房间那头说话时，真的是他嘴里的空气飞到了你耳朵里吗？",
      },
      {
        speaker: "You",
        avatar: "我",
        isUser: true,
        intent:
          "用「不是 A 而是 B」解释：传过来的不是空气本身，而是一种气压波纹。",
        en: "Actually no—what travels across the room is not the air itself, but a pattern of pressure.",
        zh: "其实不是——穿过房间的并不是空气本身，而是一种气压波动的传递模式。",
      },
      {
        speaker: "Friend",
        avatar: "A",
        en: "Like ripples moving across water?",
        zh: "就像水面上一圈圈推过去的波纹那样？",
      },
      {
        speaker: "You",
        avatar: "我",
        isUser: true,
        intent:
          "顺着比喻接话：对，声波把前面的空气轻轻推紧再弹开，一路把振动传给鼓膜。",
        en: "Yes! Your voice squeezes the tiny particles of air right in front of your mouth, and they pass that push along.",
        zh: "对！你的声音把嘴前方的微小空气粒子挤压在一起，然后一排排把这股推动传过去。",
      },
    ],
  },
  "c05-18": {
    title: "交流背单词/学英语方法 · 为什么看熟了还是不会说？",
    turns: [
      {
        speaker: "Friend",
        avatar: "A",
        en: "I've reviewed this word list five times, yet I still freeze when I try to use them.",
        zh: "这组词我刷了五遍，怎么一到开口还是卡壳？",
      },
      {
        speaker: "You",
        avatar: "我",
        isUser: true,
        intent:
          "给出建议：别盯着英文问自己认不认识，盖住它，逼自己想一个具体场景。",
        en: "Instead of looking at the English word and asking if you know it, cover it up and try recalling it from a real situation.",
        zh: "别盯着英文问自己「我认不认识」，把英文盖住，试着在一个具体情境里把它想起来。",
      },
      {
        speaker: "Friend",
        avatar: "A",
        en: "That feels a lot harder than just flipping through flashcards though.",
        zh: "可那样做比直接翻词卡费劲多了呀。",
      },
      {
        speaker: "You",
        avatar: "我",
        isUser: true,
        intent:
          "点明道理：让脑子稍微费一点力（let it be a little hard），记忆才真正留得住。",
        en: "That's the whole point—let it be a little hard. Familiarity makes you feel ready, but active recall makes it stick.",
        zh: "关键就在这儿——让大脑稍微费点力。眼熟只给你错觉，主动回忆才真的留得住。",
      },
    ],
  },
  "c06-24": {
    title: "聊纪录片与大自然 · 小海龟怎么奔向大海？",
    turns: [
      {
        speaker: "Friend",
        avatar: "A",
        en: "Why do baby sea turtles mostly crawl out of the sand at night instead of noon?",
        zh: "为什么刚孵出来的小海龟多半挑夜里爬出沙面，而不是大中午？",
      },
      {
        speaker: "You",
        avatar: "我",
        isUser: true,
        intent:
          "解释温度规律：白天滚烫的沙子会让它们慢下来；等夜晚沙子变凉，它们才重新活跃。",
        en: "Hot sand during the day slows them down. They wait near the surface until the sand cools at night, and then become active again.",
        zh: "白天滚烫的沙子会让它们放慢行动。它们会在沙面下等着，直到夜里沙子凉下来才重新活跃。",
      },
      {
        speaker: "Friend",
        avatar: "A",
        en: "And do they come out one by one?",
        zh: "那它们是一只一只爬出来的吗？",
      },
      {
        speaker: "You",
        avatar: "我",
        isUser: true,
        intent: "描述壮观画面：不是，几分钟内几十只幼龟会一起从沙里涌出来。",
        en: "Usually together—within just a few minutes, dozens of hatchlings burst out of the sand at once and head toward the bright horizon.",
        zh: "通常是一起的——短短几分钟内，几十只幼龟会一齐从沙里涌出，朝海面亮处奔去。",
      },
    ],
  },
  "c07-24": {
    title: "开车闲聊 · 为什么导航老让人拐进奇怪的小路？",
    turns: [
      {
        speaker: "Friend",
        avatar: "A",
        en: "Why did the navigation app tell me to turn off the main road for just one minute?",
        zh: "刚才大路明明挺顺的，导航怎么突然叫我拐进小街省那一分钟？",
      },
      {
        speaker: "You",
        avatar: "我",
        isUser: true,
        intent:
          "解释「几乎打平」的路线：两条路预估时间只差一分钟时，任何微小变化都可能让算法倒向另一边。",
        en: "It's often a near tie—like 23 minutes against 24. A tiny update can tip the choice from one route to the other, almost like a coin toss.",
        zh: "经常是两条路时间几乎打平——比如 23 分钟对 24 分钟。一点点路况微调就可能让它像抛硬币一样倒向另一条。",
      },
      {
        speaker: "Friend",
        avatar: "A",
        en: "Still, turning onto a narrow side street feels way riskier than staying put.",
        zh: "话虽如此，钻进陌生窄小巷的感觉可比老实走大路折腾多了。",
      },
      {
        speaker: "You",
        avatar: "我",
        isUser: true,
        intent: "总结现实感受：对，软件只算预测分钟数，不算路口好不好开。",
        en: "True—the app only sees estimated minutes rather than how stressful a tight turn feels in real traffic.",
        zh: "确实——导航只看预估分钟数，可不管现实里窄路口拐弯有多费神。",
      },
    ],
  },
  "c08-18": {
    title: "聊摄影与构图 · 裁剪一张照片到底改变了什么？",
    turns: [
      {
        speaker: "Friend",
        avatar: "A",
        en: "I cropped out the busy street corner—doesn't the portrait look much cleaner now?",
        zh: "我把杂乱的街角全裁掉了，这张人像是不是干净多了？",
      },
      {
        speaker: "You",
        avatar: "我",
        isUser: true,
        intent:
          "提出另一面：画面确实更聚焦，但每次裁剪也会丢掉原本交代时间和地点的小线索。",
        en: "It definitely looks cleaner, though every crop also throws something away—like the street clues that told us where and when you were.",
        zh: "画面确实利落多了，不过每次裁剪也会舍掉一些东西——比如那些交代当时在哪儿、发生了什么的街景线索。",
      },
      {
        speaker: "Friend",
        avatar: "A",
        en: "So do you think cropping makes a photo less honest?",
        zh: "那你觉得裁剪会让照片变得不够真实吗？",
      },
      {
        speaker: "You",
        avatar: "我",
        isUser: true,
        intent:
          "温和表达：与其说不真实，不如说它更聚焦于你想讲的某一个片段，而不再忠实于当时的完整现场。",
        en: "Maybe less faithful to the whole moment, rather than dishonest—it turns a wide memory into one deliberate focus.",
        zh: "与其说不诚实，不如说它对当时的完整现场没那么忠实了——把一段宽广的记忆收束成了一个刻意突出的焦点。",
      },
    ],
  },
  "c09-01": {
    title: "聊中国神话 · 怎样用英文讲清「精卫填海」",
    turns: [
      {
        speaker: "Friend",
        avatar: "A",
        en: "I heard the Chinese idiom 'Jingwei fills the sea'—what's the story behind it?",
        zh: "我听说过「精卫填海」这个成语，它背后到底是个什么故事？",
      },
      {
        speaker: "You",
        avatar: "我",
        isUser: true,
        intent:
          "简要讲故事：小鸟日复一日衔木石投进大海，看起来几乎不可能，却一直坚持。",
        en: "It's about a tiny bird carrying twigs and pebbles day after day to fill the Eastern Sea—a task that looks almost impossible.",
        zh: "讲的是一只小鸟日复一日衔着树枝和石子想去填平东海——一件看起来几乎不可能完成的事。",
      },
      {
        speaker: "Friend",
        avatar: "A",
        en: "So when do people actually use that phrase today?",
        zh: "那现代人一般在什么场合用这个成语？",
      },
      {
        speaker: "You",
        avatar: "我",
        isUser: true,
        intent:
          "点出核心用法：它成了一个固定说法（a set phrase），用来形容面对巨大困难仍不放弃的人。",
        en: "It became a set phrase to describe someone who keeps going against enormous odds, without giving up.",
        zh: "后来它成了一个固定成语，用来形容人在面对巨大悬殊的困难时依然坚持不懈。",
      },
    ],
  },
};
