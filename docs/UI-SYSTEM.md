# 界面维护

[颜色与排版变量](../src/styles/tokens.css)是浅深样式的共同入口。页面底色用 `--paper`，内容面板用 `--panel`，导航用 `--chrome`。正文和辅助文字使用 `--ink`、`--ink-2` 和 `--muted`。使用 `--line-strong` 标识可操作控件边界，主按钮用 `--seal` 和 `--on-seal`。[板块数据](../data/collections.json)中的 `tone` 用于板块标识。

[通用布局](../src/styles/layout.css)和 [页面控件](../src/styles/views.css)提供公共样式。宽度变化由 [桌面布局](../src/styles/desktop.css)和 [手机布局](../src/styles/phone.css)处理。[研读布局](../src/styles/study.css)管理原文、批注和播放底栏。[手机视口处理](../src/app/mobile-viewport.js)跟随软键盘开合并恢复导航。

字号使用 `--fs-0` 至 `--fs-5`，最小 0.8125 rem。手机搜索和批注输入使用 `--fs-2`。触控目标至少 44 × 44 px，键盘焦点环为 2 px。每屏最多一个实心主操作。样式支持高对比、强制颜色与减少动态效果。

版本随包提供 Noto Serif CJK SC 的 [拉丁子集](../assets/fonts/between-serif-latin.woff2)和 [标题子集](../assets/fonts/between-serif-headings.woff2)，合计 325,100 字节。字体许可见 [SIL Open Font License](licenses/Noto-Serif-CJK.txt)，子集工具见 [字体脚本](../tools/subset_ui_fonts.py)。

[架构检查](../tools/check-architecture.mjs)检查颜色来源、字号、两种主题的对比度和本文文件路径。浏览器覆盖见 [验证说明](TESTING.md)。
