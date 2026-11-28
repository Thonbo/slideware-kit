import SwiftUI
import AVFoundation

/**
 * The connect screen's QR viewfinder: scans the deck's pairing QR on-device
 * (AVFoundation's QR metadata detection, no network) and pairs at once.
 *
 * The camera runs only while the viewfinder is switched on and the app is in
 * front; it is released when switched off, when a code is found, and when the
 * app goes to the background. Permission is asked the first time it is switched
 * on, never before. Video only: the microphone (sound pairing) keeps its own
 * audio session, untouched.
 */
final class QRScanner: NSObject, ObservableObject, AVCaptureMetadataOutputObjectsDelegate {
    enum State: Equatable { case off, starting, scanning, denied, unavailable, notAPairCode }
    @Published private(set) var state: State = .off

    let session = AVCaptureSession()
    var onLink: ((PairLink) -> Void)?

    private let queue = DispatchQueue(label: "slideware.qr")
    private var configured = false
    private var wanted = false

    func start() {
        wanted = true
        switch AVCaptureDevice.authorizationStatus(for: .video) {
        case .notDetermined:
            state = .starting
            AVCaptureDevice.requestAccess(for: .video) { ok in
                DispatchQueue.main.async {
                    guard self.wanted else { return }
                    if ok { self.run() } else { self.state = .denied }
                }
            }
        case .authorized: run()
        default: state = .denied
        }
    }

    func stop() {
        wanted = false
        if state != .denied && state != .unavailable { state = .off }
        queue.async { if self.session.isRunning { self.session.stopRunning() } }
    }

    private func run() {
        state = .starting
        queue.async {
            if !self.configured {
                guard self.configure() else { DispatchQueue.main.async { self.state = .unavailable }; return }
                self.configured = true
            }
            guard !self.session.isRunning else { return }
            self.session.startRunning()
            DispatchQueue.main.async {
                // Switched off (or backgrounded) while the camera was warming up.
                if self.wanted { self.state = .scanning } else { self.queue.async { self.session.stopRunning() } }
            }
        }
    }

    /** Back camera → QR metadata. Runs on the session queue. */
    private func configure() -> Bool {
        guard let camera = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: .back)
                ?? AVCaptureDevice.default(for: .video),
              let input = try? AVCaptureDeviceInput(device: camera) else { return false }
        session.beginConfiguration()
        defer { session.commitConfiguration() }
        session.automaticallyConfiguresApplicationAudioSession = false // leave the mic's session alone
        session.sessionPreset = .high
        guard session.canAddInput(input) else { return false }
        session.addInput(input)
        let output = AVCaptureMetadataOutput()
        guard session.canAddOutput(output) else { return false }
        session.addOutput(output)
        output.setMetadataObjectsDelegate(self, queue: .main)
        guard output.availableMetadataObjectTypes.contains(.qr) else { return false }
        output.metadataObjectTypes = [.qr]
        return true
    }

    func metadataOutput(_ output: AVCaptureMetadataOutput, didOutput objects: [AVMetadataObject], from connection: AVCaptureConnection) {
        guard wanted else { return }
        for case let qr as AVMetadataMachineReadableCodeObject in objects {
            guard let text = qr.stringValue else { continue }
            if let link = PairLink.parse(text) {
                stop()
                onLink?(link)
                return
            }
            state = .notAPairCode
        }
    }
}

/** Compact viewfinder card with its own on/off switch. */
struct QRViewfinder: View {
    @ObservedObject var scanner: QRScanner
    @Binding var on: Bool

    var body: some View {
        ZStack(alignment: .topTrailing) {
            Group {
                if on && (scanner.state == .scanning || scanner.state == .notAPairCode || scanner.state == .starting) {
                    CameraPreview(session: scanner.session)
                        .overlay(RoundedRectangle(cornerRadius: 14).stroke(Color.white.opacity(0.8), lineWidth: 2).padding(36))
                } else {
                    VStack(spacing: 8) {
                        Image(systemName: "qrcode.viewfinder").font(.system(size: 30)).foregroundColor(Palette.muted)
                        Text(message).font(.system(size: 14)).foregroundColor(Palette.secondary).multilineTextAlignment(.center)
                    }
                    .padding(.horizontal, 24)
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                    .contentShape(Rectangle())
                    .onTapGesture { if !on { on = true } }
                }
            }
            if on && scanner.state == .notAPairCode {
                Text("Not a Slideware pairing code").font(.system(size: 13)).foregroundColor(.white)
                    .padding(.horizontal, 10).padding(.vertical, 5).background(Capsule().fill(Color.black.opacity(0.6)))
                    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottom).padding(.bottom, 10)
            }
            Toggle("", isOn: $on).labelsHidden().tint(Palette.accent).padding(10)
                .accessibilityLabel("Scan the deck's QR with the camera")
        }
        .frame(height: 190)
        .background(Palette.surface)
        .clipShape(RoundedRectangle(cornerRadius: 16))
    }

    private var message: String {
        switch scanner.state {
        case .denied: return "Camera not allowed. Turn it on in Settings › Speaker."
        case .unavailable: return "No camera on this device."
        default: return on ? "Starting the camera…" : "Scan the deck's QR"
        }
    }
}

private struct CameraPreview: UIViewRepresentable {
    let session: AVCaptureSession

    final class PreviewView: UIView {
        override class var layerClass: AnyClass { AVCaptureVideoPreviewLayer.self }
        var preview: AVCaptureVideoPreviewLayer { layer as! AVCaptureVideoPreviewLayer }
    }

    func makeUIView(context: Context) -> PreviewView {
        let v = PreviewView()
        v.preview.session = session
        v.preview.videoGravity = .resizeAspectFill
        return v
    }

    func updateUIView(_ uiView: PreviewView, context: Context) {}
}
