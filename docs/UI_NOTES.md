# Playful Illustration 视觉与交互记录

本轮按用户指定的 [VibeHub 趣味插画风格](https://vibe-hub.org/style-playful) 迁移，替代此前 cream/sage/forest 视觉方向。

## 视觉规范

- 奶油底 #fff8e9、深墨色 #27202f、主操作紫 #6942cc；黄色 #ffe477 与珊瑚色 #ff876c 用于插画和强调。
- 1.5–2px 清晰描边、圆润卡片、有限硬阴影；不把所有正文都做成贴纸。
- 首页采用原创 SVG 角色和学习便签；只表达语气，没有虚构用户、成绩或连续学习天数。
- 系统字体与本地矢量，无字体下载、远程图片或运行时网络请求。
- 按钮反馈 160–180ms；无持续漂浮动画；支持减少动态效果。

## 页面一致性

今日、方法、材料、路线、复习、我的、短测、练习及弹窗共用色彩与控件。练习页保留一次一步和底部单一主要操作。卡片、选中、错误、禁用与键盘焦点均保留清楚边界。旅行和工作路线使用有序列表而非虚构成长地图。

学习历史和复习卡分页；待练可从结果页或复习页进入。单步回访禁用上一步，完成后保存独立会话；写作修订保留原初稿供对照。

## 证据边界

当前截图见 qa/screenshots/home-desktop.png、qa/screenshots/home-mobile.png、qa/screenshots/routes-desktop.png、qa/screenshots/routes-mobile.png、qa/screenshots/dialogue-mobile.png、qa/screenshots/writing-mobile.png、qa/screenshots/history-mobile.png。自动化的窄视口验证不是手机硬件、键盘遮挡、读屏或完整 WCAG 审计，也不代表真人学习效果。

## 可访问性补强

正文与组件字号使用 rem，随浏览器基础字号变化。小屏与横屏练习底部操作采用 sticky 并允许换行；长内容可正常滚动。弹窗背景使用 inert，Escape 归还触发焦点，选项重绘恢复焦点。新增实际双倍字号、320px 与横屏检查；不替代屏幕阅读器和手机软键盘验收。
