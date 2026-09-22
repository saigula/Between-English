# 句间 Between

多方法英语学习平台，当前内容版本 0.3.2。12 种方法、54 个单元、272 个步骤，两条各 10 阶段课程，61 条预制合成音频、36 道可选短测。Playful Illustration 风格，保留一次一步的安静练习界面。

直接用浏览器打开根目录 **index.html** 即可离线使用。程序、教材和音频均在文件内，不使用 CDN、运行时 AI、语音合成、录音或上传接口。

## 开发入口

需要 Node ≥22.12、Python ≥3.10；运行交付文件无需安装这些工具。

```bash
npm ci
python3 -m venv .venv
.venv/bin/python -m pip install -r tools/requirements-qa.txt
.venv/bin/python -m playwright install chromium
npm run dev
```

Windows 使用 `.venv\Scripts\python.exe` 安装 Python 依赖。npm 命令会自动选择项目 .venv，也可用 PYTHON 指定解释器。

打开终端显示的本机地址 `/index.dev.html`。开发服务器监听源码并重建，编辑后刷新页面；开发源映射定位到实际模块。默认仅监听 127.0.0.1:8000，可用 PORT 指定端口。

| 命令 | 用途 |
|---|---|
| `npm run dev` | 构建、监听、本机预览 |
| `npm run build` | 校验内容并生成根目录离线 index.html |
| `npm run check` | 依赖边界、循环引用与格式检查 |
| `npm test` | 纯规则和 UI 事件契约测试 |
| `npm run test:browser` | 对现有构建运行浏览器回归 |
| `npm run verify` | 构建、静态检查、规则、音频和全部浏览器路径 |
| `npm run format` | 统一源码和 Node 工具格式 |

## 目录职责

```text
src/
  main.js              唯一应用入口
  app/                 组装、渲染、导航、页面状态和 HTML 外壳
  domain/              无 DOM 的学习规则、推荐、课程、复习与存档校验
  features/            catalog / profile / practice / assessment / review / audio / data
  infrastructure/      浏览器存储、预制音频目录与播放器
  shared/              共享界面组件
  styles/              基础布局与 Playful 主题
data/                  教材与音频元数据，日常内容编辑的源文件
assets/audio/          原始预制 MP3，构建时内嵌
tools/                 构建、开发服务器、内容／音频维护和验收工具
tests/                 unit / browser / tooling
qa/                    reports / screenshots / review；tmp 为忽略的临时数据
docs/                  架构、产品、内容维护、验收说明
build/                 自动生成的开发 bundle、CSS 和 source map，不提交
index.html             保留路径的单文件离线交付
index.dev.html         开发 bundle 入口，须先构建或运行 dev
```

先读 [架构与迭代指南](docs/ARCHITECTURE.md)，内容维护读 [CONTENT_GUIDE](docs/CONTENT_GUIDE.md)，验证边界读 [TESTING](docs/TESTING.md)。不要编辑 build 或交付 HTML 来修改功能。

## 功能与证据

基础／用途选择、主辅方法推荐、方法与材料筛选、课程先修和延迟新情境、逐步练习、区间音频、初稿修订、目标表达复习、可选短测、本地恢复与导入导出。

标准题按预设答案核对；自由写作、复述、跟读保留作品和自查，不生成机器能力分数。首次尝试、帮助、跳过与接触历史独立保留。完成材料不等于能力认证，L0–L3 不是标定后的考试等级。

存档继续使用 `between_multipath_v03`，本次结构迁移不改 schema、教材 ID 或文件入口。导入校验后仍需确认替换；损坏记录被保护。备份见「我的」。没有云同步，文件位置或浏览器改变可能影响本地记录。

教师审校、真人听审、多日学习效果与手机硬件验收仍待外部完成，见 [ACCEPTANCE](docs/ACCEPTANCE.md)。GitHub Actions 已配置，是否远端实际运行以 CI 记录为准；本次不声称发布或真机验收。
