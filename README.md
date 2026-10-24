# 句间 Between · 声音标本馆

围绕长音频的英语听读应用：**选一段声音 → 先听 → 读懂 → 再听 → 背诵录音 → 回到自己的记录**。

当前为 Listening 1.1。声音馆有五条编辑推荐轮播、九个分类入口、明显的分／秒时长和简单／较难／困难三种素材难度边框。四阶段支持单屏先听总览与可选伴听、未完整播放确认、按未听懂标记查看整段原文/中文释义并回听、同步原文再听与主动取消标记，以及推荐选段的知识点、背诵录音、回放和原音比较。生词保留原句与个人选义，第一阶段无笔记。个人录音只存在本机，可下载；追加不覆盖首次，历史首次文字尝试保持原样。六类学习页面：声音馆、完整目录、篇目详情、听读室、我的学习、使用与素材说明；另有入口和 UI 组件样本。当前收录九大板块（C01–C09）各一篇项目原创稿，共 9 篇、约 55 分钟，配 edge-tts 合成朗读（en-GB Sonia）、句级字幕时间与 156 段项目中文释义；原 17 段 LibriVox 已移出，其记录保留在 `data/archive/` 供迁移。旧个人浏览器数据不删除。

目标平台已改为微信小程序与手机 App，本 Web 版作体验与展示；小程序工程见 [miniprogram/](miniprogram/README.md)，2026-10-25 的架构评审见 [docs/REVIEW-2026-10-25.md](docs/REVIEW-2026-10-25.md)。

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
- [微信小程序骨架](miniprogram/README.md)
