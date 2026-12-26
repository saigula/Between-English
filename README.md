<div align="center">

# 句间 · Between

**声音标本馆 —— 围绕长音频的离线英语听读应用**

`选一段声音` → `先听` → `读懂` → `再听` → `背诵` → `回到自己的收藏`

[![License: MIT](https://img.shields.io/badge/License-MIT-0f172a?style=flat-square)](LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-%E2%89%A522.12-0d9488?style=flat-square)](package.json)
[![Python](https://img.shields.io/badge/Python-%E2%89%A53.10-4f46e5?style=flat-square)](tools/requirements-qa.txt)
[![Offline First](https://img.shields.io/badge/Offline-First-1d4ed8?style=flat-square)](docs/ARCHITECTURE.md)
[![Capacitor 8](https://img.shields.io/badge/Mobile-Capacitor%208-334155?style=flat-square)](mobile/README.md)

[**在线使用**](https://between.saigula.com/) · [手机怎么用](#手机版下载与使用) · [从零运行](#本地开发与构建) · [离线与部署](#网页版下载与使用) · [界面预览](#界面预览) · [内容授权](#开源协议与内容声明)

</div>

<br />

> **免账号，学习记录只保存在当前设备。**
>
> 在线版从本站按需加载音频、原文和词典。离线包和原生 App 内置全部内容。进度、逐句批注、生词和收藏保存在浏览器或 App 本机。

---

## 手机版下载与使用

### iPhone / iPad 日常使用

1. 用 Safari 打开[句间在线版](https://between.saigula.com/)。
2. 点「共享」→「添加到主屏幕」。若看到「作为网页 App 打开」，将它打开，再点「添加」。
3. 以后从主屏幕的「句间」图标进入，联网即可使用。 [Apple 主屏幕添加说明](https://support.apple.com/zh-cn/guide/iphone/iphea86e5236/27/ios/27)

### iPhone / iPad 离线 App 覆盖更新

离线 App 内置全部 270 篇内容。手机上已有旧版时，先在「关于句间」导出 JSON 备份并保留旧 App。在装有 Xcode 26 或更新版本的 Mac 上，从仓库根目录运行 `git pull --ff-only` 获取新版，再运行下面的一条命令。首次克隆及环境要求见[本地开发与构建](#本地开发与构建)。

```sh
npm run ios
```

命令会安装依赖、构建并同步离线内容，随后打开 Xcode。连接并解锁手机，在 Xcode 选中设备，沿用原来的签名 Team 和应用标识 `com.between.listening.dev`，按 **⌘R** 直接覆盖。 [首次签名设置与终端安装方式](mobile/README.md#ios)

> 在线版和原生 App 各自保存记录。切换时可在「关于句间」导出备份，并在目标端确认替换后导入。

### Android

1. 在手机浏览器打开[句间在线版](https://between.saigula.com/)即可使用。
2. 如需完整离线使用，按[移动端构建说明](mobile/README.md#android)从源码构建 APK。安装新版时保持相同包名和签名，也可用 `adb install -r <apk路径>` 覆盖。

---

## 内容与能力概览

| 270 篇长音频 | 7,166 条句级字幕 | 14,743 词条词典 | 本机学习记录 |
| :--- | :--- | :--- | :--- |
| 九大板块各 30 篇<br/>总时长约 **16.58 小时**<br/>15 种 Google Gemini TTS 音色 | 句级与逐词播放时间轴<br/>逐段中文对照<br/>270 篇研读与背诵材料 | 离线 ECDICT 词库<br/>按首字母分片加载<br/>语境释义匹配具体原文 | `localStorage`<br/>JSON 备份与恢复<br/>坏档与冲突写入保护 |

---

## 核心特性

| 视图 | 路由 | 核心能力 |
| :--- | :--- | :--- |
| **文库** | `#/library` | 九大板块、时长（3 分钟内 / 3–5 分钟 / 5 分钟以上）与难度筛选、中英文检索、断点续听与篇目收藏 |
| **聆听** | `#/listen/:id` | 盲听（按住暂看原文）、英文与中英双语切换，逐词高亮、逐句点播跳转、单句循环、倍速、睡眠定时、回听书签与桌面快捷键（`Space` / `←` `→` / `[` `]` / `R` / `M` / `B`） |
| **研读** | `#/study/:id` | 本篇要点（每条可播原句原音）、英文原文与逐段译文、逐句播放和批注，以及接近全文 70% 的推荐背诵（支持「遮住英文背诵」自测模式） |
| **札记** | `#/notebook` | 按篇目查找批注、手记和生词，复习收藏生词（折叠查看原句语境与原段音频）、连续回听书签队列与背诵片段 |
| **关于句间** | `#/about` | 内容与声源授权说明、JSON 备份导出与校验导入（覆盖前需二次确认） |

---

## 界面预览

<table>
  <tr>
    <td align="center" width="38%">
      <img src="docs/screenshots/library-desktop.png" alt="文库桌面端" />
      <br /><sub><b>文库（桌面端）</b> · 九大板块与筛选</sub>
    </td>
    <td align="center" width="38%">
      <img src="docs/screenshots/study-desktop.png" alt="研读页桌面端" />
      <br /><sub><b>研读（桌面端）</b> · 双语原文、逐句播放与批注</sub>
    </td>
    <td align="center" width="24%">
      <img src="docs/screenshots/learning-first-listen-390.png" alt="聆听页手机端" />
      <br /><sub><b>聆听（手机端）</b> · 竖屏适配</sub>
    </td>
  </tr>
</table>

---

## 网页版下载与使用

**[直接打开句间在线版](https://between.saigula.com/)**，在桌面或手机浏览器体验完整的 270 篇听读内容。

| 方式 | 适用场景 |
| :--- | :--- |
| **在线预览（HTTPS）** | 在桌面或手机浏览器直接开始 |
| **离线包双击打开** | 构建一次，断网后仍可听读 |
| **本机静态服务打开** | 本地使用，支持音频范围读取 |

### 构建离线包后直接打开

按[本地开发与构建](#本地开发与构建)完成克隆和 `npm ci`。在仓库根目录运行 `npm run build`，然后用 Chrome 或 Edge 打开 `dist/index.html`。构建完成后可以断网听读。

> [!IMPORTANT]
> 移动离线包时请复制整个 `dist/` 文件夹，脚本、图标、字体、词典和音频均通过相对路径加载。

### 本机静态服务打开

完成 `npm ci` 后，在仓库根目录执行以下命令。

```sh
npm run build
npm run preview
```

打开终端显示的 `http://127.0.0.1:端口/index.html`。服务支持音频字节范围请求。默认端口为 8000，端口占用时会另选可用端口。按 `Ctrl+C` 可停止。

### 自行部署到静态托管

上传整个 `dist/` 到支持 HTTPS 和 MP3 字节范围请求的静态托管服务。官方在线预览使用 Cloudflare Workers Static Assets，部署配置见 `wrangler.jsonc`。详见[静态发布说明](docs/RELEASE.md#更新官方在线预览)。

> [!TIP]
> 网页版记录跟当前浏览器和页面地址绑定。日常使用时请沿用同一个地址。更换端口或清理站点数据前，可在「关于句间」导出含收藏与学习记录的 JSON 备份。

---

## 本地开发与构建

安装 Git、Node.js 22.12 或以上、Python 3.10 或以上，并确保它们可以在终端运行。macOS 和 Linux 使用 `python3`，Windows PowerShell 使用 `python`。首次克隆和 `npm ci` 需要联网，课程音频约 683 MiB。

从终端执行以下命令，Windows PowerShell 也可使用同一组命令。

```sh
git clone --depth 1 https://github.com/saigula/Between-English.git
cd Between-English
npm ci
npm run dev
```

用浏览器打开终端显示的 `http://127.0.0.1:端口/index.dev.html`。服务优先使用 8000，忙时会另选可用端口。日常使用到这里就可以开始选篇和播放。要生成可独立使用的离线包，在同一仓库根目录运行 `npm run build`。

### 跑完整回归（维护时使用）

完整回归额外使用 Playwright。建议使用与 CI 一致的 Python 3.12，或已安装的兼容版本。以下命令从仓库根目录执行。

macOS / Linux

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r tools/requirements-qa.txt
.venv/bin/python -m playwright install chromium
npm run verify
```

Windows PowerShell

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r tools/requirements-qa.txt
.\.venv\Scripts\python.exe -m playwright install chromium
npm run verify
```

Linux 如果缺少 Chromium 的系统依赖，可在支持的发行版上用 `.venv/bin/python -m playwright install --with-deps chromium` 安装。

### 提交到公开仓前

维护者可在自己的 clone 中启用仓库钩子，并随时手工检查 Git 暂存区。

```sh
git config --local core.hooksPath .githooks
npm run check:public
```

钩子检查提交和推送中的制作资料、签名文件、备份和常见凭证。GitHub Actions 与 Cloudflare 构建也检查公开快照。请将制作原稿、账户令牌、签名密钥和学习备份保存在仓库外或被忽略的本地目录。

<details>
<summary><b>展开查看全部构建/测试命令、目录结构与常见问题（FAQ）</b></summary>

<br />

### 常用工程命令

| 命令 | 说明 |
| :--- | :--- |
| `npm run build` | 校验正文/时间轴/词典/音频哈希，构建 `dist/` 发布包 |
| `npm run check` | 架构分层、界面规范与 Prettier 校验 |
| `npm run check:public` | 检查 Git 暂存区中的私有文件、学习备份与常见凭证 |
| `npm test` | 运行全部单元测试 |
| `npm run test:browser` | 运行 Playwright 浏览器回归（HTTP、`file://`、本机收藏和响应式布局） |
| `npm run verify` | 完整执行构建、静态检查、单元测试与全部浏览器回归，刷新 `qa/reports/` |
| `npm run format` | 使用 Prettier 格式化源码、工具与单元测试 |

### 仓库目录结构

```text
between/
├── src/                    # 前端源码（app → features / infrastructure / domain / shared）
├── data/                   # 正文、段落译文、时间轴、研读成品与离线词典
├── assets/                 # 270 篇 96k 单声道 MP3、字幕、PWA 图标与本地字体
├── mobile/                 # Capacitor 8 Android / iOS 原生工程与后台音频保活配置
├── tools/                  # 打包、静态预览、架构检查与内容校验
├── tests/                  # 单元测试（tests/unit）与 Playwright 回归（tests/browser）
└── docs/                   # 界面维护、测试、发布与内容授权文档
```

### 常见问题（FAQ）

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
| **合成音频** | 由 Google Gemini TTS 在制作阶段合成。逐篇声线、来源与地区再分发提示见 [来源清单](data/sources.json) 和 [内容授权](docs/CONTENT.md)，商业或公开再分发前请按目标地区核实合成语音条款 |

---

## 项目文档

[代码结构](docs/ARCHITECTURE.md) · [界面维护](docs/UI-SYSTEM.md) · [内容来源与授权](docs/CONTENT.md) · [测试证据与限制](docs/TESTING.md) · [发布与离线交付](docs/RELEASE.md) · [移动端工程](mobile/README.md)
