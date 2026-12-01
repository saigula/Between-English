import { routeLink, action } from "../../shared/ui.js";

export function aboutView({ catalog }) {
  return `<div class="library-view about-view">
    <section class="catalog-panel glass">
      <div class="section-bar">
        <div>
          <h1 tabindex="-1">关于句间</h1>
        </div>
        ${routeLink("library", "回到全部篇目 ↗", "pill-btn primary")}
      </div>
      <p class="muted" style="margin:0;">句间是离线英语听读应用。听一篇文章，学习原文里的重点句和常用表达，再背诵或试着用到自己的口语里。</p>
    </section>

    <div class="about-grid">
      <section class="catalog-panel glass">
        <span class="eyebrow">MATERIAL &amp; LICENSE</span>
        <h2 style="margin:0;font-size:18px;">内容与声源说明</h2>
        <p class="muted" style="margin:0;font-size:13px;">当前共收录 ${catalog.length} 篇双语长音频（C01–C09 九大分类），附完整英文原文、逐段中文对照、句级时间轴、精选背诵段落/金句与离线 ECDICT（MIT）词典。</p>
        <p class="fine" style="margin:0;">正文与译文由句间 Between English 编写。当前音频由 Google Gemini TTS 在制作时合成，和字幕一并离线提供。逐篇声线、来源、署名及地区备注见随包附带的 sources.json。发行前须按地区核实合成语音的再分发条款。</p>
        <div class="article-actions">
          <a class="pill-btn soft" href="https://github.com/skywind3000/ECDICT" target="_blank" rel="noopener noreferrer">ECDICT 授权 ↗</a>
        </div>
      </section>

      <section class="catalog-panel glass">
        <span class="eyebrow">YOURS, LOCALLY</span>
        <h2 style="margin:0;font-size:18px;">本机数据主权与备份</h2>
        <p class="muted" style="margin:0;font-size:13px;">学习记录保存在当前设备。可导出 JSON 备份，背诵录音可在「背诵 → 我的录音」里单独下载。</p>
        <div class="article-actions">
          ${action("export", "导出记录备份 ↓", "", "pill-btn primary")}
          ${action("import", "导入恢复备份 ↑", "", "pill-btn")}
          ${action("export-raw", "导出原始数据", "", "pill-btn soft")}
        </div>
      </section>
    </div>
  </div>`;
}
