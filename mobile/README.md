# 句间 Between Android 与 iOS 工程

手机端由 Capacitor 8 封装，以同一份 `dist/` 打包 270 篇音频、正文、字幕、词典、图标与字体。运行时可离线使用。应用标识 `com.between.listening.dev` 用于本地测试。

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

在 Mac 安装 Xcode 26 或以上版本并完成首次启动。若 iPhone 上已有句间，先在旧版的「关于句间」导出 JSON 备份，存到「文件」。保留旧 App，使用原来的开发 Team 和 Bundle Identifier `com.between.listening.dev` 直接覆盖安装。 [Capacitor 环境要求](https://capacitorjs.com/docs/v8/getting-started/environment-setup#ios-requirements)

在 Mac 的仓库根目录运行 `npm run ios` 可完成构建、资源同步和打开 Xcode，再按下方的覆盖安装步骤操作。 [首页手机版说明](../README.md#手机版下载与使用)

### 更新并同步离线资源

已克隆仓库的用户，从仓库的 `main` 分支运行 `git pull --ff-only` 获取新版。然后按上面的「准备离线包」在根目录构建最新 `dist/`，进入 `mobile/` 安装依赖。在 `mobile/` 运行以下命令。

```sh
npm run prepare:web && npm exec -- cap sync ios
```

### 用 Xcode 覆盖安装

在 `mobile/` 打开 iOS 工程。

```sh
npm run open:ios
```

1. 连接并解锁 iPhone，信任这台 Mac。按系统提示开启「设置 → 隐私与安全性 → 开发者模式」。 [Apple 开发者模式说明](https://developer.apple.com/documentation/xcode/enabling-developer-mode-on-a-device)
2. 在 Xcode 登录原来用于签名的 Apple 账号。在 App target 的 **Signing & Capabilities** 启用 **Automatically manage signing**，选中和旧版相同的 **Team**，核对 Bundle Identifier 为 `com.between.listening.dev`。
3. 在工具栏选中 **App** scheme 和这台 iPhone，按 **⌘R**。安装后打开「札记」核对原有生词、收藏和批注，再试播一篇。 [Apple 真机运行说明](https://developer.apple.com/documentation/xcode/running-your-app-on-simulated-or-physical-devices)

### 用终端覆盖安装

完成资源同步和上述签名配置后，也可在 `mobile/` 直接构建并安装。用 `xcrun xctrace list devices` 查看真机 UDID，将它填入 `BETWEEN_IPHONE_UDID`。如 Xcode 安装在其他位置，使用对应的 Developer 目录。

```sh
export DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer
xcrun devicectl list devices
xcrun xctrace list devices

BETWEEN_IPHONE_UDID='填入 iPhone 的实际 UDID'
BETWEEN_IOS_BUILD='artifacts/ios-device'

xcodebuild -project ios/App/App.xcodeproj -scheme App \
  -configuration Debug -destination "platform=iOS,id=$BETWEEN_IPHONE_UDID" \
  -derivedDataPath "$BETWEEN_IOS_BUILD" -allowProvisioningUpdates build && \
xcrun devicectl device install app --device "$BETWEEN_IPHONE_UDID" \
  "$BETWEEN_IOS_BUILD/Build/Products/Debug-iphoneos/App.app" && \
xcrun devicectl device process launch --device "$BETWEEN_IPHONE_UDID" com.between.listening.dev
```

首次解析原生依赖需要联网。若旧版因开发签名过期而无法打开，保留旧 App，用同一个 Team 重新构建并覆盖安装，打开新版后核对并导出记录。若出现签名归属不一致的错误，先核对签名 Team 和 Bundle Identifier。 [Apple 安装故障说明](https://developer.apple.com/library/archive/technotes/tn2319/_index.html)

## 本机数据与验收

学习记录、原文批注与收藏保存在当前 App 或浏览器的 `between_listening_v2`；原生端同时镜像到应用沙盒 `Directory.Data` 以降低 WebView 缓存回收导致的数据丢失风险。迁移或卸载前，仍建议从「关于句间」导出 JSON 备份。

Android 已配置前台媒体服务（带状态去重与后台启动保护），iOS 已配置后台音频权限、播放会话与中断/耳机拔出恢复监听。覆盖安装、离线播放、锁屏和后台、系统分享与存储恢复需在手机上验证。发布时核对原生包的权限、签名及包内音频哈希。 [测试说明](../docs/TESTING.md)
