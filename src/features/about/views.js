import { heading, routeLink, action } from "../../shared/ui.js";
export function about() {
  return `${heading("THE BETWEEN APPROACH", "慢一点。<br><em>听得更深一点。</em>", "句间是一间长音频听读室。我们相信，熟悉一段真实的声音，比不断切换下一篇更值得。")}<div class="approach-grid">${[
    ["01", "先听", "不要急着逐字翻译。跟着人物与语气，听完一个完整的故事。"],
    ["02", "读懂", "回到原文。弄懂让你停下来的句子，留下自己的旁注。"],
    ["03", "再听", "把文字收起来。让刚读懂的意思，与耳朵里的声音相遇。"],
    [
      "04",
      "背下来",
      "只选一小段。试着复述、背诵，再自行对照，不需要一个机器分数。",
    ],
  ]
    .map(
      (x) =>
        `<article><span>${x[0]}</span><h2>${x[1]}</h2><p>${x[2]}</p></article>`,
    )
    .join(
      "",
    )}</div><div class="about-columns"><section><span class="eyebrow">THE MATERIAL</span><h2>每一段声音，<br>都有来处。</h2><p>当前收录两套完整作品、17 段音频：Lewis Carroll《爱丽丝梦游仙境》全 12 章，以及 Oscar Wilde《快乐王子及其他故事》全 5 篇，均取自 LibriVox / Internet Archive。王尔德合集由 Joy Chan 朗读；爱丽丝第一章由 Kristen McQuillin 朗读，其余为同一合集的志愿朗读者。每篇均配完整英语原文。</p><p>录音按 LibriVox 的美国公有领域声明使用；其他发行地区需要核查当地权利状态。API 只提供访问方式，不替代授权。原著文本来自 Project Gutenberg；未使用现代商业译本。</p><p>离线英汉释义来自 ECDICT（MIT），显示词典收录的释义，词下简释不代表自动语境翻译。</p><div class="source-links"><a href="https://github.com/skywind3000/ECDICT" target="_blank" rel="noopener noreferrer">ECDICT 来源与授权 ↗</a><a href="https://archive.org/details/alice_in_wonderland_librivox" target="_blank" rel="noopener noreferrer">爱丽丝录音合集 ↗</a><a href="https://archive.org/details/hpot_librivox" target="_blank" rel="noopener noreferrer">王尔德录音合集 ↗</a><a href="https://librivox.org/pages/public-domain/" target="_blank" rel="noopener noreferrer">公版使用说明 ↗</a><a href="https://www.gutenberg.org/ebooks/11" target="_blank" rel="noopener noreferrer">爱丽丝原著 ↗</a><a href="https://www.gutenberg.org/ebooks/902" target="_blank" rel="noopener noreferrer">王尔德原著 ↗</a></div><p class="fine-print">文学朗读含古典用语。原文按离线自动时间轴提供段落同步和切片；尚未完成人工逐段校准，无法可靠匹配的段落不提供切片。主视觉由本项目使用 ImageGen 创作。音频随项目附带并按需读取，请完整保留应用文件夹及其目录结构。</p></section><section class="data-panel"><span class="eyebrow">YOURS, LOCALLY.</span><h2>手记与进度，<br>留在你的浏览器。</h2><p>没有账号与云端同步。浏览器清理、换设备或移动文件可能影响本地记录，请定期导出备份。导入前会校验并再次确认替换。</p><div class="data-actions">${action("export", "导出完整备份 ↓", "", "button secondary")}${action("import", "导入备份 ↑", "", "button secondary")}${action("export-raw", "导出本地原始记录", "", "text-button")}</div><p class="fine-print">上一版的有效听读笔记与进度会自动读取。更早的多方法课程数据不会被新版修改或删除。</p></section></div><details class="disclosure"><summary>界面规范（候选）</summary>${routeLink("ui", "打开 UI 组件样本")}</details><div class="about-end"><p>现在，回到声音里。</p>${routeLink("library", "打开声音馆 ↗", "button primary")}</div>`;
}
