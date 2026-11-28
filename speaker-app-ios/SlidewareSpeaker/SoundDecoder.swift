import Foundation
import WebKit
import AVFoundation

/**
 * Sound pairing decoder: the deck plays its pairing code as a ggwave chirp
 * (packages/slideware/src/engine/pair-sound.ts, `SLW:<CODE>`); this decodes it.
 *
 * Same split as the Android app: the app records the microphone natively and
 * feeds the samples to Resources/listen.html, which runs ggwave.js — the very
 * codec the deck plays with, compiled to WebAssembly — in a hidden WKWebView.
 * The page and the codec are byte-for-byte the Android app's assets, so both
 * phones decode exactly alike.
 *
 * listen.html talks to `window.Android.onCode/onStatus`; a user script maps that
 * name onto WebKit's message handlers, so the page itself is unchanged.
 */
final class GGWaveBridge: NSObject, WKScriptMessageHandler, WKNavigationDelegate {
    let webView: WKWebView
    var onCode: ((String) -> Void)?
    var onStatus: ((String) -> Void)?
    /** The decoder page; the bundled Resources/listen.html unless a test points elsewhere. */
    var pageURL: URL? = Bundle.main.url(forResource: "listen", withExtension: "html")
        ?? Bundle.main.url(forResource: "listen", withExtension: "html", subdirectory: "Resources")
    private var sampleRate: Double = 48_000
    private var loaded = false
    private var queued: [String] = []

    override init() {
        let config = WKWebViewConfiguration()
        let controller = WKUserContentController()
        controller.addUserScript(WKUserScript(source: """
            window.Android = {
              onCode: function (c) { window.webkit.messageHandlers.slw.postMessage({ code: String(c) }) },
              onStatus: function (s) { window.webkit.messageHandlers.slw.postMessage({ status: String(s) }) }
            };
            """, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        config.userContentController = controller
        webView = WKWebView(frame: CGRect(x: 0, y: 0, width: 1, height: 1), configuration: config)
        super.init()
        // Weak proxy: WKUserContentController retains its handlers.
        controller.add(WeakHandler(self), name: "slw")
        webView.navigationDelegate = self
    }

    /** Loads the decoder page; `rate` is the sample rate of what feed() will receive. */
    func start(sampleRate: Double) {
        self.sampleRate = sampleRate
        loaded = false
        guard let page = pageURL else {
            onStatus?("error: listen.html missing from the app bundle"); return
        }
        webView.loadFileURL(page, allowingReadAccessTo: page.deletingLastPathComponent())
    }

    func stop() {
        loaded = false
        queued.removeAll()
        webView.evaluateJavaScript("window.stopListening && window.stopListening()", completionHandler: nil)
        webView.stopLoading()
    }

    /** Mono float32 samples at the rate given to start(). Main thread. */
    func feed(_ samples: UnsafeBufferPointer<Float>) {
        let b64 = Data(buffer: samples).base64EncodedString()
        guard loaded else {
            queued.append(b64)
            if queued.count > 40 { queued.removeFirst() } // ~4 s of audio while the page boots
            return
        }
        webView.evaluateJavaScript("window.feed('\(b64)')", completionHandler: nil)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        webView.evaluateJavaScript("window.startNative(\(Int(sampleRate)))", completionHandler: nil)
        loaded = true
        queued.forEach { webView.evaluateJavaScript("window.feed('\($0)')", completionHandler: nil) }
        queued.removeAll()
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any] else { return }
        if let code = body["code"] as? String { onCode?(code) }
        if let status = body["status"] as? String { onStatus?(status) }
    }
}

private final class WeakHandler: NSObject, WKScriptMessageHandler {
    weak var target: WKScriptMessageHandler?
    init(_ target: WKScriptMessageHandler) { self.target = target }
    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
        target?.userContentController(c, didReceive: m)
    }
}

#if os(iOS)
/**
 * The connect screen's ear: microphone → GGWaveBridge, while the screen is up
 * and the app is in front. Mode `.measurement` turns off the voice processing
 * (AGC, noise suppression, filtering) that smears the chirp's tones — the iOS
 * counterpart of Android's UNPROCESSED source.
 */
final class SoundListener: ObservableObject {
    enum State: Equatable { case off, needsPermission, denied, starting, listening, error(String) }
    @Published private(set) var state: State = .off

    let bridge = GGWaveBridge()
    private let engine = AVAudioEngine()
    private var running = false
    var onCode: ((String) -> Void)?

    init() {
        bridge.onCode = { [weak self] code in
            self?.stop()
            self?.onCode?(code)
        }
        bridge.onStatus = { [weak self] s in
            guard let self, self.running else { return }
            if s == "listening" { self.state = .listening } else if s.hasPrefix("error") { self.state = .error(s) }
        }
    }

    var permission: AVAudioSession.RecordPermission { AVAudioSession.sharedInstance().recordPermission }

    func requestPermission(then: @escaping (Bool) -> Void) {
        AVAudioSession.sharedInstance().requestRecordPermission { ok in DispatchQueue.main.async { then(ok) } }
    }

    func start() {
        guard !running else { return }
        switch permission {
        case .undetermined: state = .needsPermission; return
        case .denied: state = .denied; return
        default: break
        }
        let session = AVAudioSession.sharedInstance()
        do {
            try session.setCategory(.record, mode: .measurement, options: [])
            try session.setPreferredSampleRate(48_000)
            try session.setActive(true)
        } catch {
            state = .error("Microphone unavailable"); return
        }
        let input = engine.inputNode
        let format = input.outputFormat(forBus: 0)
        guard format.sampleRate > 0, format.channelCount > 0 else { state = .error("No microphone"); return }
        // Mono float32 at the hardware rate; channel 0 is enough for a chirp.
        input.installTap(onBus: 0, bufferSize: 4096, format: format) { [weak self] buffer, _ in
            guard let ch = buffer.floatChannelData?[0] else { return }
            let copy = Array(UnsafeBufferPointer(start: ch, count: Int(buffer.frameLength)))
            DispatchQueue.main.async {
                guard let self, self.running else { return }
                copy.withUnsafeBufferPointer { self.bridge.feed($0) }
            }
        }
        do {
            engine.prepare()
            try engine.start()
        } catch {
            input.removeTap(onBus: 0)
            state = .error("Microphone unavailable"); return
        }
        running = true
        state = .starting
        bridge.start(sampleRate: format.sampleRate)
    }

    func stop() {
        guard running else { return }
        running = false
        engine.inputNode.removeTap(onBus: 0)
        engine.stop()
        bridge.stop()
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
        state = .off
    }
}
#endif
