# 内容深度精修执行手册（适配 Antigravity 分批协作）

本手册用于补齐 270 篇听力内容的三项深度精修工作：
1. **269 篇句内语境词义（`contexts`）**
2. **261 篇高质量情景对话（`dialogue`）**
3. **270 篇人工听审复核（`humanReviewed`）**

---

## 一、硬性校验规则（`tools/build.py` 与 `merge_editorial_enrichment.py` 强制门禁）

### 1. 句内语境词义 `contexts`（建议每篇 4–6 条）
每条必须满足：
- `id`：全篇唯一，格式 `^[a-z0-9-]+$`（建议 `<cid>-ctx-1`、`<cid>-ctx-2`…）
- `paragraph`：整数段落索引（`0` 开始，必须在 `data/chapters.json` 该篇 `paragraphs` 范围内）
- `word`：**纯小写英文单词**（匹配 `^[a-z]+(?:'[a-z]+)?$`，不可含空格或大写）
- `quote`：**必须是原文 `paragraphs[paragraph]` 的逐字精确子串**，且包含 `word`（大小写不敏感匹配）
- `partOfSpeech`：词性缩写（如 `n.` / `v.` / `adj.` / `adv.` / `phr.`）
- `meaning`：结合本句语境的准确中文释义（10–30 字）
- `inlineMeaning`：行内短释义，**严格 ≤ 12 个中文字符**

### 2. 高质量情景对话 `dialogue`（每篇 1 组，4–6 轮）
已接入按篇按需加载（存在 `data/learning-editorial.json` 的 `dialogue` 字段，**不占用首屏 JS 预算**，`buildDialogueScenario` 会优先读取）。每篇必须满足：
- `title`：场景标题（如 `"咖啡馆闲聊 · 讲讲在冰岛熬夜看日落"`）
- `turns`：至少 4 轮对话数组，交替由 `Friend`（`avatar: "A"`）与 `You`（`avatar: "我"`, `isUser: true`, 必填 `intent` 中文表达意图提示）组成；每轮包含自然地道的 `en` 与 `zh`，并融入本篇核心表达。

### 3. 人工听审 `humanReviewed`（严格禁止 AI 伪造）
按 `AGENTS.md` 与 `tools/build.py` 规则：**绝不能通过脚本批量把 `humanReviewed` 改为 `true`**。必须由真人逐段/逐组听审确认首尾词完整后，在 `data/timings.json` 对应篇目的 `paragraphReviews` 与 `groupReviews` 中填写真实 `reviewer`、带时区的 ISO `reviewedAt`、`firstWordComplete: true`、`lastWordComplete: true`，并将 `status` 设为 `"reviewed"`；全部区间审完后 `humanReviewed` 才可置为 `true`。

---

## 二、分批交付与校验命令（推荐按 C01–C09 分 9 批执行）

让 Antigravity 每次处理 **1 个分类（30 篇）** 或 **10 篇为 1 小批**，输出一个 JSON 文件（如 `qa/tmp/enrich-c01.json`），然后运行：

```sh
# 1. 先做干跑校验（检查所有 quote 是否为原文精确子串、inlineMeaning <= 12 字、dialogue 结构完整）
python3 tools/merge_editorial_enrichment.py qa/tmp/enrich-c01.json --dry-run

# 2. 校验 0 错误后正式合并进 data/learning-editorial.json
python3 tools/merge_editorial_enrichment.py qa/tmp/enrich-c01.json

# 3. 跑构建与单测确认全仓通过
npm run build && npm test
```

---

## 三、可直接发给 Antigravity 的分批 Prompt 模板

> 你正在协助完善 `/Users/codex/codex/between` 项目的英语听读编辑数据。请先阅读 `docs/CONTENT-ENRICHMENT-GUIDE.md` 和 `tools/merge_editorial_enrichment.py`。
>
> 本次任务：为 **C01 分类（`c01-01` 至 `c01-30`，跳过已有 `contexts` 或旗舰对话的篇目）** 生成高质量的句内语境词义（每篇 4–5 条高价值多义词/地道搭配核心词）与 4 轮日常口语情景对话（融入本篇核心表达），输出到 `qa/tmp/enrich-c01.json`。
>
> 要求：
> 1. 所有 `quote` 必须从 `data/chapters.json` 对应段落原样截取，严禁改写标点或大小写；
> 2. `word` 必须为纯小写单字且出现在 `quote` 中，`inlineMeaning` 严格 ≤ 12 字；
> 3. 对话须自然口语化，禁止照抄原文长句；
> 4. 生成后立即执行 `python3 tools/merge_editorial_enrichment.py qa/tmp/enrich-c01.json --dry-run`，修复所有报错直至 0 错误，再执行正式合并并跑 `npm run build && npm test` 验证通过。
