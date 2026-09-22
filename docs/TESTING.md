# 句间 0.3.2 测试范围

## 环境与证据

2026-09-22，macOS、独立临时 Chrome 无头浏览器、Python Playwright 1.63.0、Node。没有连接个人浏览器资料。浏览器通过 BETWEEN_BROWSER 或自动发现；音频解码用 ffmpeg。

smoke/all_units/quality/audio_loop 用 about:blank 加载完整 HTML，localStorage 替换为 Map。upgrade/curriculum 用真实 file:// 与原生 localStorage，验证同一浏览器上下文的重开、刷新和往返；种子只写入隔离测试档案。两类结果不能混称。

## 自动化验收

| 范围 | 结果与报告 |
|---|---|
| 纯规则 | 39 项，含 196 种推荐组合、多解、首次条件、草稿导入、迁移先修／间隔／未见条件；qa/reports/engine-report.json |
| 内容与音频 | 54 单元、272 步、12 方法、两条各 10 阶段路线、36 短测题；61 音频全部解码，脚本／音频哈希、构建期直接内嵌、边界和先修图检查；qa/reports/content-report.json |
| 全部练习路径 | 54 单元、272 步通过真实 UI 完成并重载，qa/reports/all-units-report.json；不是学习效果证明 |
| 质量回归 | 14 组：5 种宽度、分页、初稿修订、暂停、真实音频、短测条件、导入导出与弹窗；qa/reports/quality-report.json |
| 音频区间 | A/B 真实循环三次停止，不计完整听力，可恢复全文；qa/reports/audio-loop-report.json |
| 原生文件专项 | 8 组：路线保存、五档视口、单步回访、初稿对照、520 条历史分页、真实下载与确认导入、坏档保护、音频证据；qa/reports/upgrade-report.json |
| 课程与恢复 | 6 组：提前接触不变未见、满足间隔才能资格成立、短测草稿重载、音频中断暂停且不自动播、首稿不可覆盖与历史暂停续练、320px／横屏／双倍字号；qa/reports/curriculum-report.json |
| 录音工具 | 非法边界被拒绝，原 MP3 和 manifest 哈希保持不变；tests/tooling/test_audio_tools.py |
| 错误与网络 | 全路径、质量和原生回归没有捕获 pageerror；质量回归没有外部 HTTP 请求 |

迁移测试使用模拟历史时间戳，不代表真实学习者等待了数天。一次练习完成不代表掌握全部内容；output 不机器评分。首次作答与事后帮助分别记录，修订／回访不覆盖初稿或首次记录。

## 视觉与可访问性

Playful Illustration 风格覆盖首页、目录、路线、练习、结果和数据页面。截图包括 routes-desktop/mobile、result-actions-desktop、practice-large-text，以及首页／对话／写作。手机视口与横屏仅证明桌面浏览器的布局。双倍字号测试确认实际 prompt 字体增大约两倍，检查无横向溢出、主要按钮可滚动到达。弹窗背景 inert、Escape 关闭并归还焦点；选择重绘保留焦点，尊重 reduced-motion。

完整 WCAG 审计、读屏和真实软键盘验收没有完成，不能由这些局部检查代替。

## 复现

```bash
npm ci
python3 -m venv .venv
.venv/bin/python -m pip install -r tools/requirements-qa.txt
.venv/bin/python -m playwright install chromium
npm run verify
```

无需测试依赖即可直接打开 index.html。当前运行使用项目 .venv；它不属于产品运行依赖。构建不需要联网。只有重生成 Samantha 音频需要 macOS say；现有资源无需重生成。

修改步骤控制需重新跑 engine 与 all_units。修改样式可补跑 quality/curriculum；修改音频须 decode、真实播放和区间回归。自动化失败时保留实际错误，不把旧报告当新结果。

## 外部待验收

iOS／Android 真机及读屏、文件移动与跨浏览器持久化、真人连续多日使用、教师审校、听审和难度标定。执行单与空白记录见 ACCEPTANCE.md，内容工作表为 qa/review/review-pack.html。没有公网部署、原生封装或平台审核结果。

## 模块迁移验收

本轮将脚本顺序依赖迁移为 ES Modules，统一 npm 开发与构建入口。结构规则检查覆盖 36 个模块、依赖方向、循环引用和旧全局耦合；事件契约覆盖 73 个动作及 120 处静态 UI 绑定。增加迁移前 schema-3 黄金存档夹具，逐字段核对作品、首次条件、卡片、未提交短测和曝光记录。

全套既有检查在新 bundle 重跑。delivery 专项使用未开启测试钩子的正式 index.html，在浏览器离线模式验证设置保存／重开、无业务全局对象、无外部 HTTP 请求；另启动真实本机开发服务器验证 bundle 与导航。证据见 qa/reports/delivery-report.json、architecture-report.json。

新增 GitHub Actions 验收配置，但没有声称远端 CI 已执行。测试仍是桌面 Chrome，不代表手机或人类教学验收。测试工具与 Node 构建依赖不进入产品运行时。
