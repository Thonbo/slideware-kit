import SwiftUI
import WebKit

/**
 * Connect: hands-free sound pairing first, the code as a typed fallback, the
 * local relay as the advanced one. Opening a pairing link skips this screen.
 */
struct ConnectView: View {
    @ObservedObject var relay: RelayClient
    let active: Bool

    @StateObject private var listener = SoundListener()
    @StateObject private var scanner = QRScanner()
    /** The viewfinder's own switch. Off at launch: the camera is never on unasked. */
    @State private var scanOn = false
    @State private var code = ""
    @State private var showLocal = false
    @AppStorage("address") private var address = ""
    @AppStorage("pin") private var pin = ""
    @AppStorage("askedMic") private var askedMic = false
    @FocusState private var codeFocused: Bool

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                Text("Slideware Speaker")
                    .font(.system(size: 28, weight: .semibold)).foregroundColor(Palette.text)
                Text("In the deck, press Q. Hold the phone near the laptop and it pairs by sound on its own, or scan the QR, or type the code. Works on any network.")
                    .font(.system(size: 15)).foregroundColor(Palette.secondary).lineSpacing(3)
                    .padding(.top, 8)

                ListeningPill(state: listener.state, onEnable: enableMic).padding(.top, 20)

                QRViewfinder(scanner: scanner, on: $scanOn).padding(.top, 16)

                TextField("", text: $code, prompt: Text("Pairing code").foregroundColor(Palette.muted))
                    .font(.system(size: 28, design: .monospaced)).kerning(6)
                    .multilineTextAlignment(.center)
                    .textInputAutocapitalization(.characters).autocorrectionDisabled().keyboardType(.asciiCapable)
                    .submitLabel(.go)
                    .focused($codeFocused)
                    .onChange(of: code) { v in let n = RelayClient.normalizeCode(v); if n != v { code = n } }
                    .onSubmit { if code.count == 6 { pair(code) } }
                    .padding(.vertical, 14)
                    .background(RoundedRectangle(cornerRadius: 12).stroke(Palette.muted, lineWidth: 1))
                    .foregroundColor(Palette.text)
                    .padding(.top, 24)

                if relay.status == .failed, let error = relay.error {
                    Text(error).font(.system(size: 14)).foregroundColor(Palette.over).padding(.top, 12)
                }

                Button { pair(code) } label: {
                    Text("Pair").font(.system(size: 18, weight: .semibold)).frame(maxWidth: .infinity, minHeight: 56)
                        .foregroundColor(.white)
                        .background(RoundedRectangle(cornerRadius: 28).fill(code.count == 6 ? Palette.accent : Palette.raised))
                }
                .disabled(code.count != 6)
                .padding(.top, 20)

                Button { withAnimation { showLocal.toggle() } } label: {
                    Text(showLocal ? "Hide local relay" : "Same Wi-Fi? Use the local relay instead")
                        .font(.system(size: 14)).foregroundColor(Palette.muted).padding(.vertical, 8)
                }
                .padding(.top, 28)

                if showLocal { localRelay }
            }
            .frame(maxWidth: 420)
            .padding(24)
            .frame(maxWidth: .infinity)
        }
        .scrollDismissesKeyboard(.interactively)
        .background(Palette.bg.ignoresSafeArea())
        // The decoder's WebView must sit in the view tree to run; it is 1 pt and invisible.
        .background(WebViewHost(webView: listener.bridge.webView).frame(width: 1, height: 1).opacity(0))
        .onAppear {
            listener.onCode = { pair($0) }
            scanner.onLink = { link in
                scanOn = false
                listener.stop()
                relay.pair(link)
                Haptics.tick()
            }
            // Hands-free sound pairing needs the mic: ask once, on first launch.
            if listener.permission == .undetermined && !askedMic {
                askedMic = true
                listener.requestPermission { _ in syncListening() }
            } else {
                syncListening()
            }
        }
        .onDisappear { listener.stop(); scanner.stop() }
        .onChange(of: active) { _ in syncListening(); syncCamera() }
        .onChange(of: scanOn) { _ in syncCamera() }
    }

    private var localRelay: some View {
        VStack(spacing: 12) {
            field("Relay address (npm run relay prints it)", text: $address, keyboard: .URL)
            field("PIN (if the relay has one)", text: $pin, keyboard: .numberPad)
            Button { relay.connect(address: address, pin: pin) } label: {
                Text("Connect to local relay").font(.system(size: 16, weight: .medium))
                    .frame(maxWidth: .infinity, minHeight: 52)
                    .foregroundColor(address.isEmpty ? Palette.muted : Palette.text)
                    .overlay(RoundedRectangle(cornerRadius: 26).stroke(Palette.muted, lineWidth: 1))
            }
            .disabled(address.trimmingCharacters(in: .whitespaces).isEmpty)
        }
        .padding(.top, 8)
    }

    private func field(_ label: String, text: Binding<String>, keyboard: UIKeyboardType) -> some View {
        TextField("", text: text, prompt: Text(label).foregroundColor(Palette.muted))
            .keyboardType(keyboard).textInputAutocapitalization(.never).autocorrectionDisabled()
            .foregroundColor(Palette.text)
            .padding(14)
            .background(RoundedRectangle(cornerRadius: 12).stroke(Palette.muted, lineWidth: 1))
    }

    private func pair(_ c: String) {
        guard c.count == 6 else { return }
        codeFocused = false
        scanOn = false
        listener.stop()
        relay.pair(c)
        Haptics.tick()
    }

    private func enableMic() {
        if listener.permission == .denied {
            if let url = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(url) }
        } else {
            listener.requestPermission { _ in syncListening() }
        }
    }

    /** Camera only while its switch is on and the app is in front (released in the background). */
    private func syncCamera() {
        if scanOn && active { scanner.start() } else { scanner.stop() }
    }

    /** Listen whenever this screen is up and the app is in front. */
    private func syncListening() {
        if active { listener.start() } else { listener.stop() }
    }
}

/** The pulsing "Listening for the deck…" pill, or a button that asks for the microphone. */
private struct ListeningPill: View {
    let state: SoundListener.State
    let onEnable: () -> Void
    @State private var pulse = false

    var body: some View {
        let listening = state == .listening
        let needsMic = state == .needsPermission || state == .denied
        HStack(spacing: 10) {
            Circle().fill(dotColor).frame(width: 8, height: 8)
                .opacity(listening && pulse ? 0.35 : 1)
                .animation(listening ? .easeInOut(duration: 0.75).repeatForever(autoreverses: true) : .default, value: pulse)
            Text(label).font(.system(size: 14)).foregroundColor(needsMic ? Palette.text : Palette.secondary)
        }
        .padding(.horizontal, 14).padding(.vertical, 9)
        .background(Capsule().fill(Palette.raised))
        .onTapGesture { if needsMic { onEnable() } }
        .onAppear { pulse = true }
    }

    private var label: String {
        switch state {
        case .needsPermission: return "♪ Pair by sound — allow microphone"
        case .denied: return "♪ Pair by sound — allow microphone in Settings"
        case .error: return "Microphone unavailable"
        case .listening: return "♪ Listening for the deck…"
        case .starting, .off: return "♪ Starting…"
        }
    }

    private var dotColor: Color {
        switch state {
        case .error: return Palette.over
        case .listening: return Palette.accent
        default: return Palette.muted
        }
    }
}

struct WebViewHost: UIViewRepresentable {
    let webView: WKWebView
    func makeUIView(context: Context) -> WKWebView { webView.isOpaque = false; webView.backgroundColor = .clear; return webView }
    func updateUIView(_ uiView: WKWebView, context: Context) {}
}
