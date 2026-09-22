export function createShell(ctx) {
  const { btn, ic, brand, esc, Storage } = ctx;
  const navItems = [
    ["home", "home", "今日"],
    ["methods", "methods", "方法"],
    ["library", "book", "材料"],
    ["review", "review", "复习"],
    ["profile", "profile", "我的"],
  ];
  function nav(cls) {
    return `<nav class="${cls}" aria-label="主导航">${navItems.map(([id, i, t]) => btn(ic(i) + `<span>${t}</span>`, "nav", "" + (ctx.view.page === id || (id === "methods" && ctx.view.page === "method") || (id === "home" && ctx.view.page === "plan") ? "active" : ""), `data-page="${id}" ${ctx.view.page === id ? 'aria-current="page"' : ""}`)).join("")}</nav>`;
  }
  function shell(body) {
    return `<header class="app-header">${brand()}${nav("nav")}<div class="header-end"><span class="local-dot">本地学习空间</span>${btn(ic("help"), "about", "round", 'aria-label="版本与使用说明"')}</div></header><main class="page" id="main-content">${!ctx.storageOK ? `<div class="notice">${esc(Storage.message)} ${Storage.blocked ? btn("导出原存档", "export-original", "text-button") : btn("导出当前记录", "export", "text-button")}</div>` : ""}${body}</main>${nav("mobile-nav")}`;
  }

  return shell;
}
