# Listening 1.1 架构

此项目是离线优先的原生 Web 应用。2026-10-03 的生产架构改造覆盖源码依赖、内容加载、资源构建、数据保护与独立发布包；沿用原生浏览器能力和现有工具。

## 依赖方向

```text
src/main.js → app/bootstrap + styles
app → features / infrastructure / domain / shared
features → domain / shared
infrastructure → domain / data / assets
shared → shared only
domain → domain only
```

`infrastructure/catalog.js` 还读取构建生成的 `build/content-manifest.json`；这是唯一允许的生成清单依赖。清单只包含目录元数据、段落总数、入口预览摘录及资源地址。架构检查递归检查静态导入、重新导出与动态导入，拒绝表达式导入路径，并验证模块可达、无循环。领域层不访问浏览器、存储或系统时钟；事件时间由应用层明确传入。

- `app/bootstrap.js`：组合数据、路由、播放器与视图，集中处理用户动作。全局点击委托，不在页面重绘时重复注册监听器。
- `app/router.js`：纯 hash 路由解析，支持离线文件、前进后退、合法篇目和段落深链，未知页面有返回入口。
- `app/shell.js`：导航、常驻播放器、备份确认对话框与状态反馈。
- `domain/session.js`：状态结构、边界校验、旧版迁移、摘录和不可覆盖的首次尝试；`domain/learning.js`：时间轴定位、可取消标记与词条键。
- `infrastructure/player.js`：唯一 HTMLAudioElement 实例；跨页保留播放，切篇暂停并保存，错误反馈和定期进度保存；片段播放复用同一音频实例，到范围结尾自动停止。
- `infrastructure/storage.js`：原生 localStorage、写入冲突检测、配额失败处理、导出下载。损坏记录进入只读保护；不会清理浏览器全站数据。
- `infrastructure/catalog.js`：目录、音频、主视觉的唯一接入点；按篇加载原文和时间轴，按需加载词典。请求去重并在成功后复用，失败清除请求缓存，允许重新读取。加载后校验篇目 ID、段落总数、分组覆盖和时间范围以及词典结构；只合并明确的正文、时间轴和编辑字段，不覆盖目录中的资源路径。
- `features/welcome`：独立入口与共享组件样本；进入前不创建学习记录。
- `features/library`：声音馆、专题书架、音频搜索／时长／已开启筛选与篇目详情；`room`：四阶段听读；`notebook`：摘录、手记与首次／当前背诵草稿；`about`：方法、来源和备份。
- `shared/ui.js`：统一转义、时间格式和按钮／链接、SVG 图标、文本框、卡片、弹窗、导航片段。用户文本进入 HTML 必须经过转义。`shared/english.js` 通过注入的离线词条渲染可点击英文词及词下简释，不修改原文或保存草稿。
- `styles/tokens.css`：视觉变量和基础交互；`app.css`：页面布局与响应式规则；`components.css`：共享控件外观，统一加载于页面样式之后。规范见 `docs/UI-SYSTEM.md`。

## 数据合同

`between_listening_v2` 存储 schema 2。每篇独立保存 position、stage、note、passage、drafts、events、marks、companion 和 showTranscript；全局 words 保存生词键，clips 只引用合法篇目与原文段落。旧 v2 缺少新增字段时按默认值读取。`drafts.first` 第一次保存后不再覆盖；后续修改进入 current。events 只记录实际阶段切换、查看原文／伴听／查词／回听、标记／生词增删和保存尝试，不代表能力或学习效果。

首次启动：优先校验 v2；若无 v2 才尝试迁移有效的 `between_listening_v1`。原 key 和更早的多方法数据不修改。输入文件限 5 MB，先解析并验证，再明确确认替换；失败不写入。另一标签页修改同一记录时，当前页停止自动写入，提示先导出再刷新。文件存储跨设备不保证，用户应导出 JSON 备份。

## 增加内容

向 `data/collections.json` 注册专题、作者和来源，向 `data/chapters.json` 添加合法 ID、专题引用、序号、中英文标题、介绍、原文段落、本地音频路径、准确时长和已核实朗读者；在 `assets/audio/listening` 放已获准音频，在 `data/sources.json` 记录出处与文件哈希。更新验证后再发布。不得让 API 候选未经审核直接进入学习端。

## 构建与上限

沿用 esbuild、Acorn、Prettier；复用已有 imageio-ffmpeg 工具生成无损 WebP。原 PNG 不修改；构建实际解码两种图片，核对 RGBA 哈希完全一致。生产脚本和样式压缩后外置，每篇正文与时间轴生成一个独立经典脚本，词典单独生成一个经典脚本。HTML、主脚本不再内嵌整库正文、词典和插画。图片、脚本、样式及内容块文件名使用实际文件字节的 SHA256 前 16 位。

经典内容脚本通过短暂的 `globalThis.__betweenContent` 注册已审核数据，加载器读出并删除对应注册项；这个对象不承载路由、用户状态或功能模块。采用经典脚本是为了让同一份发布包支持 HTTP 与直接 `file://`，避免本地 JSON fetch 或文件环境的 ES Module 加载限制。没有运行时 AI、ASR 或第三方 API。

应用先用目录元数据校验和恢复记录，不需要启动时加载所有原文。进入听读室加载目标篇目及词典；摘录、背诵历史只加载当前分类引用的篇目，手记无需原文；有已收录生词的英文界面加载词典以显示简释。加载期间不创建新篇目记录，失败显示重试；导航序号阻止过期请求改变当前页面、活动篇目或存储。唯一播放器独立于内容加载和页面渲染，切路由保持播放，同篇音频出错后重新进入可真正重载。保存失败保留本页内容、显示保护提示，成功文案以实际写入结果为准。

`tools/build.py` 先校验原文、分组、时间轴、词典覆盖、出处与音频哈希，再生成清单和资源，最后在临时目录组装发布包并验证后替换 `dist`。发布名单 `build/release-files.json` 排除源码、测试数据与过期构建文件。`tools/check-build.mjs` 验证全部 17 篇及词典与源数据一致、所有文件哈希、发布复制一致和体积预算：HTML ≤4 KiB、启动 JS ≤100 KiB、CSS ≤100 KiB。预算同时限制实际启动代码，不能只缩小 HTML。

完整交付为 `dist` 目录，含入口、独立资源、17 段录音以及来源与许可证。根目录入口仅供已构建的源码工作区使用。实际体积由 `qa/reports/build-report.json` 记录，发布说明见 `docs/RELEASE.md`。

GitHub Actions 执行 `npm run verify`，成功后上传完整静态发布包，另上传验证证据。测试涵盖全部篇目和阶段、原生持久化与导入保护，以及 HTTP 和搬移后的离线包。构建产物不导入任何旧课程／测评模块。
