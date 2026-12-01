# 句间 Between · 声音标本馆

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-%E2%89%A522.12-339933.svg)](package.json)
[![Offline First](https://img.shields.io/badge/Offline-100%25%20Local-8b5a2b.svg)](docs/ARCHITECTURE.md)
[![Capacitor](https://img.shields.io/badge/Mobile-Capacitor%208-119eff.svg)](mobile/README.md)

一款**完全离线、零运行时网络请求**的长音频英语听读应用：**选一段声音 → 先听 → 读懂 → 再听 → 背诵录音 → 回到自己的记录**。

> 没有账号体系、没有云端追踪、没有 AI 评分或打卡分数，也没有外部字体与 CDN 依赖。你的学习记录、生词本与背诵录音全部留在自己的设备上。

---

## 核心特性与内容规模

- **五大核心视图**：
  - **选篇库（`library`）**：九大板块导航、时长/难度/体裁筛选、关键词检索、断点续听入口。
  - **纯听沉浸（`listen`）**：盲听 / 英文 / 中英双语三模式切换、句级高亮跟随、单句循环、倍速播放、睡眠定时与随时标疑。
  - **精学拆解（`study`）**：文章要点、重点句结构与连读拆解、句式迁移与 4 轮情景对话、自定义造句、遮罩背诵与本机背诵录音、原句语境查词。
  - **笔记本（`notebook`）**：标疑难句连播磨耳电台、语境生词本、摘录与造句、手记与不可覆盖的首次记录归档。
  - **关于句间（`about`）**：内容与声源授权说明、JSON 备份导出/导入（含校验与确认保护）。
- **内置全量离线内容（Listening 1.1）**：
  - **270 篇**双语长音频（`C01`–`C09` 九大板块各 30 篇，总时长约 **16.58 小时 / 994.5 分钟**），由 15 位 Google Gemini TTS 音色分饰。
  - **7,166 条** `stable-ts` 强制对齐句级时间轴与逐段中文对照。
  - **14,743 词条**离线 ECDICT 词典（按 26 个首字母分片按需加载），并包含 **270 篇**句内语境词义与 **270 篇**情景对话（261 篇精修对话 + 9 篇旗舰对话）。
- **数据主权与隐私**：
  - 仅在点击「开始录音」后申请麦克风权限；背诵录音存于本机 `IndexedDB`（`between_recitations_v1`），追加录音不覆盖首次记录，支持单独下载。
  - 学习进度与笔记存于本机 `localStorage`（`between_listening_v2`），损坏/配额不足/多标签页冲突时自动进入只读保护，绝不静默覆盖原有记录。

---

## 界面预览

| 桌面端选篇库 | 桌面端精学拆解 | 手机端纯听沉浸 |
| :---: | :---: | :---: |
| ![选篇库桌面端](qa/screenshots/library-desktop.png) | ![精学页桌面端](qa/screenshots/study-desktop.png) | ![纯听页手机端](qa/screenshots/learning-first-listen-390.png) |

---

## 网页版下载与使用

网页版构建产物是一个**自包含的静态发布包（`dist/`）**，支持以下三种使用方式：

### 方式一：下载发布包直接离线打开（最简单）

1. 前往本仓库的 **Releases** 页面下载最新的离线发布压缩包（如 `between-dist.zip`），**完整解压**到本地文件夹（**务必保留内部所有子目录与文件结构，不要单独移动 `index.html`**）。
2. 双击文件夹中的 `index.html`，即可在 Chrome / Edge / Safari / Firefox 中直接离线使用（`file://` 协议）。

> **提示**：部分浏览器在 `file://` 本地文件协议下会限制麦克风权限（导致无法录制背诵音频），但纯听、精读、查词、笔记和 JSON 备份均可正常使用。如需使用麦克风录音，请使用下方的「方式二」或「方式三」。

### 方式二：通过本机静态服务打开（推荐，支持全部功能含录音）

如果你已克隆源码并构建，或想在本地完整体验麦克风录音与音频拖拽（HTTP Range）：

```sh
# 1. 在仓库根目录构建发布包（若已下载解压 dist，可跳过此步）
npm run build

# 2. 使用仓库自带的静态服务（原生支持音频 Range 拖动）
python3 tools/serve.py dist --port 8000
```

随后在浏览器访问 `http://127.0.0.1:8000/index.html` 即可（`127.0.0.1` 在现代浏览器中被视为安全上下文，可正常授权麦克风录音）。

### 方式三：部署到静态托管（GitHub Pages / Cloudflare Pages / Netlify）

构建出的 `dist/` 目录为纯静态资源，零后端依赖：
- 将 `dist/` 内的全部文件上传至任意静态托管平台，或配置 CI 自动部署 `dist/`。
- 通过 `https://` 访问时，桌面端与手机端浏览器均可正常使用离线播放与麦克风背诵录音功能。

> **数据备份提醒**：网页版数据保存在当前浏览器的本地存储中。清理浏览器缓存或更换浏览器前，请在「**关于句间**」页面点击「**导出记录备份**」保存 JSON；背诵录音不包含在 JSON 备份中，需在「**精学 → 背诵 → 我的录音**」逐条点击「**下载**」。

---

## 手机版下载与使用（Android / iOS）

手机端基于 **Capacitor 8** 封装同一套离线 Web 包，所有 270 篇音频、原文与词典均打入安装包内，**安装后无需联网即可使用**。

### Android 手机

1. **下载安装包**：前往 **Releases** 页面下载 `.apk` 安装包（或在本地按下方步骤自行构建 `app-debug.apk`）。
2. **安装与首次验证**：
   - 在手机文件管理器中点击 APK，按系统提示允许“安装来自此来源的应用”；或使用电脑 `adb install -r <apk路径>` 安装。
   - 安装后可开启**飞行模式**验证离线目录浏览与音频播放。
3. **后台播放与权限说明**：
   - 已配置前台媒体播放服务（`MediaPlaybackService`、`FOREGROUND_SERVICE_MEDIA_PLAYBACK`、`WAKE_LOCK`）与系统媒体控制联动，支持锁屏与切后台继续听读。
   - 麦克风权限仅在你主动点击「开始录音」时请求。
4. **升级与备份**：
   - App 与手机浏览器数据互相独立，不会自动同步；可通过「关于句间」导出 JSON 备份迁移。
   - 覆盖安装新版 APK 时需保持包名与签名一致，否则请先导出备份与录音后再卸载重装。

### iOS（iPhone / iPad）

由于苹果生态限制，开源仓库通常不直接提供可任意安装的通用 `.ipa` 安装包，你可以通过以下两种方式使用：

1. **方式 A：Safari 添加到主屏幕（免编译、零门槛）**
   - 用 iPhone Safari 打开你部署好的 `https://` 网页版地址，点击底部「**分享**」按钮 → 选择「**添加到主屏幕**」，即可获得接近原生 App 的全屏体验。
2. **方式 B：使用 Xcode 真机编译安装（完整原生离线包）**
   - 需要一台 macOS 电脑与 Xcode（登录你的 Apple ID 免费个人开发者账号即可真机调试安装）：
   ```sh
   # 先在仓库根目录完成构建与测试，再进入 mobile 目录同步并打开 Xcode
   npm run build
   cd mobile
   npm ci
   npm run sync
   npx cap open ios
   ```
   - 在 Xcode 中选择 `App` target → **Signing & Capabilities**，选择你的个人 `Team` 签名，USB 连接 iPhone 并开启开发者模式即可运行安装。
   - iOS 工程已配置 `UIBackgroundModes: audio` 与 `AVAudioSession` 播放类别（`.playback` / `.spokenAudio`），支持息屏/后台持续播放与锁屏控制。

更多移动端构建环境变量（Java 21、Android SDK、签名密钥路径等）见 [mobile/README.md](mobile/README.md)。

---

## 本地开发与构建验证

> **克隆提示**：由于仓库内置 270 篇离线 MP3 音频（约 683 MB），首次 `git clone` 体积较大；如果仅浏览最新源码与内容，建议使用浅克隆：`git clone --depth 1 <你的仓库地址>`。

### 环境要求

- **Node.js** `>= 22.12`
- **Python** `>= 3.10`（构建发布包、音频校验与 Playwright 浏览器测试）

### 初始化与开发预览

```sh
npm ci
python3 -m venv .venv
.venv/bin/python -m pip install -r tools/requirements-qa.txt
.venv/bin/python -m playwright install chromium
npm run dev
```

开发预览地址：`http://127.0.0.1:8000/index.dev.html`（可通过 `PORT=9000 npm run dev` 指定端口）。修改 `src/` 会自动触发增量构建，本机静态服务支持音频 `Range` 跳转。Windows 请使用 `.venv\Scripts\python.exe` 安装依赖。

### 常用命令

| 命令 | 用途 |
| --- | --- |
| `npm run build` | 校验正文/时间轴/词典/音频哈希，生成独立资源与完整 `dist/` 发布包 |
| `npm run check` | AST 架构边界检查（禁止循环依赖与越层导入）、`data-action` 覆盖及 Prettier 检查 |
| `npm test` | 运行全部 51 项单元测试（路由、存储保护、迁移、播放采样、学习拆解等） |
| `npm run test:browser` | 运行全部 8 套 Playwright 浏览器回归测试（HTTP / `file://` / 录音 / 响应式） |
| `npm run verify` | 依次执行构建、静态检查、单元测试与全部浏览器回归，并刷新 `qa/reports/` |
| `npm run format` | 使用 Prettier 格式化源码、工具脚本与单测 |

---

## 项目结构速览

```text
between/
├── src/                    # 前端源码（严格单向依赖分层）
│   ├── app/                # 应用入口、路由、壳层、查词与备份控制器
│   ├── domain/             # 纯领域逻辑（会话状态、学习拆解、目录筛选、对话）
│   ├── features/           # 五大独立视图（library / listen / study / notebook / about）
│   ├── infrastructure/     # 播放器、录音器、localStorage/IndexedDB、内容加载器
│   ├── shared/             # 纯展示辅助（转义、时间格式化、主题、SVG 图标）
│   └── styles/             # 5 个样式文件（tokens / layout / views / desktop / phone）
├── data/                   # 篇目元数据、段落译文、句级时间轴、精修编辑内容、离线词典
├── assets/                 # 270 篇 96k 单声道 MP3 音频、字幕与无损 WebP 插画
├── mobile/                 # Capacitor 8 Android / iOS 原生封装工程与后台音频配置
├── tools/                  # 构建打包、架构检查、音频/时间轴校验与内容合并工具
├── tests/                  # 单元测试（tests/unit）与 8 套 Playwright 浏览器回归（tests/browser）
└── docs/                   # 架构、内容规范、UI 规范、测试与发布文档
```

---

## 常见问题（FAQ）

- **Q：为什么直接双击 `dist/index.html` 可以听和学，但点录音会失败？**
  A：现代浏览器出于安全策略，通常禁止在 `file://` 协议下调用麦克风。请使用 `python3 tools/serve.py dist --port 8000` 在 `http://127.0.0.1` 打开，或部署到 `https://` 静态站点。
- **Q：网页版和手机 App 的学习记录会同步吗？**
  A：不会。应用坚持零云端、零账号原则，网页版和手机 App 各自保存在本机。你可以通过「关于句间」导出 JSON 备份文件，在另一端导入恢复（导入前会自动校验并弹出确认）。
- **Q：仓库为什么这么大？**
  A：所有 270 篇音频（约 16.58 小时）均已转码为轻量 96k 单声道 MP3 并随仓库离线分发，无需运行时联网拉取任何资源。

---

## 开源协议与内容声明

- **应用代码**：基于 [MIT License](LICENSE) 开源。
- **离线词典**：使用开源词库 [ECDICT](https://github.com/skywind3000/ECDICT)（MIT License）。
- **正文、译文与合成音频**：英文正文与中文对照由句间 Between English 编写；当前配音由 Google Gemini TTS 在制作时离线合成，逐篇声线、来源、署名与地区再分发提示见 `data/sources.json` 与 [内容来源说明](docs/CONTENT.md)。如需将音频用于商业或公开再分发，请预先按目标地区核实合成语音的相关条款。

---

## 进阶文档

- [架构与模块边界](docs/ARCHITECTURE.md)
- [设计与产品边界](docs/DESIGN.md)
- [UI 规范与传统色系统](docs/UI-SYSTEM.md)
- [内容深度精修执行手册](docs/CONTENT-ENRICHMENT-GUIDE.md)
- [内容来源与授权说明](docs/CONTENT.md)
- [测试证据与验收边界](docs/TESTING.md)
- [发布、缓存与离线交付](docs/RELEASE.md)
- [移动端打包与真机测试](mobile/README.md)
