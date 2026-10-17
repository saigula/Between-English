import { routeLink, action, modal, textArea, icon } from "../../shared/ui.js";

// 色谱：界面实际使用的传统色及其职责。
export const PALETTE = [
  ["xiangya", "象牙白", "#fffbf0", "纸", "书斋浅色主题的纸面"],
  ["qihei", "漆黑", "#161823", "墨", "正文与深色主题的夜色"],
  ["mo", "墨色", "#50616d", "注", "次要说明与元信息"],
  ["yanzhi", "胭脂", "#9d2933", "此刻", "浅色主题主操作，「现在」"],
  ["zhusha", "朱砂", "#ff461f", "印", "印章与深色主题主操作"],
  ["zangqing", "藏青", "#2e4e7e", "途", "行舟的夜路底色"],
  ["dailan", "黛蓝", "#425066", "夜", "行舟卡片与爱丽丝书系"],
  ["dianlan", "靛蓝", "#065279", "奇", "奇幻冒险书架"],
  ["yuebai", "月白", "#d6ecf0", "光", "行舟文字与爱丽丝封面"],
  ["tenghuang", "藤黄", "#ffb61e", "灯", "行舟主操作与「没听懂」"],
  ["zhe", "赭", "#9c5333", "长", "二十分钟以上书架"],
  ["xiangse", "缃色", "#f0c239", "页", "长篇书架的纸色"],
  ["dai", "黛", "#4a4266", "记", "札记：手记"],
  ["ouhe", "藕荷", "#e4c6d0", "柔", "王尔德书系的纸色"],
  ["zhuqing", "竹青", "#789262", "成", "短篇书架与已完成"],
  ["songhua", "松花", "#bce672", "新", "短篇书架的亮色"],
  ["yaqing", "鸦青", "#424c50", "影", "分隔与阴影"],
  ["shuangse", "霜色", "#e9f1f6", "霜", "行舟浅层与留白"],
];

export function colors() {
  return `<div class="colors-page"><header class="colors-mast"><span class="eyebrow">THE PALETTE · 色谱</span><h1 tabindex="-1">十八种颜色，<br><em>各有职责。</em></h1><p>句间只用有名字的传统色。每一种都有固定的意思：朱砂与胭脂只表示「此刻」，藏青与藤黄属于行舟，书架各有一组纸与墨。</p></header><div class="swatch-grid">${PALETTE.map(([id, name, hex, word, use]) => `<article class="swatch" data-colour="${id}"><span class="swatch-chip" aria-hidden="true"><b>${word}</b></span><h2>${name}</h2><code>${hex}</code><p>${use}</p></article>`).join("")}</div><section class="realm-pairs" aria-labelledby="pairs-title"><h2 id="pairs-title">两种走法，两套颜色。</h2><div class="pair pair-study"><span class="eyebrow">书斋 STUDY</span><p>象牙白 · 漆黑 · 胭脂</p><span class="pair-sample">纸上的墨，此刻的红。</span></div><div class="pair pair-commute"><span class="eyebrow">行舟 COMMUTE</span><p>藏青 · 月白 · 藤黄</p><span class="pair-sample">夜路上的一盏灯。</span></div></section><section class="component-samples" aria-labelledby="components-title"><h2 id="components-title">组件样本</h2><div class="sample-row">${routeLink("library", `进入书斋 ${icon("arrow")}`, "button primary")}${routeLink("catalog", `${icon("book")} 万卷`, "button secondary")}${action("unused", "暂不可用", "disabled", "button secondary")}<span class="difficulty-badge" data-difficulty="lighter">素材难度 · 简单</span><span class="difficulty-badge" data-difficulty="layered">素材难度 · 较难</span><span class="difficulty-badge" data-difficulty="challenging">素材难度 · 困难</span></div><label for="sample-note">手记样本（不保存）</label>${textArea("sample-note", "", "写下一句喜欢的话")}${action("open-ui-dialog", "预览弹窗", "", "button secondary")}</section>${modal("ui-dialog", "暂停一下，再回来。", `<p>这是组件预览，不改变学习记录。</p><form method="dialog"><button class="button primary">知道了 ${icon("close")}</button></form>`)}</div>`;
}

