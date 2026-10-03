# 句间 Between · 声音标本馆

围绕长音频的英语听读应用：**选一段声音 → 先听 → 读懂 → 再听 → 背下来 → 留下摘录**。

当前为 Listening 1.1。四阶段支持故事简介、可选伴听提示、未听懂标记、分段回听、可关闭的原文定位、推荐背诵段落音频与离线生词释义。新增简洁入口页，点击进入后打开学习主页；另有 UI 组件样本。六类学习页面：声音馆、可筛选音频库、篇目详情、听读室、个人摘录、使用与素材说明。收录《爱丽丝梦游仙境》全 12 章与王尔德《快乐王子及其他故事》全 5 篇，共 17 段，约 4 小时 41 分钟；均配完整原文。上一版多方法课程、测评、推荐和合成音频已从当前工程删除；旧个人浏览器数据不删除。

## 使用

使用构建后的完整 **`dist` 发布包**，双击其中的 `index.html` 即可离线运行，也可以将 `dist` 部署到静态站点。必须保留包内目录结构；入口约 1 KB，脚本、样式、插画、原文和词典均为独立资源。启动只读取目录和页面代码，进入听读室才读取该篇原文、时间轴和词典；音频按所选篇目读取。原插画保留，无损 WebP 发布版与原 PNG 像素一致。实际体积见 `qa/reports/build-report.json`。

源码检出后先执行 `npm run build`，根目录 `index.html` 才具有完整配套资源。没有账号、云同步、外部字体、CDN 或第三方 API。浏览器对本地文件存储的策略不同，重要笔记请在「关于句间」导出备份。发布与缓存规则见 [RELEASE.md](docs/RELEASE.md)。

## 开发

Node ≥22.12，Python ≥3.10。使用现有原生 ES Modules + esbuild，没有新增运行时框架或依赖。

```sh
npm ci
python3 -m venv .venv
.venv/bin/python -m pip install -r tools/requirements-qa.txt
.venv/bin/python -m playwright install chromium
npm run dev
```

开发预览：`http://127.0.0.1:8000/index.dev.html`。`PORT` 可指定端口。源码变更自动构建，刷新查看。Windows 用 `.venv\Scripts\python.exe` 安装 Python 依赖。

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
- [发布、缓存与离线交付](docs/RELEASE.md)
- [清理记录](docs/CLEANUP.md)
