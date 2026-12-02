# 句间界面规范

## 颜色与排版

[设计变量](../src/styles/tokens.css)集中定义浅色和深色。页面底色用 `--paper`，内容面板用 `--panel`，正文、次要正文和辅助文字依次使用 `--ink`、`--ink-2`、`--muted`。分隔线用 `--line`，控件边框用 `--line-strong`。朱印主按钮使用 `--seal` 和 `--on-seal`。按钮共有朱印、朱砂描边和中性描边三种。

[板块目录数据](../data/collections.json)中的 `tone` 映射到靛蓝或胭脂。目录小色块和篇目板块标签使用这组颜色。深色主题将标识色与象牙白混合，再配墨色文字。

字号使用 `--fs-0` 至 `--fs-5`，范围为 0.8125–2.5 rem。中文 UI 使用系统字族，英文长文使用衬线字族，时间与段落编号使用等宽字族。间距以 4 px 为步进，主要圆角为 4、8、10、14 px。响应式样式分别定义[桌面布局](../src/styles/desktop.css)和[手机布局](../src/styles/phone.css)。通用控件见[布局样式](../src/styles/layout.css)和[页面样式](../src/styles/views.css)。

## 页面与操作

| 页面 | 布局与交互 |
| --- | --- |
| 选篇 `#/library` | 九个板块、搜索、筛选和分页。篇目默认按板块及编号排列。手机左侧为板块目录，右侧篇目单列。 |
| 纯听 `#/listen/:id` | 盲听、英文、中英双语使用同一播放器。英文和双语按编辑摘要分节，点句可从原音开始播放。当前词以朱砂色和轻微放大标识。播放方式、速度与睡眠定时直接选择，三种播放方式互斥。 |
| 精学 `#/study/:id` | 要点页在宽屏并列显示本段概览、原文和对应行旁批。低于 1000 px 时，旁批移到对应原文行下。答案、原文依据及中文对照由读者展开。背诵的英文和中文对照默认折叠。 |
| 笔记本 `#/notebook` | 汇总标疑、生词、摘录和手记。生词先显示离线词典的音标和中文义项，更多义项与英文释义可展开，原文引句放在词义下方。带来源的记录可回到原文或原音。 |
| 关于 `#/about` | 提供内容及声源信息，备份通过校验后可以明确确认覆盖。 |

[精学阅读样式](../src/styles/study.css)将操作栏放在独立于正文的底部区域。正文独立滚动，手机保留全局底部导航。触控目标至少 44 × 44 px。键盘焦点环使用 2 px 朱砂描边，强制颜色模式使用系统色。

高对比偏好增强分隔线和辅助文字。减少动态效果偏好缩短动画与过渡，并使用即时滚动。浅深主题均检查正文至少 4.5:1 和控件边框至少 3:1。[架构检查](../tools/check-architecture.mjs)校验颜色来源、最小字号及本文的文件路径。[验收说明](TESTING.md)记录自动测试和设备验收范围。

## 本地字体

原样式所用的 Noto Serif CJK SC 现随离线包提供两个 WOFF2 子集。英文衬线正文的[拉丁子集](../assets/fonts/between-serif-latin.woff2)为 14,540 字节。中文标题的[标题子集](../assets/fonts/between-serif-headings.woff2)为 310,560 字节。合计 325,100 字节，约 317.5 KiB。中文界面正文继续使用系统字体，子集外的字形使用系统回退。

字体来自 [Noto Serif CJK 2.003 的简体中文 Regular](https://github.com/notofonts/noto-cjk/blob/Serif2.003/Serif/OTF/SimplifiedChinese/NotoSerifCJKsc-Regular.otf)。版权归 Adobe，许可为 [SIL Open Font License 1.1](licenses/Noto-Serif-CJK.txt)。[子集脚本](../tools/subset_ui_fonts.py)从现有稿件抽取字形。复现需要 Python 3.11 或以上、`fonttools[woff]==4.69.1` 以及上述 OTF。
