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

`infrastructure/catalog.js` 还读取构建生成的 `build/content-manifest.json`（打包时由 `tools/bundle.mjs` 紧凑编码以控制首屏体积）；这是唯一允许的生成清单依赖。清单只包含目录元数据、段落总数、入口预览摘录及资源地址。架构检查（`tools/check-architecture.mjs`）递归检查静态导入、重新导出与动态导入，拒绝表达式导入路径，验证模块可达、无循环，并静态校验所有视图 `data-action` 均有对应处理器。入口 HTML（`src/app/document.html`）配置了严格的离线 Content-Security-Policy（CSP）。领域层不访问浏览器、存储或系统时钟；事件时间由应用层明确传入。

- `app/bootstrap.js`：组合数据、路由、播放器、录音器与五大视图，全局事件委托并协调迷你播放器与睡眠定时。
- `app/word-controller.js` / `app/backup-controller.js`：分别负责查词弹窗/语境生词切换，以及 JSON 备份导入导出与覆盖确认。
- `app/router.js`：纯 hash 路由解析，支持离线文件、前进后退、`library / listen / study / notebook / about` 主路由及历史路由兼容映射。
- `app/shell.js`：顶部/底部导航、常驻迷你播放器、存储保护提示条、查词与备份确认对话框。
- `domain/session.js`：状态结构、边界校验、旧版迁移、改版归档、摘录和不可覆盖的首次尝试；`domain/learning.js`：时间轴定位、可取消标记、词条键与个人语境生词增删；`domain/library.js`：目录筛选与实际继续记录；`domain/study.js`：纯句子结构拆解、连读标注、金句筛选、可迁移句型与情景对话生成。
- `infrastructure/player.js`：唯一 `HTMLAudioElement` 实例；跨页保留播放，切篇暂停并保存，MediaSession 联动、片段循环与真实连续播放区间采样。
- `infrastructure/storage.js` / `infrastructure/practice-store.js`：原生 `localStorage`、写入冲突检测、配额失败与坏档只读保护、造句与睡眠定时偏好持久化。
- `infrastructure/recorder.js` / `infrastructure/files.js`：原生 `MediaRecorder` + IndexedDB 本机背诵录音与离线文件导出。
- `infrastructure/catalog.js`：目录、音频、主视觉的唯一接入点；按篇加载原文、时间轴、编辑语境注释与中文释义，按需加载离线词典，加载时严格校验 SHA-256 与结构边界。
- `features/`：五大独立视图模块——`library`（选篇与筛选）、`listen`（纯听沉浸与逐句字幕流）、`study`（精读/拆解/造句/对话/背诵五标签页）、`notebook`（标记/生词/摘录/造句/手记汇总）、`about`（使用说明与备份入口）。功能模块不互相导入，由 `app` 组合。
- `shared/ui.js` / `shared/english.js` / `shared/theme.js`：统一转义、时间格式、SVG 图标与通用控件、英文词 span 渲染及亮暗主题切换。
- `styles/`：精简为 5 个样式文件——`tokens.css`（传统色与主题变量）、`layout.css`（基础与框架布局）、`views.css`（各功能视图样式）、`desktop.css`（桌面端适配）、`phone.css`（手机竖屏适配）。规范见 `docs/UI-SYSTEM.md`。

## 数据合同

`between_listening_v2` 继续使用 schema 2，不改历史 key。每篇独立保存 position、stage、note、passage、drafts、events、marks、companion 和 showTranscript；clips 只引用合法篇目与段落。旧 v2 缺少新增字段时兼容读取。`drafts.first` 第一次保存后不再覆盖，后续修改只进入 current；自主复习也沿用这个合同。

旧全局 words 保留历史生词键，不补造来源或义项。可选 wordContexts 保存 chapter、paragraph、sourceQuote、word、meaning、partOfSpeech、senseId、addedAt，以及可选 sourceSentence、offset；新记录用原段字符位置区分同句同词，旧无位置记录保持可读。来源篇目／段落／词／引句／可用时的位置组成独立记录键，同词不同来源互不覆盖。来源、选义和时间字段经过边界校验；正文可用时还检查引句确实属于原段。词典、编辑注释、个人选义分别保存在内容层和用户状态中，不互相改写。

可选 reviewPrompts 控制首页提示，未设置时允许展示实际保存来源的最多三段去重记录；关闭不删除用户记录。events 只记录实际阶段切换、查看原文／伴听／查词／答案依据／回听、标记／生词增删、保存尝试、主动复习和跳过输出，不代表能力或学习效果。没有计分、到期预测、发音识别或运行时学习推荐。

首次启动：优先校验 v2；若无 v2 才尝试迁移有效的 `between_listening_v1`。原 key 和更早的多方法数据不修改。输入文件限 5 MB，先解析并验证，再明确确认替换；失败不写入。另一标签页修改同一记录时，当前页停止自动写入，提示先导出再刷新。文件存储跨设备不保证，用户应导出 JSON 备份。

## 增加内容

向 `data/collections.json` 注册专题、作者和来源，向 `data/chapters.json` 添加合法 ID、专题引用、序号、中英文标题、介绍、原文段落、本地音频路径、准确时长和已核实朗读者；在 `assets/audio/listening` 放已获准音频，在 `data/sources.json` 记录出处与文件哈希。编辑内容位于 `data/learning-editorial.json`：语境注释绑定真实引句，教学片段有目标、选择理由、词组、结构、听音提示、理解问题／答案依据和一种输出任务；不再用前几个满足字数的段落冒充编辑推荐。时间轴和逐范围复核记录在 `data/timings.json`，详细内容合同见 `docs/CONTENT.md`。更新验证后再发布，不让未审核 API 候选进入学习端。

