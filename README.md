<div align="center">

# 句间 · Between

**声音标本馆 —— 围绕长音频的离线英语听读应用**

`选一段声音` → `先听` → `读懂` → `再听` → `背诵录音` → `回到自己的记录`

[![License: MIT](https://img.shields.io/badge/License-MIT-8b5a2b?style=flat-square)](LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-%E2%89%A522.12-4a7c59?style=flat-square)](package.json)
[![Python](https://img.shields.io/badge/Python-%E2%89%A53.10-4b6b8a?style=flat-square)](tools/requirements-qa.txt)
[![Offline First](https://img.shields.io/badge/Network-0%20Runtime%20Requests-b84a39?style=flat-square)](docs/ARCHITECTURE.md)
[![Capacitor 8](https://img.shields.io/badge/Mobile-Capacitor%208-2f3e46?style=flat-square)](mobile/README.md)

[核心特性](#核心特性) · [界面预览](#界面预览) · [网页版使用](#网页版下载与使用) · [手机版使用](#手机版下载与使用) · [本地开发](#本地开发与构建) · [协议声明](#开源协议与内容声明)

</div>

<br />

> **零账号、零云端、零追踪、零运行时网络请求。**  
> 没有外部字体、CDN 或第三方 API，没有 AI 评分与打卡焦虑。全部音频、原文、词典与你的学习记录、生词本、背诵录音都只留在你自己的设备上。

---

## 内容与能力概览

| 270 篇长音频 | 7,166 条句级字幕 | 14,743 词条词典 | 100% 本机主权 |
| :--- | :--- | :--- | :--- |
| `C01`–`C09` 九大板块各 30 篇<br/>总时长约 **16.58 小时**（994.5 分钟）<br/>15 位 Google Gemini TTS 音色 | `stable-ts` 强制对齐时间轴<br/>逐段中文对照<br/>**270 篇**语境词义 + 情景对话 | 离线 ECDICT 词库<br/>按 26 个首字母分片按需加载<br/>原句语境选义互不串义 | `localStorage` + `IndexedDB`<br/>首次尝试不可覆盖<br/>坏档/冲突自动只读保护 |

---

## 核心特性

| 视图 | 路由 | 核心能力 |
| :--- | :--- | :--- |
| **选篇库** | `#/library` | 九大板块导航、时长/难度/体裁筛选、中英文检索、断点续听 |
| **纯听沉浸** | `#/listen/:id` | 盲听 / 英文 / 中英双语切换、句级高亮跟随、单句循环、倍速、睡眠定时、随时标疑 |
| **精学拆解** | `#/study/:id` | 文章要点、句法与连读拆解、句式迁移、4 轮情景对话、造句、遮罩背诵与本机录音 |
| **笔记本** | `#/notebook` | 标疑难句连播磨耳电台、语境生词本、摘录与造句、手记与历史首次尝试归档 |
| **关于句间** | `#/about` | 内容与声源授权说明、JSON 备份导出与校验导入（覆盖前需二次确认） |

---

## 界面预览

<table>
  <tr>
    <td align="center" width="38%">
      <img src="docs/screenshots/library-desktop.png" alt="选篇库桌面端" />
      <br /><sub><b>选篇库（Desktop）</b> · 九大板块与筛选</sub>
    </td>
    <td align="center" width="38%">
      <img src="docs/screenshots/study-desktop.png" alt="精学页桌面端" />
      <br /><sub><b>精学拆解（Desktop）</b> · 五标签页精读</sub>
    </td>
    <td align="center" width="24%">
      <img src="docs/screenshots/learning-first-listen-390.png" alt="纯听页手机端" />
      <br /><sub><b>纯听沉浸（Mobile）</b> · 竖屏适配</sub>
    </td>
  </tr>
</table>

---

## 网页版下载与使用

构建产物 `dist/` 是一个**完全自包含的静态发布包**，可根据使用场景任选以下三种方式：

| 方式 | 适用场景 | 听读 / 精学 / 备份 | 麦克风背诵录音 |
| :--- | :--- | :---: | :---: |
| **1. 下载离线包双击打开** | 随时随地纯离线使用，无需任何环境 | ✅ | ⚠️ 受部分浏览器 `file://` 策略限制 |
| **2. 本机静态服务打开** | 推荐本地完整体验（含音频 Range 拖动） | ✅ | ✅ |
| **3. 静态托管（HTTPS）** | 个人专属在线站点，桌面/手机通用 | ✅ | ✅ |

### 1. 下载离线包直接打开（最简单）

1. 前往仓库的 **Releases** 页面下载离线发布包（如 `between-dist.zip`）并**完整解压**。
2. 直接双击文件夹中的 `index.html`，即可在任意现代浏览器离线使用。

> [!IMPORTANT]
> 请保持解压后的目录结构完整，切勿单独移动 `index.html`（脚本、样式、插画、分片词典与音频按相对路径按需加载）。

### 2. 本机静态服务打开（推荐，支持录音）

```sh
# 若从源码构建，先生成 dist/（已下载离线包可跳过此步）
npm run build

# 启动自带的轻量静态服务（原生支持音频 Range 跳转与 127.0.0.1 安全上下文）
python3 tools/serve.py dist --port 8000
```

浏览器访问 `http://127.0.0.1:8000/index.html` 即可正常授权麦克风进行背诵录音。

### 3. 部署到静态托管

将 `dist/` 内的全部文件部署至 **GitHub Pages**、**Cloudflare Pages** 或 **Netlify** 等任意静态托管服务，零后端依赖，通过 `https://` 访问即可在桌面与手机浏览器使用全部功能。

> [!TIP]
> **数据备份建议**：网页版进度与笔记存在浏览器本机，清理浏览器缓存会丢失数据。请在「**关于句间**」定期导出 JSON 备份；个人背诵录音不含在 JSON 内，请在「**精学 → 背诵 → 我的录音**」单独下载保存。

---

## 手机版下载与使用

手机端基于 **Capacitor 8** 打包同一套离线资源（270 篇音频、原文、字幕与词典全部内置），**安装后可完全断网使用**。

### Android

1. 前往 **Releases** 页面下载 `.apk` 安装包（或按 [mobile/README.md](mobile/README.md) 从源码构建）。
2. 在手机文件管理器中点击安装包并允许安装未知来源应用，或通过 `adb install -r <apk路径>` 安装。
3. **后台保活**：已接入 `MediaPlaybackService` 前台媒体播放服务（`FOREGROUND_SERVICE_MEDIA_PLAYBACK` + `WAKE_LOCK`），支持锁屏与切后台持续播放。

> [!NOTE]
> App 与手机浏览器数据各自独立存储，不自动同步；可通过「关于句间」导出/导入 JSON 备份迁移。覆盖升级新版 APK 需保持相同包名与签名。

### iOS（iPhone / iPad）

由于苹果签名分发限制，开源仓库默认不提供通用 `.ipa`，推荐以下两种方式：

- **方式 A · 免编译（推荐日常使用）**：用 iPhone Safari 打开已部署的 `https://` 网页版 → 点击底部「**分享**」→「**添加到主屏幕**」。
- **方式 B · Xcode 真机编译（完整原生离线包）**：使用 macOS + Xcode 登录个人 Apple ID Team 签名真机运行（已配置 `UIBackgroundModes: audio` 与 `AVAudioSession` 播放类别）：

```sh
npm run build
cd mobile
npm ci
npm run sync
npx cap open ios
```

详细构建环境变量（Java 21 / Android SDK / 调试签名）请查阅 [mobile/README.md](mobile/README.md)。

---

## 本地开发与构建

> [!NOTE]
> 本仓库内置 270 篇逐篇存放的 96 kbps 单声道 MP3（约 683 MiB）。浅克隆可以节省下载历史版本所需的时间和空间。
> ```sh
> git clone --depth 1 https://github.com/saigula/Between-English.git
> ```

**前置环境**：`Node.js ≥ 22.12` · `Python ≥ 3.10`

```sh
npm ci
python3 -m venv .venv
.venv/bin/python -m pip install -r tools/requirements-qa.txt
.venv/bin/python -m playwright install chromium
npm run dev
```

启动后访问 `http://127.0.0.1:8000/index.dev.html`（可通过 `PORT=9000 npm run dev` 修改端口；Windows 请使用 `.venv\Scripts\python.exe`）。

<details>
<summary><b>展开查看全部构建/测试命令、目录结构与常见问题（FAQ）</b></summary>

<br />

### 常用工程命令

| 命令 | 说明 |
| :--- | :--- |
| `npm run build` | 校验正文/时间轴/词典/音频哈希，构建 `dist/` 发布包 |
| `npm run check` | AST 架构分层检查（无循环依赖、38+ `data-action` 覆盖）与 Prettier 校验 |
| `npm test` | 运行全部 51 项单元测试 |
| `npm run test:browser` | 运行全部 8 套 Playwright 浏览器回归（HTTP / `file://` / 录音 / 响应式） |
| `npm run verify` | 完整执行构建、静态检查、单元测试与全部浏览器回归，刷新 `qa/reports/` |
| `npm run format` | 使用 Prettier 格式化源码、工具与单元测试 |

### 仓库目录结构

```text
between/
├── src/                    # 前端源码（app → features / infrastructure / domain / shared）
├── data/                   # 篇目元数据、段落译文、句级时间轴、精修内容、离线词典
├── assets/                 # 270 篇 96k 单声道 MP3、字幕与无损 WebP 插画
├── mobile/                 # Capacitor 8 Android / iOS 原生工程与后台音频保活配置
├── tools/                  # esbuild 打包、架构检查、音频/时间轴校验与内容合并脚本
├── tests/                  # 单元测试（tests/unit）与 Playwright 回归（tests/browser）
└── docs/                   # 架构、设计、UI 规范、内容规范、测试与发布文档
```

### 常见问题（FAQ）

- **为什么双击 `dist/index.html` 可以听和学，但点录音会失败？**  
  现代浏览器在 `file://` 协议下通常会限制麦克风权限。使用 `python3 tools/serve.py dist --port 8000` 在 `http://127.0.0.1` 打开，或部署到 `https://` 站点即可正常录音。
- **网页版与手机 App 数据互通吗？**  
  不自动互通（零云端设计）。可在「关于句间」导出 JSON 备份文件并在另一端导入恢复。

</details>

---

## 开源协议与内容声明

| 组成部分 | 授权与说明 |
| :--- | :--- |
| **应用源码** | 基于 [MIT License](LICENSE) 开源 |
| **离线词典** | 采用开源词库 [ECDICT](https://github.com/skywind3000/ECDICT)（MIT License） |
| **正文与译文** | 由句间 Between English 编写 |
| **合成音频** | 由 Google Gemini TTS 在制作时离线合成；逐篇声线、来源与地区再分发提示见 `data/sources.json` 与 [CONTENT.md](docs/CONTENT.md)，商业或公开再分发前请按目标地区核实合成语音条款 |

---

## 进阶文档

[架构与模块边界](docs/ARCHITECTURE.md) · [设计与产品边界](docs/DESIGN.md) · [UI 规范与传统色](docs/UI-SYSTEM.md) · [内容精修手册](docs/CONTENT-ENRICHMENT-GUIDE.md) · [内容来源与授权](docs/CONTENT.md) · [测试证据与限制](docs/TESTING.md) · [发布与离线交付](docs/RELEASE.md) · [移动端工程](mobile/README.md)
