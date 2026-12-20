# 潮刻 Mac 版

双击发行目录中的「潮刻.app」。应用内置完整乐器，断网可以作曲、录音、导入和导出。帮助页的外部资料链接由默认浏览器打开。现场录音只收乐器总线，无需麦克风权限。

- ⌘O 导入，⌘B 打开曲册，⌘S 选择导出格式，⌘R 开始或结束现场录音。也可以把工程或明信片拖到乐器窗口。
- 草稿和曲册使用应用独立的 WebKit 本地存储，与浏览器版分开。迁移、清理缓存或升级前请导出重要作品的 JSON。录音请先停止并选好保存位置。
- 保存窗口由系统提供。应用分块传输数据，先写临时文件，核对总字节数后才移动或替换目标。取消保存不会生成文件。
- 最低系统版本设为 macOS 14。通用二进制包含 Apple Silicon 和 Intel，实测环境为 Apple Silicon、macOS 26.1。采用本地临时签名，没有 Apple 开发者证书或公证，其他机器下载后可能被 Gatekeeper 拦截。可在可信源码上本地构建，或用发行目录中的 HTML。

## 构建

需要 macOS、Xcode Command Line Tools、Python 3 和 Pillow。先退出运行中的潮刻。在项目根目录执行

```sh
python3 tools/build.py
bash mac/build.sh
```

构建脚本生成图标、编译两种架构、内嵌最新发行 HTML、签名并检查签名。安装到发行目录前会在后台运行自检。运行时只依赖系统框架。若分发应用，使用 Finder 压缩或 ditto 保留包结构及执行权限。

## 验证范围

```sh
release/潮刻.app/Contents/MacOS/TidePress --self-test
codesign --verify --deep --strict release/潮刻.app
lipo -archs release/潮刻.app/Contents/MacOS/TidePress
cmp release/潮刻.html release/潮刻.app/Contents/Resources/潮刻.html
```

自检使用隔离的临时 WebKit 存储，检查启动、草稿写入、模拟 JSON 拖放、离线 AudioWorklet 录制非静音信号，以及跨多个分块写出临时文件。测试音仅接入录音总线。自检绕过保存窗口，不替代人工检查系统面板、Finder 拖放、跨启动持久化及不同硬件上的扬声器播放。

另用独立标识的测试副本验证了持久化。第一次启动导入带标记的工程并退出，第二次启动在导入前检查曲名，确认系统默认 WebKit 存储恢复了该工程。这项检查未包含在每次构建的临时存储自检中。

## 编辑和导出保护

精修窗口里的 ⌘Z 和 ⇧⌘Z 只操作精修历史。打开编辑窗口时，其他可能切换作品的菜单命令暂时不可用。先应用或取消，再回到工坊操作。退出时若仍在精修、绘制路线、编曲、录音或写入文件，会请求确认。系统保存窗口打开时先处理该窗口。

标题栏显示文件实际写入或取消的结果。取消现场录音保存后还可以重选位置。写入失败时可重试，放弃后无法恢复未保存的录音。

可在项目根目录运行额外检查。第一项使用 Node 模拟取消、重试和分块写入失败。第二项需要 FFmpeg 和 ffprobe，使用实际安装包内的 WebKit 渲染 320 帧短片，再完整解码两条轨道。它会自动清理测试影片。

```sh
node --test mac/bridge.test.cjs
bash mac/verify-film.sh
```
