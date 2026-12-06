# 句间 Android 与 iOS 工程

手机端由 Capacitor 8 封装，以同一份 `dist/` 打包 270 篇音频、正文、字幕、词典与插画。运行时可离线使用。应用标识 `com.between.listening.dev` 用于本地测试。

## 准备离线包

从仓库根目录开始，先安装 JavaScript 依赖并生成 Web 离线包。 [克隆及依赖安装](../README.md#本地开发与构建)

```sh
npm ci
npm run build
cd mobile
npm ci
```

下方命令从 `mobile/` 执行。`prepare:web` 将 Web 包复制到 `www/`，并写入音频清单。每次重新构建 Web 包后，还需要同步目标平台。

## Android

安装 Java 21 和 Android SDK Platform 36，并确认命令中的路径指向本机安装位置。可用 Android Studio 的 SDK Manager 安装 SDK。 [Gradle 配置](android/variables.gradle)

```sh
npm run prepare:web
npm exec -- cap sync android
JAVA_HOME=/你的/Java21 ANDROID_HOME=/你的/AndroidSDK npm run build:android
```

Windows PowerShell 中用 `$env:JAVA_HOME` 和 `$env:ANDROID_HOME` 设置路径，再运行 `npm run build:android`。

调试 APK 输出在 `android/app/build/outputs/apk/debug/app-debug.apk`。将 APK 复制到手机打开，或使用 `adb install -r` 覆盖安装。覆盖安装需要相同应用标识和签名。使用仓库内本机工具链的构建由 `.cache/mobile-toolchain/debug.keystore` 提供调试签名，请妥善保存该密钥。

## iOS

在 macOS 上完成 Xcode 首次启动和 SDK 授权，然后执行以下命令。

```sh
npm run prepare:web
npm exec -- cap sync ios
npm run open:ios
```

在 Xcode 的 Accounts 登录 Apple ID，在 App target 的 Signing & Capabilities 选择自己的开发 Team。连接并信任 iPhone，按系统要求开启开发者模式，在 Xcode 里选中设备并运行。首次解析原生依赖需要网络。

## 本机数据与验收

学习记录、篇目收藏与背诵收藏在当前 App 或浏览器保存。迁移或卸载前，可从「关于句间」导出 JSON 备份。

Android 已配置前台媒体服务，iOS 已配置后台音频权限与播放会话。覆盖安装、离线播放、锁屏和后台、实际麦克风、系统分享与存储恢复需在手机上验证。发布时核对原生包的权限、签名及包内音频哈希。 [测试说明](../docs/TESTING.md)
