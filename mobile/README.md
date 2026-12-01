# 句间 · Android 与 iOS 离线测试工程

Web 应用通过 Capacitor 8 封装。当前 Web 包内置 270 篇的正文、音频与字幕，以及离线词典和插画。从当前源码构建手机应用时使用同一份内容。运行时不需要服务器、CDN、账号或网络 API。应用标识暂用 `com.between.listening.dev`，用于本地测试。正式发行前再确定归属与签名。

2026-11-23 的 iPhone 测试包包含 126 篇。当前所列 Android APK 仍为九篇的历史构建。

## Android 手机安装

将 `artifacts/Between-Android-1.1.0-test.apk` 复制到 Android 手机，在文件管理器打开，按系统提示允许该文件来源安装应用。也可以开启开发者选项和 USB 调试，再执行 `adb install -r 文件路径`。这是调试签名的 APK；未连接手机时，构建和签名核验不代表真机已通过。

安装后先开启飞行模式，再按该安装包的篇目核对目录和播放。录音只在主动点击录音后请求麦克风权限，存于应用本机存储。备份和录音导出会打开系统分享/保存面板，需本人选择保存位置；JSON 听读备份不含录音。App 与浏览器各自保存数据，不会自动同步。卸载前分别导出备份与录音；保留相同包名和签名覆盖更新才能保留原有应用数据。

锁屏播放、来电/耳机切换、系统后台回收、真实麦克风和存储持久性需要在手机上验收。iOS 端已配置 `UIBackgroundModes: audio` 与 `AVAudioSession`（`.playback` / `.spokenAudio`），Android 端已接入 `MediaPlaybackService` 前台媒体播放服务与通知栏控制，但各机型系统省电策略下的长时间后台行为仍需真机验收。

## 从本仓库重建

先使用根目录 README 指定的 Node/Python 环境与 QA 依赖。

```sh
# 仓库根目录
npm run verify
cd mobile
npm ci
npm run sync
JAVA_HOME=/你的/Java21 ANDROID_HOME=/你的/AndroidSDK npm run build:android
```

需要 Java 21、Android SDK platform 36、Android Build Tools 35.0.0（AGP 8.13 默认版本），以及 Gradle 首次构建所需的网络。当前机器的构建工具仅放在仓库 `.cache/mobile-toolchain/`，没有安装 Android Studio，没有更改系统 Java 或全局 Xcode 设置。脚本可自动识别此缓存；换机器时用上面的环境变量指定工具路径。

APK 原始输出：`android/app/build/outputs/apk/debug/app-debug.apk`。本机调试密钥在 `.cache/mobile-toolchain/debug.keystore`，不得提交或发给他人；重装构建环境前需妥善保留，否则新签名无法直接覆盖已安装版本。

## iOS 真机安装与签名

2026-11-23：已在 iPhone 15 上覆盖安装并启动包含 126 篇的版本。覆盖前后 WebKit 本机数据中的 9 个文件逐字节一致。开发签名包位于 `artifacts/ios-2026-11-23/Between-iOS-1.1.0-iphone-2026-11-23.ipa`，供已登记设备使用，描述文件有效至北京时间 2026-11-30 00:20。离线听读、录音和分享操作留待真机验收。

2026-10-27：已使用本机现有的 Apple 开发签名，在 USB 连接的 iPhone 15（iOS 18.5）安装并启动。首屏已截图核对；完整音频、真实录音、文件导出、重启后的记录与后台播放仍需手机验收。证据见 `artifacts/ios-device-report.json`，构建日志为 `artifacts/ios-device-build.log`。

`artifacts/Between-iOS-1.1.0-iphone-test.ipa` 是 2026-10-27 的历史测试包，其描述文件已到期。`artifacts/Between-iOS-1.1.0-project.zip` 保留为当时的源码工程快照。

完成 Xcode 首次启动与 Apple SDK 授权，在 Xcode Settings → Accounts 登录 Apple ID，然后：

```sh
# mobile 目录，先完成上方 Web 验证和 npm ci
npm run sync
npx cap open ios
```

选择 `App` target → Signing & Capabilities，设置你的 Team。USB 连接并信任 iPhone，按系统要求开启开发者模式，选择该设备运行。SPM 会解析原生依赖，需要联网。可分发 IPA 另需对应的分发签名和设备/分发配置；工程压缩包不等于 IPA。

## 核验范围

`npm run verify` 覆盖 Web 的全目录 × 四阶段、录音、迁移、首次尝试、导入保护、故障反馈与响应式路由。`tests/unit/files.test.mjs` 额外核验本机文件导出时原始字节、取消结果和失败反馈。

Android 另需核验编译、APK 签名、manifest 权限、包内 MP3 与来源文件 SHA-256 相同、包内不含测试学习数据。真实手机、系统分享面板和系统后台行为独立记录，不能由桌面浏览器或 APK 静态检查代替。
