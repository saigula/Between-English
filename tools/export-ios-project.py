"""Export a self-contained iOS source project with the verified offline Web assets."""
from pathlib import Path
import json
import zipfile

ROOT = Path(__file__).resolve().parents[1]
MOBILE = ROOT / 'mobile'
OUT = MOBILE / 'artifacts/Between-iOS-1.1.0-project.zip'
package = json.loads((MOBILE / 'package.json').read_text())
package['scripts'] = {'sync': 'cap sync ios', 'open:ios': 'cap open ios'}
instructions = '''# 句间 iOS 离线测试工程

这是 Xcode 源码工程。当前目录的 MP3、SRT、正文与词典已在 www 中。

1. 在 Mac 完成 Xcode 首次启动和 SDK 授权，并登录你的 Apple ID。
2. 在本目录执行 npm ci，然后 npm run sync。
3. 执行 npm run open:ios，或打开 ios/App/App.xcodeproj。
4. App target → Signing & Capabilities 选择自己的 Team。
5. 连接并信任 iPhone，按系统要求开启开发者模式，选择设备运行。

需要 Node 22+、Xcode 26+，首次恢复 npm/SPM 依赖需联网。运行时内容全部本地。
本次按用户选择延后 iOS 编译、签名与真机验收，没有生成签名 IPA。
麦克风只在点击录音后请求，个人录音不上传。JSON 备份不含录音。
系统后台持续播放尚未接入原生播放器，需要另行实现和验收。
'''
with zipfile.ZipFile(OUT, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=6) as archive:
    prefix = 'Between-iOS/'
    archive.writestr(prefix + 'package.json', json.dumps(package, ensure_ascii=False, indent=2) + '\n')
    archive.writestr(prefix + 'README.md', instructions)
    for name in ['package-lock.json', 'capacitor.config.json', 'bootstrap.js']:
        archive.write(MOBILE / name, prefix + name)
    for folder in ['www', 'ios']:
        for p in sorted((MOBILE / folder).rglob('*')):
            if not p.is_file() or p.name == '.DS_Store':
                continue
            relative = p.relative_to(MOBILE)
            if folder == 'ios' and (any(part in relative.parts for part in ['public', 'Pods', 'build', 'output', 'DerivedData', 'xcuserdata']) or p.name in ['capacitor.config.json', 'config.xml']):
                continue
            archive.write(p, prefix + str(relative))
print(f'Exported unsigned iOS project: {OUT.name} ({OUT.stat().st_size} bytes)')