## 构建与上限

沿用 esbuild、Acorn、Prettier；复用已有 imageio-ffmpeg 工具生成无损 WebP。源 PNG 不修改，发布包保留同尺寸、RGBA 像素一致的完整 WebP；另生成 480／800／1200 宽度的响应式派生图，分别与源图的 Lanczos 缩放 RGBA 校验，不能把缩放图说成与原尺寸像素完全相同。入口、发现与作品封面通过 srcset／sizes 使用派生图，清单 art 保存 src、srcset、width 和 height。生产脚本和样式压缩后外置，每篇正文／时间轴／编辑内容生成一个独立经典脚本，词典单独生成一个经典脚本。HTML、主脚本不内嵌整库正文、词典或插画。图片、脚本、样式及内容块文件名使用实际文件字节的 SHA256 前 16 位。

经典内容脚本通过短暂的 `globalThis.__betweenContent` 注册已审核数据，加载器读出并删除对应注册项；这个对象不承载路由、用户状态或功能模块。采用经典脚本是为了让同一份发布包支持 HTTP 与直接 `file://`，避免本地 JSON fetch 或文件环境的 ES Module 加载限制。没有运行时 AI、ASR 或第三方 API。

应用先用目录元数据校验和恢复记录，不需要启动时加载所有原文。进入听读室加载目标篇目及词典；摘录、尝试历史只加载当前分类引用的篇目，手记无需原文。语境生词携带自己的来源文本，回听时加载来源篇目；需要查阅完整词典的界面按需加载词典，不用历史词键生成默认词下简释。加载期间不创建新篇目记录，失败显示重试；导航序号阻止过期请求改变当前页面、活动篇目或存储。唯一播放器独立于内容加载和页面渲染，切路由保持播放，同篇音频出错后重新进入可真正重载。保存失败保留本页内容、显示保护提示，成功文案以实际写入结果为准。

听读室使用正文工作区的单一主要滚动，按 visualViewport 可用高度布局；笔记与完整工具折叠。播放高亮持续更新，但手动滚动会暂停跟随；恢复按钮只调整正文 scrollTop，不调用整页自动定位或抢焦点。查词面板为正文的非模态原生 dialog，完整词典二级展开，开启／关闭与系统返回协调并返回词或合适控件。默认文本可选择，不添加每词 Tab 停靠点；显式选词模式才启用单一入口和方向键导航。这些机制仍需与人工真机／读屏结果分别理解。

`tools/build.py` 先校验原文、分组、时间轴、词典覆盖、出处与音频哈希，再生成清单和资源，最后在临时目录组装发布包并验证后替换 `dist`。发布名单 `build/release-files.json` 排除源码、测试数据与过期构建文件。`tools/check-build.mjs` 核对篇目与词典的内容哈希、发布复制结果和启动体积。HTML 限 4 KiB，应用逻辑 JS 限 160 KiB，CSS 限 140 KiB。126 篇的目录索引计入首屏总量，完整 HTML、JS 和 CSS 合计限 400 KiB。正文、译文、字幕时间轴、词典和音频按需读取。

完整交付为 `dist` 目录，含入口、独立资源、全部录音以及来源与许可证。根目录入口仅供已构建的源码工作区使用。实际体积由 `qa/reports/build-report.json` 记录，发布说明见 `docs/RELEASE.md`。

GitHub Actions 执行 `npm run verify`，成功后上传完整静态发布包，另上传验证证据。测试涵盖全部篇目和阶段、原生持久化与导入保护，以及 HTTP 和搬移后的离线包。构建产物不导入任何旧课程／测评模块。


## 2026-10-04 听读与本机录音

`session.listenRanges` 是可选 v2 字段，保存原生播放器实际连续播放区间。领域层仅做有限值/边界校验、排序与 union；seek、历史 position、跳到 ended 均不能产生完整播放证据。进入原文的共用阶段入口负责未完整播放确认。内部 gap 不被抹平；首尾仅容许 0.25 秒采样误差。

`infrastructure/recorder.js` 使用浏览器 MediaRecorder 与 IndexedDB。只在用户点录音后请求麦克风，停止、离开或进入后台释放 tracks；授权迟到不能在已离开的页面启动录制。每次录音以 add 保存到独立的 `between_recitations_v1/takes`，附篇目/段落/原音与文本哈希；首次标记在同一个原生事务中决定，追加不会覆盖首次。quota/损坏/不可用保留旧库，新录音只暂存在内存并可下载；卸载前使用浏览器原生未保存提醒。JSON 听读备份不包含录音 Blob，录音须另行下载。没有云存储、ASR 或发音分。

启动脚本的预算随用户指定的完整录音与学习流程调整为 128 KiB（此前100 KiB），2026-10-16 又随用户要求新增的「途中」板块与色谱页调整为 144 KiB；2026-10-17 用户要求书斋、行舟、万卷、札记四个板块各有独立的古风视觉与动效，样式表预算由 100 KiB 调整为 120 KiB；实际大小仍在构建报告核验，不将正文、释义、词典或声音打进启动脚本。每篇中文释义随原章按需读取，源文本哈希变更会使构建和读取失败；不会拿简介补位成完整释义。

2026-10-25：用户要求手机竖屏单独排版（听读室、书橱、九渡、行舟播放页、页脚），启动脚本预算 144→160 KiB、样式表 120→140 KiB。竖屏规则集中在 `mobile.css`，不改桌面样式；行舟播放页的原地更新移到 `features/commute/views.js` 的 `updateCommutePlayback`，与听读室的 `updateRoomPlayback` 同一模式。整篇循环默认开启，由 `player.js` 在 `ended` 后从头播放而不是用原生 `audio.loop`，以免丢掉结尾的连续播放采样。
