// 音频走 CDN：小程序主包上限 2 MB，九篇录音约 20 MB，不能打进包里。
// 把 data/audio-manifest.json 列出的文件上传到你的 CDN（须在小程序后台配置为合法域名），
// 在这里填前缀，例如 "https://cdn.example.com/between/audio/"（末尾带斜杠）。留空时听读室提示未配置。
export const AUDIO_BASE = "";
