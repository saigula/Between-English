# 界面维护

[颜色与排版变量](../src/styles/tokens.css)是浅深样式的共同入口（采用标准 CSS 变量与 `prefers-color-scheme` 覆写，避免 `light-dark()` 以兼容 iOS 15 与旧版 WebView）。整体采用瑞士冷白/深炭极简配色与克莱因蓝主强调色（`--seal` / `--on-seal`），搭配柔和圆角与轻浮层卡片，不渲染额外风景底图。页面底色用 `--paper`，内容卡片用 `--panel`，导航用 `--chrome`。正文和辅助文字使用 `--ink`、`--ink-2` 和 `--muted`，可操作控件与边界使用 `--line` / `--line-strong`。[板块数据](../data/collections.json)中的 `tone` 与冷色系板块色标用于板块标识。

[通用布局](../src/styles/layout.css)、[文库样式](../src/styles/library.css)、[聆听样式](../src/styles/listen.css)、[札记与弹窗样式](../src/styles/notebook.css)和 [公共页面样式](../src/styles/views.css)按功能拆分管理。宽度变化由 [桌面布局](../src/styles/desktop.css)和 [手机布局](../src/styles/phone.css)处理。[研读布局](../src/styles/study.css)管理原文、批注、背诵自测遮罩和播放底栏。[手机视口处理](../src/app/mobile-viewport.js)跟随软键盘开合并恢复导航。

字号使用 `--fs-0` 至 `--fs-5`，最小 0.8125 rem。手机搜索和批注输入使用 `--fs-2`。触控目标至少 44 × 44 px，键盘焦点环为 2 px。每屏最多一个实心主操作。样式支持高对比、强制颜色与减少动态效果。

版本随包提供 Noto Serif CJK SC 的 [拉丁子集](../assets/fonts/between-serif-latin.woff2)和 [标题子集](../assets/fonts/between-serif-headings.woff2)，合计 325,100 字节。字体许可见 [SIL Open Font License](licenses/Noto-Serif-CJK.txt)，子集工具见 [字体脚本](../tools/subset_ui_fonts.py)。

[架构检查](../tools/check-architecture.mjs)检查颜色来源、字号、两种主题的对比度和本文文件路径。浏览器覆盖见 [验证说明](TESTING.md)。
