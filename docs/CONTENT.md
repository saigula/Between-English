# Between Listening 1.1 · 内容与音频来源

## 当前 270 篇双语稿与合成朗读

九个板块各 30 篇。英文、中文和字幕来自当前稿件与这批音频的时间轴。正文和译文署名为句间 Between English。朗读由 Google Gemini TTS 在制作阶段生成，逐篇声线、署名、许可来源和地区备注见 `data/sources.json`。应用使用离线文件播放。正式发行前须按地区核实合成语音再分发条款。

## 126 篇历史版本

上一批入库 126 篇，每个分类 14 篇，合计约 9 小时 7 分钟。完整篇目和原始素材见[九类稿件总目录](../assets/九大分类内容创作规范/第一版270篇文章源文件/README.md)。

- 英文正文逐字取自各篇 `en-narration.txt`（标题行只用于朗读，不作为段落）；逐段中文取自 `中英对照.md`。简介取自制作说明的「独特钩子」，概览取自「听完能复述的一句话」。
- 首批九篇的分段大意与背诵选段见 `pipeline/new-nine-editorial.json`。新增篇目采用制作说明的段落范围、复述建议和语境词组，需补充分段的篇目见 `pipeline/listening-sections.json`。c04-19 第一段另有四条词语语境注释。这些内容供听读和背诵使用，尚待教学效果验证。
- 音频：edge-tts 7.3.1 调用 Microsoft Edge 在线语音 `en-GB-SoniaNeural`，`--rate=-5%`，开发期一次性生成 MP3 与句级 SRT（`assets/audio/listening/<id>.mp3/.srt`），应用运行时不联网、不做 TTS。这是 AI 合成语音，不是真人朗读者。Microsoft 该服务用于再分发和商用的条款尚未核实，发行前须确认；各地区规则可能不同。
- 句子按源文词序对应到 SRT 的字幕行，段落与分组范围取所含句子的首尾。相邻字幕边界重叠时，应用中的句子起点取上一句终点。行舟播放器按句显示当前原文。人工复听状态逐段登记。
- 编辑目标难度 1–4 对应简单，5–6 对应较难，7–10 对应困难。这些是项目编辑标签。事实核查状态见各篇制作说明。
- 离线词典沿用同一个 ECDICT 快照及其 SHA-256。本次补充 1,750 个词条，其中 35 个是根据正文编写的项目释义，见 `pipeline/listening-glosses.json`。

### 首批九篇原始记录

| ID | 时长（秒） | 段落 | 句级字幕 |
|---|---:|---:|---:|
| c01-23 | 517.36 | 20 | 89 |
| c02-19 | 282.07 | 23 | 75 |
| c03-23 | 555.24 | 25 | 104 |
| c04-19 | 249.02 | 12 | 51 |
| c05-18 | 227.61 | 10 | 57 |
| c06-24 | 535.87 | 23 | 93 |
| c07-24 | 471.00 | 20 | 89 |
| c08-18 | 223.48 | 10 | 47 |
| c09-01 | 240.28 | 13 | 60 |

## 第一版 270 篇稿件的音频制作

稿件总目录列出每篇的英文朗读稿、中英对照、制作说明与实际制作进度。成品链接指向独立的 MP3、SRT 和取自同一音频的时间轴。配乐由后期选择。[第一版 270 篇文章源文件](../assets/九大分类内容创作规范/第一版270篇文章源文件/README.md)

开发期用 `python3 tools/synthesize_listening.py C01-05` 按编号生成，所用环境安装 `edge-tts==7.3.1` 并提供 FFmpeg 和 FFprobe。新增稿件沿用英文题名、正文、同一声线和速度。工具核对音频格式、时长及字幕与英文原文的对应，再保存 MP3、SRT 和稿件目录内的 `时间轴.json`。已有音频可用 `--timings` 复核并补齐段落时间点。

稿件的配音和入库状态见总目录。将已生成时间轴的稿件接入应用时，运行 `python3 tools/import_completed_listening.py`。如果有需要扩充的词条，使用 `--dictionary /路径/ecdict.csv` 指定 `data/sources.json` 登记的 ECDICT 快照。工具核对 MP3、SRT、英文正文与归档时间轴，保留已经入库的条目和学习记录所用的篇目编号。

## 内容文件与校验

- `data/chapters.json` 保存目录、正文及音频路径。`data/meanings/{chapter}.json` 逐段保存中文释义，构建核对段落数量、正文哈希与非空译文。
- `data/learning-editorial.json` 保存伴听提示、背诵选段、解释及原文依据。词语语境按段落、引文与词的位置匹配。离线词典的通用释义与具体语境分开保存。
- [精学资料整理脚本](../tools/study_guides.py)在构建时将制作说明的词组、编辑讲解和可迁移句式对到原文。要点分别至少 15、20、25 条。词汇要点的简释需在对应中文段落内找到，迁移例句取自已有的[句型资料](../tools/study-patterns.mjs)。推荐背诵优先覆盖制作说明建议的内容，从原文选出占全篇 50%–70% 英文词数的连续范围，使用已有中英对照。时间轴使用原有音频范围。
- 词语语境优先呈现搭配、转义和具体文中用法，每篇最多三条，每段最多两条。普通词可点击查词。 [补充精讲](../data/study-explanations.json)逐条注明篇目、段落和原文锚点，由构建核对。
- `data/timings.json` 保存段落、分组与句级范围，并与正文及音频 SHA-256 绑定。每个可播放范围保存复核状态、版本与范围哈希。只有实际耳听确认首尾词完整后，审核者才能填写姓名、时间和确认值。
- 素材来源、合成语音说明、许可待确认事项及发行地区备注见 `data/sources.json`。ECDICT 许可和署名见 [`docs/licenses/ECDICT.txt`](licenses/ECDICT.txt)。

