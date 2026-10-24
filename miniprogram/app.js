import { createStore } from "./utils/store.js";
import { createAudio } from "./utils/audio.js";

// 全局只有一份记录与一个音频：切页面不中断播放，与 Web 版「唯一播放器」一致。
App({
  onLaunch() {
    this.store = createStore();
    this.audio = createAudio(this.store);
  },
});
