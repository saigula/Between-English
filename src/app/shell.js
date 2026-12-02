import { esc, action, icon, modal, playControl } from "../shared/ui.js";

export function shell({ light, dark }, theme) {
  return `
    <div class="app-shell">
      <picture class="ambient-backdrop" aria-hidden="true">
        <source id="ambient-source"
          media="(min-width: 769px) and (min-height: 501px), (min-width: 769px) and (hover: hover), (min-width: 769px) and (pointer: fine)"
          data-light="${esc(light)}" data-dark="${esc(dark)}"
          srcset="${esc(theme === "dark" ? dark : light)}" />
        <img alt="" />
      </picture>
      <header class="site-header paper-panel">
        <a class="brand" href="#/library" aria-label="句间首页">
          <span class="brand-mark" aria-hidden="true">句</span>
          <span class="brand-name">句间<small lang="en">Between</small></span>
        </a>
        <nav class="top-nav" aria-label="主导航">
          <a href="#/library" data-nav="library">${icon("book")}<span>选篇</span></a>
          <a href="#/listen" data-nav="listen" id="nav-listen">${icon("headphones")}<span>纯听</span></a>
          <a href="#/study" data-nav="study" id="nav-study">${icon("pen")}<span>精学</span></a>
          <a href="#/notebook" data-nav="notebook">${icon("notebook")}<span>笔记本</span></a>
        </nav>
        <div class="header-actions">
          <a class="site-info icon-btn" href="#/about" aria-label="关于与备份" data-nav="about">${icon("info")}<span>关于与备份</span></a>
          <button type="button" id="theme-toggle" class="pill-btn seal-outline" data-action="toggle-theme" aria-label="切换主题">
            ${icon("moon")}${icon("sun")}<span id="theme-label">深色</span>
          </button>
        </div>
      </header>

      <section class="storage-warning" id="storage-warning" aria-label="本机保存" hidden>
        <p id="storage-message" role="status"></p>
        <div class="article-actions">
          ${action("export-raw", "导出原始记录", 'id="storage-export-raw"', "pill-btn seal-outline")}
          ${action("import", "导入备份", "", "pill-btn seal-outline")}
        </div>
      </section>
      <main class="main-wrap" id="main" tabindex="-1"></main>

      <div class="bottom-dock">
        <section id="mini-player" class="mini-player paper-panel" aria-label="播放中的篇目" hidden>
          <a class="mini-meta" href="#/listen" id="mini-title">
            <span class="mini-title" id="mini-chapter">正在播放</span>
            <span id="mini-sub" class="mini-sub">00:00 / 00:00</span>
          </a>
          <div class="mini-controls">
            ${playControl("mini-play", true, false, false)}
            ${action("close-player", icon("close"), 'aria-label="停止播放"', "icon-btn")}
          </div>
        </section>

        <nav class="mobile-nav" aria-label="手机底部导航">
          <a href="#/library" data-nav="library">${icon("book")}<span>选篇</span></a>
          <a href="#/listen" data-nav="listen" id="mnav-listen">${icon("headphones")}<span>纯听</span></a>
          <a href="#/study" data-nav="study" id="mnav-study">${icon("pen")}<span>精学</span></a>
          <a href="#/notebook" data-nav="notebook">${icon("notebook")}<span>笔记本</span></a>
        </nav>
      </div>
    </div>

    <div class="toast" id="toast" role="status" hidden></div>
    <dialog id="word-dialog" aria-labelledby="word-title" aria-modal="false">
      <div id="word-content"></div>
      <form method="dialog" class="dialog-actions">
        <button class="pill-btn seal-outline">关闭释义</button>
      </form>
    </dialog>
    <input id="import-file" type="file" accept="application/json,.json" hidden />
    ${modal("confirm-import", "替换当前学习记录？", `<p id="import-summary"></p><p class="fine">建议先导出当前备份。替换仅影响本机此版本记录。</p><div class="dialog-actions">${action("cancel-import", "保留当前", "", "pill-btn seal-outline")}${action("confirm-import", "确认替换", "", "pill-btn primary")}</div>`)}
  `;
}
