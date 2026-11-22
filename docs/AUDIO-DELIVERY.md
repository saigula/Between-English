# 网站与 App 的音频获取

当前 Web 离线包内含 126 篇英文音频及配套 SRT，MP3 合计 196,930,368 字节。Android／iOS 工程从同一 Web 包复制离线素材。安装及构建说明见 [手机测试工程](../mobile/README.md)，生成方式与来源记录见 [内容与音频来源](CONTENT.md)。

下表是需要联网发行时的备选交付方式。接入前核对计划发行地区内的声音、原文、译注与插画许可，并保存来源、署名、允许的用途和文件哈希。

| 端 | 获取与播放 | 离线处理 |
| --- | --- | --- |
| 网站 | 网页播放器读取本站 HTTPS MP3，可先部署完整 `dist`；规模扩大时使用自有音频域名。服务端保留正确 MIME、长度和 Range 响应，拖动/单段回听需实测。 | 当前发布包本地离线可用；上线网页如需下载缓存，需要另实现用户可见的缓存管理。 |
| App | 原生播放器读取同一授权 HTTPS 地址；元数据/时间轴沿用同一版本。 | 用户选择下载后存入应用私有目录，校验成功再用于本地播放，失败保持已有文件。 |

网页播放器使用 `src/infrastructure/player.js` 读取章节 MP3 的相对路径。离线包从本地读取，静态网站则从本站按需传输。

个人背诵录音与公共课程音频分开处理。当前只在用户点录音后请求麦克风，录音存在本机并可下载，JSON听读备份不包含录音。网页麦克风需浏览器支持、合适的安全上下文与用户授权：[MDN getUserMedia](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia)、[MDN MediaRecorder](https://developer.mozilla.org/en-US/docs/Web/API/MediaRecorder)。以后如用户要求跨设备同步，再单独设计私有存储、登录授权和用户明确的上传/删除操作。
