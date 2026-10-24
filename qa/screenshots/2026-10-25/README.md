# 2026-10-25 截图

由已构建的 `dist/` 在隔离 Chrome（减少动态效果、无用户记录）中截取。

- `*-390.png`：390×844 手机竖屏，各页面整页截图（当前版本）。
- `*-1440.png`：1440×1000 桌面，各页面整页截图（当前版本）。
- `room-stage0-390-before.png`、`commute-player-390-before.png`、`footer-390-before.png`：改动前的手机版，对照用。
- `mobile-*.png`：`tests/browser/test_mobile.py` 截取的书橱、九渡与歌词式播放页；`footer-collapsed-player-375-after.png`：播放器收起后页脚不再留白。
- `desktop-before-mobile-commit-room-1440.png` / `desktop-after-mobile-commit-room-1440.png`：手机端提交前后同一桌面页面。

桌面未变的核对方法：分别构建手机端提交前（c872d0d）与提交后（2680651）的版本，在 1440×1000 逐页截图并逐像素比较。差异只有：听读室左栏播放器的「整篇循环」按钮默认改为开启（约 64×64 像素）；万卷、札记、书斋推荐区与吉祥物眼睛这类同一版本两次截图也会变化的区域。行舟页整页截图有差异，但同一元素截图与各渡口坐标完全一致，属于整页截图时的重排，不是样式变化。简体化提交之后的截图文字为简体，与上述比较无关。
