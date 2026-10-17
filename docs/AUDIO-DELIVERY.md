# 网站、App 与微信小程序的音频获取

2026-10-04。下文是三端上架的接入方案；当前实现仍是随发布包附带真实 MP3 的静态网页，没有配置云服务或移动端项目。

先获取有目标地区发行权的声音，再决定如何交付。可使用权利核验后的公版录音、向出版方购买许可，或自己组织朗读并取得录音/表演授权。目录 API 和音频 URL 只是访问方式，不构成授权。现有17篇来自 LibriVox / Internet Archive，并有文件哈希与出处；LibriVox 的声明以美国为基础，美国之外须核对当地权利状态。[LibriVox声明](https://librivox.org/pages/public-domain/)、[Project Gutenberg许可](https://www.gutenberg.org/policy/license.html)。

推荐共用一套发布源：授权素材 → 固定版本的 MP3、英语原文、中文释义和时间轴 → 自有对象存储/静态资源服务 → 需要时通过 CDN 分发。目录保留篇目ID、时长、许可/署名、音频哈希和文本版本。公开目录可仍是静态清单；付费内容再增加返回授权播放地址的后端，密钥不放客户端。

| 端 | 获取与播放 | 离线处理 |
| --- | --- | --- |
| 网站 | 网页播放器读取本站 HTTPS MP3，可先部署完整 `dist`；规模扩大时使用自有音频域名。服务端保留正确 MIME、长度和 Range 响应，拖动/单段回听需实测。 | 当前发布包本地离线可用；上线网页如需下载缓存，需要另实现用户可见的缓存管理。 |
| App | 原生播放器读取同一授权 HTTPS 地址；元数据/时间轴沿用同一版本。 | 用户选择下载后存入应用私有目录，校验成功再用于本地播放，失败保持已有文件。 |
| 微信小程序 | `wx.createInnerAudioContext` 读取 HTTPS MP3；后台继续播放用 `wx.getBackgroundAudioManager`，配置后台音频能力并按微信要求审核。 | 按需 `wx.downloadFile`，校验响应/内容后保存到持久文件；不能把临时路径当长期保存。整库长音频放服务端，避免塞入小程序代码包。 |

微信官方接口定义含播放器、HTTPS下载、后台播放与审核要求：[Tencent官方类型/接口说明](https://github.com/wechat-miniprogram/api-typings/blob/master/types/wx/lib.wx.api.d.ts)。下载域名还需按小程序后台配置：[腾讯云downloadFile域名指引](https://docs.cloudbase.net/lowcode/practices/miniapp-guide/downloadfile-guide)。上线时复验当前微信文档和管理后台的具体要求，本文不固定包体/缓存额度。

当前源文件合计约128.44 MiB。部署静态网页时媒体是从本站按需读取；这与“运行时去第三方API生成音频”是不同的链路。当前 `src/infrastructure/player.js` 将章节的相对文件路径交给浏览器播放器，未使用第三方热链或音频生成服务。

个人背诵录音与公共课程音频分开处理。当前只在用户点录音后请求麦克风，录音存在本机并可下载，JSON听读备份不包含录音。网页麦克风需浏览器支持、合适的安全上下文与用户授权：[MDN getUserMedia](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia)、[MDN MediaRecorder](https://developer.mozilla.org/en-US/docs/Web/API/MediaRecorder)。以后如用户要求跨设备同步，再单独设计私有存储、登录授权和用户明确的上传/删除操作。