export function about() {
  return `<div class="about-page"><header class="about-mast"><span class="eyebrow">THE BETWEEN APPROACH · 关于句间</span><h1 tabindex="-1">慢一点，<br><em>听得更深一点。</em></h1><p>句间是一间长音频听读室。熟悉一段真实的声音，比不断切换下一篇更值得。坐下来时去书斋，在路上时去行舟。</p></header><div class="approach-grid">${[
    ["01", "先听", "不急着逐字翻译。跟着人物与语气，听完一个完整的故事。"],
    ["02", "读懂", "回到原文。弄懂让你停下来的句子，留下自己的旁注。"],
    ["03", "再听", "让刚读懂的意思，与耳朵里的声音相遇。"],
    ["04", "背诵", "只选一小段，录下自己的背诵，与原音对照；没有机器打分。"],
  ]
    .map(
      (x) =>
        `<article><span>${x[0]}</span><h2>${x[1]}</h2><p>${x[2]}</p></article>`,
    )
    .join(
      "",
    )}</div><div class="about-columns"><section><span class="eyebrow">THE MATERIAL</span><h2>每一段声音，<br>都有来处。</h2><p>当前收录两套完整作品、17 段音频：Lewis Carroll《爱丽丝梦游仙境》全 12 章，以及 Oscar Wilde《快乐王子及其他故事》全 5 篇，均取自 LibriVox / Internet Archive。王尔德合集由 Joy Chan 朗读；爱丽丝第一章由 Kristen McQuillin 朗读，其余为同一合集的志愿朗读者。每篇均配完整英语原文与项目逐段中文释义。</p><p>录音按 LibriVox 的美国公有领域声明使用；其他发行地区需要核查当地权利状态。API 只提供访问方式，不替代授权。原著文本来自 Project Gutenberg；未使用现代商业译本。</p><p>完整离线词典来自 ECDICT（MIT）。课文语境注释与个人选义单独保存；未选义的旧收藏不再显示默认词下简释，未编辑的词需要自行选择适合原句的意思。</p><div class="source-links"><a href="https://github.com/skywind3000/ECDICT" target="_blank" rel="noopener noreferrer">ECDICT 来源与授权 ↗</a><a href="https://archive.org/details/alice_in_wonderland_librivox" target="_blank" rel="noopener noreferrer">爱丽丝录音合集 ↗</a><a href="https://archive.org/details/hpot_librivox" target="_blank" rel="noopener noreferrer">王尔德录音合集 ↗</a><a href="https://librivox.org/pages/public-domain/" target="_blank" rel="noopener noreferrer">公版使用说明 ↗</a><a href="https://www.gutenberg.org/ebooks/11" target="_blank" rel="noopener noreferrer">爱丽丝原著 ↗</a><a href="https://www.gutenberg.org/ebooks/902" target="_blank" rel="noopener noreferrer">王尔德原著 ↗</a></div><p class="fine-print">文学朗读含古典用语。原文按离线自动时间轴提供段落同步和切片，行舟的分段也来自同一时间轴；尚未完成人工逐段校准，无法可靠匹配的段落不提供切片。音频随项目附带并按需读取，请完整保留应用文件夹及其目录结构。</p></section><section class="data-panel"><span class="eyebrow">YOURS, LOCALLY.</span><h2>手记与进度，<br>留在你的浏览器。</h2><p>没有账号与云端同步。浏览器清理、换设备或移动文件可能影响本地记录，请定期导出备份。导入前会校验并再次确认替换。背诵录音仅存本机；下方 JSON 备份包含听读记录，录音请在背诵页分别下载。</p><div class="data-actions">${action("export", "导出听读记录备份 ↓", "", "button secondary")}${action("import", "导入备份 ↑", "", "button secondary")}${action("export-raw", "导出本地原始记录", "", "text-button")}</div><p class="fine-print">上一版的有效听读笔记与进度会自动读取。更早的多方法课程数据不会被新版修改或删除。</p></section></div><div class="about-end"><p>现在，回到声音里。</p>${routeLink("library", "进入书斋 ↗", "button primary")}${routeLink("commute", "进入行舟 ↗", "button commute-cta")}${routeLink("colors", "查看色谱 ↗")}</div></div>`;
}
