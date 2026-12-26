# 代码结构

## 应用

[入口](../src/main.js)加载样式、初始化应用并在 HTTPS 环境下注册离线 Service Worker。[应用层](../src/app/)拆分为启动编排、路由、动作分发、播放控制、快捷键、查词与备份控制器，[功能模块](../src/features/)渲染选篇、聆听、研读、札记和关于页面。[领域层](../src/domain/)负责数据校验和状态规则，[基础设施层](../src/infrastructure/)负责浏览器音频、资源加载和本机存储。[共用层](../src/shared/)提供展示组件及格式化函数。

播放器独立于路由。学习记录存于当前设备的 `between_listening_v2`（原生端额外镜像至 `Directory.Data`），可迁移通过校验的 v1 数据；字幕模式、倍速、循环和双语偏好保存在 `between_practice_v1`。备份导入必须确认覆盖；配额、损坏或并发写入冲突时保护原记录。

## 内容与构建

[构建脚本](../tools/build.py)读取 [已发布课程数据](../data/)和音频文件。精学和背诵读取预先生成的成品。构建检查篇目覆盖、文件哈希和引用范围，并把正文、译文、时间轴、精学和词典分块，供应用按需加载，同时剥离界面未使用的历史编排字段以精简运行时体积。[内容与授权](CONTENT.md)

构建使用 esbuild 生成脚本和样式，按文件内容哈希命名资源，并生成 PWA `manifest.webmanifest`、HTTPS 离线 `sw.js`、PNG 主屏图标和 Cloudflare `_headers` 缓存配置。发布清单由构建生成，`dist/` 是完整静态发布包，可通过 HTTP 或 `file://` 使用。需要部署配置时见 [发布说明](RELEASE.md)，需要同步 Android 或 iOS 时见 [手机工程](../mobile/README.md)。

`npm run check` 检查源码分层、格式和界面约束，`npm run verify` 另执行构建、单元测试和浏览器回归。[验证说明](TESTING.md)
