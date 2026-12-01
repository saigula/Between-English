# Between 静态发布

## 构建与交付

安装 README 指定的 Node、Python 和锁定依赖，然后执行 `npm run verify`。成功后交付整个 `dist/`；CI 的 `between-static-release` artifact 使用同一目录。验证未通过的构建不视为发布。

`dist` 包含 `index.html`、`build` 下当前版本的资源及清单、`assets/audio/listening` 下的录音、内容出处、应用源码的 MIT 许可证和第三方词典许可。它不需要源码、开发服务器或用户学习数据。不要只复制入口文件，也不要将工作区 `build/` 全部复制到正式站点，因为工作区会保留旧内容块供已打开的页面和开发缓存使用。

原门户插画的源 PNG 保持不变；发布包保留同尺寸、RGBA 像素一致的完整无损 WebP，并附 480／800／1200 宽度派生图。首屏通过 srcset／sizes 选择实际资源，派生图与对应 Lanczos 缩放参考比较，不声称与原尺寸像素相同。真实图片、音频与首次访问加载统计见构建及交付报告，不能以 HTML 入口体积代替首屏资源成本。

双击 `dist/index.html` 可离线运行。静态站点将 `dist` 作为站点目录；既可放在域名根目录，也可放在子目录，资源使用相对地址、路由使用 hash，不需要单页路由重写。服务器须提供 JS、CSS、WebP、MP3 的正确 MIME 类型，并支持音频 Range 请求；浏览器验证使用真实静态 HTTP 服务与搬到含空格路径后的 `file://` 包。

### 更新官方在线预览

官方在线预览 `between.saigula.com` 使用 Cloudflare Workers Static Assets。运行 `npm run verify` 生成已验证的 `dist/`，然后登录项目所属的 Cloudflare 账号并在仓库根目录执行 `npx wrangler deploy`。配置见 `wrangler.jsonc`，音频的字节范围响应由同域 Worker 提供。部署到自己的账号时，请将配置中的 Worker 名称和域名改为你的站点。

## 更新与缓存

- HTML 使用 `Cache-Control: no-cache`，每次更新重新验证入口。
- 带内容哈希的脚本、样式、WebP 和内容块可使用 `Cache-Control: public, max-age=31536000, immutable`。改变内容会生成新文件名。
- 固定文件名的音频与来源文档使用重新验证缓存，不能套用 immutable；现有来源 SHA256 在构建时核验。启用 gzip 或 Brotli 压缩文本资源，MP3/WebP 无需再压缩。
- 部署时先上传新资源，再更新 HTML。保留上一版本引用的资源，直到已打开页面的使用窗口结束；否则旧页面可能无法读取尚未打开的篇目。回滚恢复上一版本的完整入口与资源。

这些是静态站点的部署设置，浏览器应用不会自行设置服务端缓存头。HTTP 回归验证真实 Last-Modified 条件请求及 304，并分别验证应用内资源复用；不将本地测试服务器当作生产 CDN。

## 记录与故障

使用同一 HTTP origin 和浏览器配置时，继续读取 `between_listening_v2`，并兼容有效的 v1；发布不会清理原记录。`file://` 的存储隔离由浏览器决定，移动文件或更换浏览器前通过界面导出备份。恢复备份先校验，再由用户明确确认替换；损坏、冲突、存储不可用或配额失败时保护原记录。

篇目或词典读取失败时，页面提供重新读取与返回声音馆；失败不会创建该篇学习记录。已有音频播放独立保留。若启动脚本缺失，静态入口提供文件夹完整性提示；重新取得完整包后刷新。重要本页修改即使尚未持久化，也可导出完整备份。

## 证据

`qa/reports/build-report.json` 记录资源体积、图像像素一致性、内容等值与预算；`architecture-report.json` 记录依赖图；`browser-report.json`、`delivery-report.json`、`failure-feedback-report.json`、`review-report.json`、`review-integrity-report.json` 和 `library-discovery-report.json` 记录各自的运行范围；`release-manifest.json` 在全部验证通过后记录源文件与发布文件哈希。详细测试边界见 `TESTING.md`。自动化工程验证不替代真人完整听审、屏幕阅读器或真实设备验收。

当前验证生成的报告和截图保存在本地 `qa/`，GitHub Actions 将它们打包为 `verification-evidence`。README 展示图保存在 `docs/screenshots/`。


2026-10-04：个人背诵录音使用浏览器麦克风/MediaRecorder和独立本机存储。正式网站使用HTTPS，并核验麦克风权限与录音格式；本地听读保持离线兼容，录音支持以实际浏览器能力为准。迁移/清理浏览器前，JSON听读备份与各条录音分别下载；JSON不会携带音频Blob。网站与 App 的音频获取见 [AUDIO-DELIVERY.md](AUDIO-DELIVERY.md)，App 构建与安装见 [手机测试工程](../mobile/README.md)。
