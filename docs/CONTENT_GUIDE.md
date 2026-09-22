# 内容维护与扩展

以 `data/content.json` 为主文件，运行 `npm run build`。构建会检查引用、答案索引、先修图、路线顺序、音频文本哈希、音频资产哈希与片段边界。不要直接编辑构建产物。

## 方法、课程与材料

`methods` 定义适用条件、技能和流程边界；`units.steps` 定义真实任务。新方法必须改变任务工作流。单元保持稳定 `id`，修改教材时递增 `contentRevision`；明确 `objective/prerequisites`。

支持 listen、analysis、choice、dialogue、evidence、passage、recall、shadow、order、output、brief。选择与证据题 `answers` 为全部有效选项；对话每项反馈与后续语境一致。recall 的 `targets` 和复习卡 `targets` 收录合理目标形式，仍不是开放语义评分。output 永不自动评分。

写作首稿标记 `draft:true`，修订标记 `revision:true`。首份提交保存在 firstText，编辑历史在 textHistory；参考例句不替代学习者作品。

路线含 units、stages、entryRequirements、outcomes。stage 的 requires 只能指向之前的材料；transfer 材料定义 requires 和 delayDays。完整完成才累计路线，单步 revisited 不累计。间隔从最近先修完成／接触时间计算；提前接触目标材料后永久按已见处理。本机时钟和 JSON 可修改，不能用于考试取证。

## 预制音频

当前 61 条为 macOS Samantha 构建期合成音，统一响度，运行时只播放 MP3。新材料文本在 `data/audio-texts.json`；旧精听从 analysis segments 取文，短测从 listening stimulus 取文。生成需 macOS say 和 ffmpeg（或 imageio-ffmpeg）：

```bash
python3 tools/build_audio.py --only travel-listen-2
python3 tools/build.py
python3 tools/check_content.py --decode
```

不需要重新生成音频即可打开已交付页面。`make_audio.py` 是同一生成器的兼容入口，避免两套流水线覆盖。

替换录音：`python3 tools/replace_audio.py ID recording.wav bounds.json`。bounds 为按原脚本顺序排列的 start/end 秒数数组，段数须一致，不得重叠或越界。脚本先在临时目录转码验证再修改资源；后续合成会保留 supplied-recording。替换不自动代表人类听审通过，修改文本后须同步重录。元数据保存脚本哈希、音频哈希和审校状态。

## 本轮审校与后续签核

`qa/reports/editorial-review.json` 记录全部 54 单元和 36 短测题的 AI 编辑审阅。修正 reading-1 结果证据错位、scan-2 预约解释、unless 过度概括，补充对话／复现多解、开放任务参考和具体依据。结构检查并不等于语言质量证明；人类教师未签核。

外部验收用 `docs/ACCEPTANCE.md` 与 `qa/review/review-pack.html`。重点核对自然度、译文、答案完整性、干扰项、语用、难度和音频时间点。L0–L3 仅为内部复杂度标签，未经标定不能宣传成 CEFR 或考试等级。

模块迁移后不再维护 src/audio-*.js；构建插件直接从 manifest 和 MP3 生成内嵌目录。新增音频只更新资产和元数据，不需编辑 JavaScript 导入清单。工具路径与流程保持兼容。
