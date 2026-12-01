# 句间 Between · 声音标本馆

围绕长音频的英语听读应用：**选一段声音 → 先听 → 读懂 → 再听 → 背诵录音 → 回到自己的记录**。

当前为 Listening 1.1。应用由五大核心视图构成：**选篇库（`library`）、纯听沉浸（`listen`）、精学拆解（`study`）、笔记本（`notebook`）与关于句间（`about`）**。支持单句循环、睡眠定时、字幕切换、句子结构与连读拆解、金句与迁移造句、本机背诵录音回放，以及原句语境生词本。个人录音只存在本机 IndexedDB，可下载；追加不覆盖首次，历史首次尝试保持原样。当前收录九大板块（C01–C09）各 30 篇，共 **270 篇、约 16.58 小时（994.5 分钟）**，由 15 位 Google Gemini TTS 音色分饰九大板块，附 `stable-ts` 强制对齐的 **7,166 条句级时间轴**、逐段中文对照与 **14,743 词条**离线词典。下架或改版篇目的个人学习记录由本地归档迁移保留。

Web 版提供完整离线听读体验（启用严格离线 CSP），并通过 Capacitor 8 为 Android／iOS App 提供同一套离线正文、配音和字幕。测试工程、安装与构建方法见 [mobile/](mobile/README.md)。2026-10-25 的历史架构评审见 [docs/REVIEW-2026-10-25.md](docs/REVIEW-2026-10-25.md)。

## 使用

使用构建后的完整 **`dist` 发布包**，双击其中的 `index.html` 即可离线运行，也可以将 `dist` 部署到静态站点。必须保留包内目录结构；入口约 1 KB，脚本、样式、插画、原文和词典均为独立资源。启动只读取目录和页面代码，进入听读室才读取该篇原文、时间轴和词典；音频按所选篇目读取。原插画保留，无损 WebP 发布版与原 PNG 像素一致。实际体积见 `qa/reports/build-report.json`。

源码检出后先执行 `npm run build`，根目录 `index.html` 才具有完整配套资源。没有账号、云同步、外部字体、CDN 或第三方 API。浏览器对本地文件存储的策略不同，重要笔记请在「关于句间」导出备份；录音在背诵页单独下载，JSON备份不含录音。录音需支持MediaRecorder的浏览器和麦克风权限；推荐HTTPS或本机地址。发布与缓存规则见 [RELEASE.md](docs/RELEASE.md)。

## 开发

Node ≥22.12，Python ≥3.10。使用现有原生 ES Modules + esbuild，没有新增运行时框架或依赖。

```sh
npm ci
python3 -m venv .venv
.venv/bin/python -m pip install -r tools/requirements-qa.txt
.venv/bin/python -m playwright install chromium
npm run dev
```

开发预览：`http://127.0.0.1:8000/index.dev.html`。`PORT` 可指定端口。源码变更自动构建，刷新查看；本机标准库静态服务支持浏览器所需的单范围音频跳转。Windows 用 `.venv\Scripts\python.exe` 安装 Python 依赖。

| 命令 | 用途 |
| --- | --- |
| npm run build | 校验内容、生成独立资源与完整 dist 发布包，检查体积与资源哈希 |
| npm run check | 模块边界、依赖循环、可达性及格式检查 |
| npm test | 学习状态、首次尝试、迁移、坏档、并发写入、路由规则 |
| npm run test:browser | 对已构建文件运行浏览器回归 |
| npm run verify | 构建、静态检查、单元与浏览器回归、交付哈希 |

- [架构与扩展方式](docs/ARCHITECTURE.md)
- [设计与产品边界](docs/DESIGN.md)
- [UI 候选规范与组件契约](docs/UI-SYSTEM.md)
- [内容来源与商用方案](docs/CONTENT.md)
- [测试证据与限制](docs/TESTING.md)
- [2026-10-03 评估整改清单与人工待验收项](docs/between-review-remediation.md)
- [发布、缓存与离线交付](docs/RELEASE.md)
- [清理记录](docs/CLEANUP.md)
- [2026-10-25 架构与代码评审](docs/REVIEW-2026-10-25.md)
