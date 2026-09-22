# 架构与迭代指南

当前采用原生 JavaScript ES Modules + 构建期 esbuild，运行时无第三方框架。它把学习规则、界面功能和浏览器能力分开，同时继续发布可通过 file:// 打开的单文件。构建方式参考 [esbuild 官方 API](https://esbuild.github.io/api/#bundle)。

## 依赖方向

```mermaid
flowchart TD
  Main[main.js] --> App[app 组装与渲染]
  App --> Features[features 页面与工作流]
  App --> Domain[domain 纯业务规则]
  App --> Infra[infrastructure 存储与音频]
  App --> Shared[shared UI]
  App --> Content[data 教材]
  Features -. 注入规则与浏览器能力 .-> Domain
  Features -. 注入界面组件 .-> Shared
```

- domain 只能依赖 domain，不访问 DOM、存储或网络。
- infrastructure 不导入 app/features。播放器通过回调提交播放条件，存储通过注入的 storage 接口读写。
- shared 不依赖功能页面；features 之间不直接导入，由 app 组装所需能力。
- app 是唯一装配位置，控制视图状态与持久化状态的生命周期。功能工厂显式解构所需依赖；不通过 window 查找模块。
- `npm run check` 自动检查边界、循环引用和残留全局模块写法。只有音频适配器可引用构建期 `virtual:audio-catalog`。

## 应用与功能

`src/main.js` 导入样式并启动 `app/bootstrap.js`。bootstrap 创建持久状态 S、临时页面状态 V、存储、播放器和功能模块。`view-state.js` 只负责空页面状态；`renderer.js` 统一处理页面绘制、焦点、帮助条件和音频控件；`shell.js` 负责导航外壳，`dialogs.js` 管跨功能确认弹窗。首次画面在所有依赖装配后渲染。

功能工厂接收 ctx：教材 C、业务规则 E、音频 A、共享组件，以及 state/view、save/navigate/render、播放器等已创建能力。跨功能所需视图辅助函数在启动时按依赖顺序注入；没有运行时自动发现、事件总线或隐藏全局单例。

| 目录 | 负责 |
|---|---|
| features/catalog | 今日、方法、材料、路线目录 |
| features/profile | 设置、自述、推荐采用、个人信息及设置视图 |
| features/practice | 步骤推进、回答、修订、帮助、暂停和恢复 |
| features/assessment | 独立短测状态、条件和报告 |
| features/review | 复习卡、历史、结果与回访 |
| features/audio | 共享播放控件、用户播放操作和播放条件交互 |
| features/data | 导出、校验后导入、重置及反馈记录 |

各功能的 `events.js` 返回 actions/inputs/changes 三类命名处理器。`app/events.js` 只统一委托 DOM 事件、拒绝重复注册、处理焦点和页面生命周期，不再包含全部业务分支。静态 UI 绑定和事件处理器由契约测试核对。异步失败会显示提示并写入 console error，浏览器测试应将其视为失败。

## 业务规则

`domain/index.js` 为公开规则出口；evaluation 核对受限答案，state 创建数据，recommendation 推荐方法，catalog 选材料，curriculum 检查先修／接触／延迟，practice 汇总证据与待练，review 计算复习，assessment 分析短测，validation 校验存档。

这些函数接收明确数据而不访问应用状态单例。时间敏感规则接收 now，测试使用确定时间。修改规则先跑 `npm test`；修改步骤控制还必须运行所有单元路径。

## 内容、音频与构建

教材唯一来源是 data/content.json。音频唯一来源是 assets/audio/*.mp3 与 data/audio-*-manifest.json，不再维护 src/content.js 或两份 Base64 音频脚本。构建期音频插件从 manifest 产生导入，新增音频无需手工修改运行时代码；监听元数据变化后重新打包。

`tools/build.py` 校验内容，调用 `bundle.mjs`。esbuild 按 import 图解析依赖，输出 build/app.js、app.css 和 source map；HTML 外壳来自 app/document.html。发布入口内嵌 JS/CSS/音频；开发入口使用 build 文件。不要把 source map 或开发服务器当作发布运行依赖。

`build/metafile.json` 可查模块贡献；`qa/reports/release-manifest.json` 记录验收后交付、源码与配置的哈希。锁文件固定构建工具版本，用 npm ci 复现。

## 新功能该怎么加

新增材料：编辑教材、音频和元数据，运行内容校验及 build。新增练法：先在 domain 明确评价边界，再在 practice 实现不同工作流，补全路径测试。新增页面：在对应 feature 创建视图／事件，再由 bootstrap 注入并在 renderer 注册；不直接访问别的功能文件。新增存储字段：同步 fresh、validation、导入／恢复测试，保留旧字段与证据语义。新增浏览器能力：放 infrastructure，通过回调接入，不污染纯规则。

## 本次兼容边界

保留 schema 3、存储键、教材与步骤 ID、根目录 index.html 路径、当前风格与交互。没有引入账号或运行时网络，也未把老记录转换为新学习证据。测试辅助全局仅在隔离页面显式设置 `__BETWEEN_TEST__` 时出现；正常打开不暴露业务对象。

测试分 unit/browser/tooling；证据分 reports/screenshots/review，临时导出放 qa/tmp 并忽略提交。新增验收按 TESTING.md 区分模拟存储、原生文件、桌面视口和真实设备。
