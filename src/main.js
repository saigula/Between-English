import "./styles/tokens.css";
import "./styles/layout.css";
import "./styles/library.css";
import "./styles/listen.css";
import "./styles/notebook.css";
import "./styles/views.css";
import "./styles/desktop.css";
import "./styles/phone.css";
import "./styles/study.css";
import { applyTheme } from "./shared/theme.js";
applyTheme();
import { bootstrap } from "./app/bootstrap.js";
bootstrap().catch((error) => {
  console.error(error);
  document.querySelector("#app").innerHTML =
    '<main class="fatal"><h1>听读室暂时没能打开。</h1><p>请刷新页面重试。已有的浏览器记录不会被清除。</p><a href="">重新打开</a></main>';
});
if (
  location.protocol === "https:" &&
  !globalThis.Capacitor?.isNativePlatform?.() &&
  "serviceWorker" in navigator
) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}
