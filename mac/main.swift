import AppKit
import UniformTypeIdentifiers
import WebKit

let filmTest = CommandLine.arguments.contains("--film-test")
let testing = filmTest || CommandLine.arguments.contains("--self-test")
let fm = FileManager.default
let testFile = fm.temporaryDirectory.appendingPathComponent(UUID().uuidString)

func done(_ success: Bool, _ detail: String) -> Never {
  try? fm.removeItem(at: testFile)
  print(detail)
  exit(success ? 0 : 1)
}

final class Transfer {
  let target: URL, folder: URL, temp: URL, handle: FileHandle, size: Int
  var written = 0
  init(_ url: URL, _ bytes: Int) throws {
    target = url
    size = bytes
    folder = try fm.url(
      for: .itemReplacementDirectory, in: .userDomainMask, appropriateFor: url, create: true)
    temp = folder.appendingPathComponent("export")
    try Data().write(to: temp)
    handle = try FileHandle(forWritingTo: temp)
  }
  deinit {
    try? handle.close()
    try? fm.removeItem(at: folder)
  }
  func finish() throws {
    guard written == size else { throw CocoaError(.fileWriteUnknown) }
    try handle.synchronize()
    try handle.close()
    if fm.fileExists(atPath: target.path) {
      _ = try fm.replaceItemAt(target, withItemAt: temp)
    } else {
      try fm.moveItem(at: temp, to: target)
    }
  }
}

