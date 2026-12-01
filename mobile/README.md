# 句间 Android 与 iOS 工程

手机端由 Capacitor 8 封装，以同一份 `dist/` 打包 270 篇音频、正文、字幕、词典与插画。运行时可离线使用。应用标识 `com.between.listening.dev` 用于本地测试。

## 准备离线包

安装依赖后，从仓库根目录开始执行以下命令。 [依赖安装](../README.md#本地开发与构建)

```sh
npm run verify
cd mobile
npm ci
npm run sync
```

`npm run sync` 从已验证的 Web 发布包生成 `www/` 并同步到原生工程。音频清单和逐篇哈希写入 `artifacts/bundled-content.json`。

## Android

需要 Java 21 和与项目配置匹配的 Android SDK。在 `mobile/` 内运行构建命令。 [Gradle 配置](android/variables.gradle)

```sh
JAVA_HOME=/你的/Java21 ANDROID_HOME=/你的/AndroidSDK npm run build:android
```

调试 APK 输出在 `android/app/build/outputs/apk/debug/app-debug.apk`。将 APK 复制到手机打开，或使用 `adb install -r` 覆盖安装。覆盖安装需要相同应用标识和签名。使用仓库内本机工具链的构建由 `.cache/mobile-toolchain/debug.keystore` 提供调试签名，请妥善保存该密钥。

## iOS

完成 Xcode 首次启动和 SDK 授权，在 Xcode 的 Accounts 登录 Apple ID。同步内容后，在 `mobile/` 内运行 `npm run open:ios`。在 App target 的 Signing & Capabilities 选择开发 Team，连接并信任 iPhone，按系统要求开启开发者模式后构建运行。首次解析原生依赖时需要网络。

## 本机数据与验收

学习记录在当前 App 或浏览器本机保存。迁移或卸载前，分别导出听读 JSON 和背诵录音。录音在用户主动点击后申请麦克风权限，保存后可从录音列表下载。

Android 已配置前台媒体服务，iOS 已配置后台音频权限与播放会话。覆盖安装、离线播放、锁屏和后台、实际麦克风、系统分享与存储恢复需在手机上验证。发布时核对原生包的权限、签名及包内音频哈希。 [测试说明](../docs/TESTING.md)
