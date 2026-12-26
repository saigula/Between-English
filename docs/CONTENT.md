# 内容来源与授权

## 课程与音频

句间收录九个板块共 270 篇双语听读。正文和译文署名为句间 Between English。逐篇出处、声线、署名、许可提示及音频 SHA-256 见 [来源清单](../data/sources.json)。清单中的 `source` 指向公开的正文目录，以每条记录的 `id` 对应篇目。

当前音频为 Google Gemini TTS 合成语音，应用直接播放随包提供的 MP3 和 SRT。公开或商业再分发前，按使用的服务条款和目标地区核实权利。历史版本使用过 Microsoft Edge 合成朗读，其再分发条款须独立核实。应用源码依 [MIT 许可](../LICENSE) 发布。正文、译文、音频与图标按各自的权利说明使用。

## 构建读取的数据

- [篇目目录](../data/chapters.json)与 [中文对照](../data/meanings/)保存逐篇正文和译文。构建核对原文哈希、段落对应和非空译文。
- [教学标注](../data/learning-editorial.json)保存与原文绑定的语境词、段落范围和引用。 [精学成品](../data/study-guides.json)提供界面使用的要点、适用例句和推荐背诵。每篇精学成品附正文与音频哈希，构建校验引文及背诵范围。
- [句级时间轴](../data/timings.json)保存段落、分组、句级播放范围和复核状态。 [逐词时间轴](../data/word-timings.json)保存机器对齐结果，缺少可用词时点时按句内字符数估算。机器对齐记录的 `humanReviewed` 为 `false`。
- 离线词典使用 ECDICT，随包提供 [MIT 许可与署名](licenses/ECDICT.txt)。应用图标（`apple-touch-icon.png` / `icon-512.png`）由项目本地字体渲染生成，不加载额外装饰底图。两套本地字体来自 [Noto Serif CJK SC 2.003](https://github.com/notofonts/noto-cjk/tree/Serif2.003/Serif)，随包附 [SIL Open Font License 1.1](licenses/Noto-Serif-CJK.txt)。

## 逐词对齐

当前记录中，7,166 句有 6,998 句取得词时点，共 139,398 个词。其余 168 句保留句级时点。构建核对已记录词的顺序、句界以及音频和正文的 SHA-256。

离线对齐工具使用 [Sherpa-ONNX 的 Montreal Forced Aligner](https://github.com/k2-fsa/sherpa-onnx/blob/v2.0.3/scripts/mfa/README.md)和 [english-mfa-v2.2.1 模型](https://github.com/k2-fsa/sherpa-onnx/releases/tag/fa-models)，模型说明列出 CC BY 4.0。发布包只包含词时点。重新对齐需要 Python 3.11 或以上、FFmpeg、`sherpa-onnx==2.0.3`、`numpy` 和解包后的模型。

```sh
python tools/align_word_timings.py --model-dir /path/to/english-mfa-v2.2.1 --workers 4
```