final class Studio: NSObject, NSApplicationDelegate, NSWindowDelegate, WKNavigationDelegate,
  WKUIDelegate, WKScriptMessageHandlerWithReply
{
  var window: NSWindow!
  var web: WKWebView!
  var transfer: Transfer?
  var closing = false
  let page = Bundle.main.url(forResource: "潮刻", withExtension: "html")!

  func applicationDidFinishLaunching(_ note: Notification) {
    let config = WKWebViewConfiguration()
    config.mediaTypesRequiringUserActionForPlayback = []
    if testing { config.websiteDataStore = .nonPersistent() }
    config.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "press")
    let js = try! String(
      contentsOf: Bundle.main.url(forResource: "bridge", withExtension: "js")!, encoding: .utf8)
    config.userContentController.addUserScript(
      WKUserScript(source: js, injectionTime: .atDocumentStart, forMainFrameOnly: true))
    let screen = NSScreen.main?.visibleFrame.size ?? NSSize(width: 1280, height: 900)
    window = NSWindow(
      contentRect: NSRect(
        x: 0, y: 0, width: min(1280, screen.width * 0.94),
        height: min(910, screen.height * 0.94 - 28)),
      styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false
    )
    window.title = "潮刻 · 小岞岛音乐工坊"
    window.isReleasedWhenClosed = false
    window.minSize = NSSize(width: 390, height: 460)
    window.delegate = self
    web = WKWebView(frame: window.contentView!.bounds, configuration: config)
    web.navigationDelegate = self
    web.uiDelegate = self
    window.contentView = web
    menus()
    if testing {
      DispatchQueue.main.asyncAfter(deadline: .now() + (filmTest ? 300 : 60)) {
        done(false, "Timeout")
      }
    } else {
      window.center()
      window.setFrameAutosaveName("TidePress")
      window.makeKeyAndOrderFront(nil)
      NSApp.activate(ignoringOtherApps: true)
    }
    web.loadFileURL(page, allowingReadAccessTo: page)
  }

  func menus() {
    let bar = NSMenu()
    func group(_ name: String) -> NSMenu {
      let item = bar.addItem(withTitle: name, action: nil, keyEquivalent: "")
      let m = NSMenu(title: name)
      item.submenu = m
      return m
    }
    func command(_ m: NSMenu, _ title: String, _ key: String, _ name: String) {
      let item = m.addItem(withTitle: title, action: #selector(runCommand(_:)), keyEquivalent: key)
      item.representedObject = name
      item.target = self
    }
    let app = group("潮刻")
    app.addItem(
      withTitle: "关于潮刻", action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)),
      keyEquivalent: "")
    app.addItem(.separator())
    app.addItem(withTitle: "隐藏潮刻", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
    app.addItem(
      withTitle: "退出潮刻", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
    let file = group("作品")
    command(file, "导入明信片或工程…", "o", "import")
    command(file, "曲册", "b", "book")
    command(file, "导出…", "s", "export")
    file.addItem(.separator())
    file.addItem(
      withTitle: "关闭窗口", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
    let edit = group("编辑")
    for (title, name, key) in [
      ("撤销", "undo:", "z"), ("重做", "redo:", "Z"), ("剪切", "cut:", "x"), ("复制", "copy:", "c"),
      ("粘贴", "paste:", "v"), ("全选", "selectAll:", "a"),
    ] {
      if name == "undo:" || name == "redo:" {
        command(edit, title, key, String(name.dropLast()))
      } else {
        edit.addItem(withTitle: title, action: NSSelectorFromString(name), keyEquivalent: key)
      }
    }
    let play = group("演奏")
    command(play, "写一句成曲", "n", "compose")
    command(play, "播放或暂停", "p", "play")
    command(play, "回到开头", "0", "reset")
    command(play, "录音或停止", "r", "record")
    command(play, "逐拍精修", "e", "keys")
    command(play, "画路线", "l", "route")
    command(play, "合奏挑战", "j", "ensemble")
    command(play, "听《走到灯亮》", "k", "featured")
    command(play, "演奏设置", ",", "settings")
    command(play, "沉浸模式", "i", "focus")
    let win = group("窗口")
    win.addItem(
      withTitle: "最小化", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
    win.addItem(
      withTitle: "切换全屏", action: #selector(NSWindow.toggleFullScreen(_:)), keyEquivalent: "f"
    ).keyEquivalentModifierMask = [.command, .control]
    NSApp.windowsMenu = win
    let help = group("帮助")
    command(help, "怎样演奏潮刻", "?", "help")
    NSApp.mainMenu = bar
  }
  @objc func runCommand(_ item: NSMenuItem) {
    guard let name = item.representedObject as? String else { return }
    guard window.attachedSheet == nil else {
      NSSound.beep()
      return
    }
    web.callAsyncJavaScript(
      "return TideDesktop.command(name)", arguments: ["name": name], in: nil, in: .page
    ) { result in
      guard case .success(let value) = result, (value as? Bool) == true else {
        NSSound.beep()
        return
      }
      if name == "import" { self.openDocument() }
    }
  }
  func openDocument() {
    choose { urls in
      guard let url = urls?.first else { return }
      do {
        guard (try url.resourceValues(forKeys: [.fileSizeKey]).fileSize ?? Int.max) <= 32_000_000
        else { throw CocoaError(.fileReadTooLarge) }
        let data = try Data(contentsOf: url).base64EncodedString()
        self.web.callAsyncJavaScript(
          """
          if (!TideDesktop.command('import')) throw Error('请先完成当前编辑，再重新导入。')
          const dt=new DataTransfer()
          dt.items.add(new File([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],name))
          document.ondrop({preventDefault(){},dataTransfer:dt})
          """, arguments: ["data": data, "name": url.lastPathComponent], in: nil, in: .page
        ) { result in
          if case .failure(let error) = result { NSAlert(error: error).runModal() }
        }
      } catch { NSAlert(error: error).runModal() }
    }
  }
  func choose(_ callback: @escaping ([URL]?) -> Void) {
    let panel = NSOpenPanel()
    panel.allowedContentTypes = [.png, .jpeg, .webP, .json, .audio]
    panel.beginSheetModal(for: window) { callback($0 == .OK ? panel.urls : nil) }
  }
  func webView(
    _ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters,
    initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void
  ) { choose(completionHandler) }
  func webView(
    _ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String,
    initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void
  ) {
    if testing { done(false, message) }
    let a = NSAlert()
    a.messageText = message
    a.beginSheetModal(for: window) { _ in completionHandler() }
  }
  func webView(
    _ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
    initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void
  ) {
    let a = NSAlert()
    a.messageText = message
    a.addButton(withTitle: "确定")
    a.addButton(withTitle: "取消")
    a.beginSheetModal(for: window) { completionHandler($0 == .alertFirstButtonReturn) }
  }
  func webView(
    _ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
    decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
  ) {
    let u = action.request.url
    if u?.standardizedFileURL == page.standardizedFileURL && action.targetFrame?.isMainFrame == true
    {
      decisionHandler(.allow)
      return
    }
    if action.navigationType == .linkActivated, let u = u, u.scheme == "https" {
      NSWorkspace.shared.open(u)
    }
    decisionHandler(.cancel)
  }
  func userContentController(
    _ controller: WKUserContentController, didReceive message: WKScriptMessage,
    replyHandler reply: @escaping (Any?, String?) -> Void
  ) {
    guard message.frameInfo.isMainFrame, let m = message.body as? [String: Any] else {
      reply(nil, "无效请求")
      return
    }
    do {
      switch m["op"] as? String {
      case "begin":
        guard transfer == nil, let size = m["size"] as? Int, size >= 0,
          let name = m["name"] as? String
        else { throw CocoaError(.fileWriteUnknown) }
        let begin: (URL?) -> Void = { url in
          guard let url = url else {
            reply(false, nil)
            return
          }
          do {
            self.transfer = try Transfer(url, size)
            reply(true, nil)
          } catch { reply(nil, error.localizedDescription) }
        }
        if testing {
          begin(testFile)
          return
        }
        window.subtitle = "正在保存…"
        let panel = NSSavePanel()
        panel.nameFieldStringValue = (name as NSString).lastPathComponent
        panel.canCreateDirectories = true
        panel.isExtensionHidden = false
        panel.beginSheetModal(for: window) { begin($0 == .OK ? panel.url : nil) }
        return
      case "write":
        guard let t = transfer, let s = m["data"] as? String, let data = Data(base64Encoded: s),
          data.count <= 393216, t.written + data.count <= t.size
        else { throw CocoaError(.fileWriteUnknown) }
        try t.handle.write(contentsOf: data)
        t.written += data.count
      case "finish":
        guard let t = transfer else { throw CocoaError(.fileWriteUnknown) }
        try t.finish()
        window.subtitle = "已保存 · " + t.target.lastPathComponent
        transfer = nil
      case "cancel": window.subtitle = "已取消本次保存，未写入文件"
      case "abort":
        transfer = nil
        window.subtitle = "本次导出未保存"
      default: throw CocoaError(.fileWriteUnknown)
      }
      reply(true, nil)
    } catch {
      transfer = nil
      reply(nil, error.localizedDescription)
    }
  }
  func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
  func windowShouldClose(_ sender: NSWindow) -> Bool {
    NSApp.terminate(nil)
    return false
  }
  func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
    if closing { return .terminateCancel }
    // Never nest a second sheet over the save/open panel or a confirmation.
    if window.attachedSheet != nil {
      NSSound.beep()
      return .terminateCancel
    }
    closing = true
    web.evaluateJavaScript(
      "window.TideDesktop?.needsConfirmation() ?? true"
    ) { v, error in
      if self.window.attachedSheet != nil {
        self.closing = false
        sender.reply(toApplicationShouldTerminate: false)
        return
      }
      var ok = true
      if error != nil || (v as? Bool) == true || self.transfer != nil {
        let a = NSAlert()
        a.messageText = "退出潮刻？尚未应用的编辑、录音或正在导出的文件可能丢失。"
        a.addButton(withTitle: "继续使用")
        a.addButton(withTitle: "退出")
        ok = a.runModal() == .alertSecondButtonReturn
      }
      self.closing = false
      sender.reply(toApplicationShouldTerminate: ok)
    }
    return .terminateLater
  }
  func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
    guard testing else { return }
    if filmTest {
      guard isatty(STDOUT_FILENO) == 0 else {
        done(false, "Redirect --film-test output to an MP4 file.")
      }
      webView.callAsyncJavaScript(
        """
        const song=Tide.current()
        song.bpm=144
        const blob=await Film.render(song,false,()=>{},new AbortController().signal)
        const a=document.createElement('a')
        a.href=URL.createObjectURL(blob)
        a.download='test.mp4'
        if (!await a.click()) throw Error('Could not save test movie')
        return blob.size
        """, arguments: [:], in: nil, in: .page
      ) { result in
        switch result {
        case .failure(let error): done(false, "\(error as NSError)")
        case .success(let bytes):
          guard let data = try? Data(contentsOf: testFile), data.count == (bytes as? Int) else {
            done(false, "Incomplete movie")
          }
          try? fm.removeItem(at: testFile)
          FileHandle.standardOutput.write(data)
          exit(0)
        }
      }
      return
    }
    webView.callAsyncJavaScript(
      """
      if(!document.querySelector('#title').textContent)throw Error('startup')
      const song=Tide.current()
      song.title='离线导入自检'
      const dt=new DataTransfer()
      dt.items.add(new File([Card.pack(song)],'test.json'))
      document.ondrop({preventDefault(){},dataTransfer:dt})
      for(let i=0;i<40 && document.querySelector('#title').textContent!==song.title;i++)await new Promise(r=>setTimeout(r,25))
      if(document.querySelector('#title').textContent!==song.title)throw Error('drop import')
      if(Card.parse(localStorage.getItem('tidepress.v1')).title!==song.title)throw Error('storage')
      const original=JSON.stringify(Tide.current())
      if(!TideDesktop.command('keys'))throw Error('cannot open editor')
      document.querySelector('[data-ky=up]').click()
      if(!TideDesktop.needsConfirmation() || TideDesktop.command('import') || TideDesktop.command('export'))throw Error('modal guard')
      if(!TideDesktop.command('undo') || !TideDesktop.command('redo'))throw Error('editor history')
      if(!document.querySelector('#keys-editor[open]') || JSON.stringify(Tide.current())!==original)throw Error('editor escaped')
      document.querySelector('[data-ky=cancel]').click()
      if(TideDesktop.needsConfirmation())throw Error('unexpected quit guard')
      // Feed only the capture bus. The test must remain silent on the speakers.
      const bus=await Sound.tap()
      const tone=bus.context.createOscillator()
      tone.connect(bus);tone.start()
      const take=new Promise((resolve,reject)=>{
          Live(resolve).then(stop=>setTimeout(stop,350)).catch(reject)
      })
      const blob=await take
      tone.stop()
      if(blob.size<=44 || !new Uint8Array(await blob.arrayBuffer(),44).some(x=>x))throw Error('silent recording')
      const a=document.createElement('a')
      a.href=URL.createObjectURL(new Blob([blob,new Uint8Array(900000)]))
      a.download='test.wav';const writing=a.click()
      if(!TideDesktop.needsConfirmation())throw Error('missing export guard')
      if(!await writing || TideDesktop.needsConfirmation())throw Error('export did not settle')
      const video=!!window.VideoEncoder && (await VideoEncoder.isConfigSupported({codec:'avc1.42001f',width:1280,height:720,framerate:24,bitrate:5200000,latencyMode:'realtime',avc:{format:'avc'}})).supported
      const audio=!!window.AudioEncoder && (await AudioEncoder.isConfigSupported({codec:'mp4a.40.2',sampleRate:44100,numberOfChannels:2,bitrate:192000})).supported
      return 'WKWebView / localStorage / JSON drop / modal guards / AudioWorklet '+blob.size+' bytes / H264 '+video+' / AAC '+audio
      """, arguments: [:], in: nil, in: .page
    ) { result in
      switch result {
      case .success(let value):
        guard let d = try? Data(contentsOf: testFile), d.count > 900044,
          d.prefix(4) == Data("RIFF".utf8)
        else { done(false, "Missing export") }
        done(true, "\(value) / chunked export OK")
      case .failure(let error): done(false, "\(error as NSError)")
      }
    }
  }
}
let app = NSApplication.shared
let studio = Studio()
app.setActivationPolicy(testing ? .prohibited : .regular)
app.delegate = studio
app.run()