## 网页场景背景

浅色主题使用 `assets/art/maple-mist.webp`「雾水红叶」，深色主题使用 `assets/art/rain-window.webp`「雨窗茶席」。两幅图由句间项目使用内置 ImageGen 原创生成，参考用户提供的红叶雾水和静室暖光构图。素材用于句间界面装饰，随本地资源包分发，发行地区的生成内容适用条件以当地规则为准。

### 雾水红叶

```text
Create one original wide landscape (16:9 or wider) premium still image for the light mode of a Chinese bilingual literature reading website, full-bleed quiet atmospheric web backdrop. Style: original fine-art large-format landscape photograph with soft silver-gelatin grain, tactile organic detail and Chinese ink-painting restraint. View across a tranquil dark celadon pond at first light; a single mature Japanese maple branch drifts diagonally in from the upper right, with softly lit burnt vermilion and persimmon leaves and transparent dewdrops in small clustered groups; their reflected color subtly ripples in blue-green water. Held layers of drifting ivory mist, near water warm ash-green, barely visible distant stone banks fading to fog. A couple of fallen leaves under the right branch on the water only. Put recognizable high-fidelity leaves and graceful dark branch silhouettes in the rightmost 40% and favor organic asymmetry. On the leftmost 55% low-detail softly illuminated ivory and celadon fog and open water with no obvious ridge, an elegant natural negative space. Edge to edge scenery, contemporary editorial art direction, richer values at the far right from deep pale jade into antique-teal reflections and cinnabar, smooth ambient midtones, as if printed on handmade fiber paper. Colors evoke a Chinese literary journal, restrained and fresh. Quiet, realistic, gently atmospheric, no hard digital texture, no artificial lens flare. Do not show a website, interface, frame, typography, signature, logo, person, furniture, or architecture.
```

### 雨窗茶席

```text
Create one original wide landscape (16:9 or wider) premium fine-art editorial photograph for the dark mode of a Chinese bilingual literature reading website, full-bleed nighttime atmospheric web backdrop. A secluded warm tea desk with a single charcoal celadon teacup on a dark wood ledge beside rain-streaked old wavy-glass window, tactile hand-finished bronze, outside a few copper orange and translucent persimmon maple leaves hang in soft focus from a lateral branch. Natural cinematic side light from a single round amber paper lantern outside the pane, a faint luminous patch and long streaks of raindrops to the right. Expansive charcoal-ink negative space across the left half, fading into sepia and deep tobacco wood with rich but very soft midtones so desktop UI text can occupy the left. Compose the detailed teacup near the lower right and organically silhouetted tiny maple clusters at upper right, both entirely in the rightmost 38 percent of the image. Keep the surrounding lower/right texture fine and understated; nostalgic intimate low light, subdued amber in the glass, umber, black plum wood, deep soot brown with cool charcoal contrast, no purple, no neon, no glossy plastic. Photograph and organic material textures, fine silver-grain tonal finish, side light that softly moves from shadow into atmosphere without blowout. Only the quiet interior moment, no other props, no people, no books, no writing, no words, no illustration of a user interface, no borders, no logos or watermark.
```

## 纯听逐词时间轴

`data/word-timings.json` 记录 270 篇的离线强制对齐结果，包含模型、方法、音频和正文的 SHA-256。每篇的词数组按 `data/timings.json` 的句子顺序排列。构建核对原始音频和正文哈希、词序、时点顺序及句界。词时点分篇打包，并沿用现有的按篇加载。

当前版本在 7,166 句中取得 6,998 句词时点，共 139,398 个词。168 句的词数组为空，播放时按句内字数比例估算。整篇缺少词时点时也采用同样的估算。估算时点只存在于运行时，机器对齐记录的 `humanReviewed` 均为 `false`。

按已知英文字幕，将随包 MP3 解码为 16 kHz 单声道，在原句区间内运行 [Sherpa-ONNX 的 Montreal Forced Aligner 模型](https://github.com/k2-fsa/sherpa-onnx/blob/v2.0.3/scripts/mfa/README.md)。工具会对部分失败句重试并核对结果是否仍在原句范围。模型是 [english-mfa-v2.2.1](https://github.com/k2-fsa/sherpa-onnx/releases/tag/fa-models)，模型说明列出 CC BY 4.0。模型仅用于制作，离线包包含词时点。

复现需要 Python 3.11 或以上、本机 FFmpeg、Node.js 和 `sherpa-onnx==2.0.3`、`numpy`。解包模型后，在项目目录运行：

```sh
python tools/align_word_timings.py --model-dir /path/to/english-mfa-v2.2.1 --workers 4
```
