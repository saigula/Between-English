import "./styles/tokens.css";
import "./styles/app.css";
import "./styles/components.css";
import "./styles/discovery.css";
import "./styles/landing.css";
import "./styles/study.css";
import { bootstrap } from "./app/bootstrap.js";
bootstrap().catch((error) => {
  console.error(error);
  document.querySelector("#app").innerHTML =
    '<main class="fatal"><h1>听读室暂时没能打开。</h1><p>请刷新页面重试。已有的浏览器记录不会被清除。</p><a href="">重新打开</a></main>';
});
