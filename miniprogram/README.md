# 句间 · 微信小程序骨架

这是句间面向微信小程序的工程目录。Web 版（仓库根目录）今后只作体验与展示，正式载体是小程序与手机 App。

## 目录

```text
miniprogram/
├── app.js / app.json / app.wxss   全局：唯一的记录 store 与唯一的音频实例，四个 tab（书斋/行舟/万卷/札记）
├── project.config.json            开发者工具工程配置（touristappid，换成自己的 AppID）
├── config.js                      AUDIO_BASE：音频 CDN 前缀
├── pages/
│   ├── library/   书斋：三乘三「九门书橱」，接着上次听
│   ├── commute/   行舟：九块渡口牌、单渡口江面、竹签问渡
│   ├── catalog/   万卷：按九门与时长筛选（同一个 filterChapters）
│   ├── notebook/  札记：生词、未听懂标记、摘录数
│   └── room/      听读室：先听/读懂/再听/背诵；?mode=ride 为行舟的歌词式播放页
├── utils/         store（wx 存储，key 与 Web 版相同）、audio（InnerAudioContext）、format
├── domain/        ← 生成：与 src/domain 逐字相同的纯逻辑（状态校验、标记、筛选、分页）
└── data/          ← 生成：catalog.js、content/<篇>.js、content/index.js、audio-manifest.json
```

`domain/` 与 `data/` 由 `npm run export:miniprogram`（`tools/export-miniprogram.mjs`）生成，不要手改。改了 `data/*.json` 或 `src/domain/*.js` 后重新导出；`npm test` 里的 `miniprogram.test.mjs` 会在两边不一致时失败。

## 用微信开发者工具打开

1. 安装[微信开发者工具](https://developers.weixin.qq.com/miniprogram/dev/devtools/download.html)（稳定版即可）。
2. 「导入项目」→ 目录选本文件夹 `miniprogram/`；AppID 可先用测试号，正式发布前换成自己的，并同步改 `project.config.json` 的 `appid`。
3. 「详情 → 本地设置」保持「将 JS 编译成 ES5」与「增强编译」开启：页面与 `domain/` 使用 ES Module、可选链与 `||=`，依赖增强编译转译。如果某个基础库版本报语法错误，先在这里确认，再考虑把导出脚本改为输出 CommonJS。
4. 编译后即可在模拟器里浏览四个板块与听读室。没有配置音频时，听读室顶部会提示。

## 音频必须走 CDN

小程序**主包上限 2 MB**（分包合计 20 MB），九篇录音约 20 MB，今后按 240 篇规划会到数百 MB，不能放进包里：

1. 按 `data/audio-manifest.json` 把 `assets/audio/listening/` 下的 MP3（与 SRT）上传到对象存储 / CDN，可用清单里的 `sha256` 校验。
2. 在小程序后台「开发管理 → 开发设置 → 服务器域名」按微信当前文档为 CDN 域名配置合法域名（通常为 `downloadFile`），并启用 HTTPS；上线前在真机上确认能播放。
3. 在 `config.js` 填 `AUDIO_BASE`（以 `/` 结尾）。
4. 后台播放已在 `app.json` 声明 `requiredBackgroundModes: ["audio"]`；若要锁屏控制与系统播放卡片，把 `utils/audio.js` 换成 `wx.getBackgroundAudioManager()`（需要标题与封面）。

正文、时间轴与中文释义约 0.3 MB，随包发布。离线词典（约 1.7 MB）**没有**放进主包：要在小程序里查词，请把词典拆成按首字母的分包或放到 CDN 按需下载。

## 与 Web 版的约定

- 记录使用同一个 key `between_listening_v2` 与同一套校验（`domain/session.js` 的 `validateState`）。读到损坏记录时 store 进入只读，不覆盖。
- 只记录实际操作（阶段切换、标记增删）；不计分、不推断能力、不做推荐。
- 整篇循环默认开启（在 `onEnded` 里从头播放）。
- 尚未实现：查词与生词收录、背诵录音（需 `wx.getRecorderManager` 与本机文件存储）、备份导入导出、完整播放证据（listenRanges）。这些在 Web 版已有，移植时沿用同一数据结构。

## 合规提醒

录音由 edge-tts 合成，`audio-manifest.json` 带有各篇的许可说明与地区提醒；上架前须确认合成语音服务条款允许分发与商用，并完成小程序类目与内容审核。
