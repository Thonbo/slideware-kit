import SwiftUI
import UIKit
import AVFoundation
import MediaPlayer

/**
 * Hardware volume buttons as a clicker: down = next, up = back.
 *
 * iOS has no public API for the volume buttons (Android's onKeyDown has no
 * counterpart; AVCaptureEventInteraction only works for camera apps). So this
 * uses the long-standing workaround: keep an audio session active, watch its
 * `outputVolume`, read each change as a press, then put the volume back to the
 * middle so both buttons always have room to move. An MPVolumeView in the view
 * tree (VolumeHUDSuppressor) keeps the system volume HUD off the screen.
 *
 * Limits, all from iOS: foreground only (screen on, app open — the proximity
 * sensor turns the screen off in a pocket without leaving the app); a held
 * button repeats; the media volume reads 50 % while the speaker screen is up and
 * is restored when it closes. Fine for side-loading; App Review frowns on it.
 */
final class VolumeClicker: ObservableObject {
    var onNext: (() -> Void)?
    var onPrev: (() -> Void)?

    private var observation: NSKeyValueObservation?
    private var restoreTo: Float?
    private var settingUntil: Date = .distantPast
    private static let middle: Float = 0.5

    func start() {
        guard observation == nil else { return }
        let session = AVAudioSession.sharedInstance()
        // Ambient + mix: never interrupts anything else playing; enough to receive volume changes.
        try? session.setCategory(.ambient, mode: .default, options: [.mixWithOthers])
        try? session.setActive(true)
        restoreTo = session.outputVolume
        set(Self.middle)
        observation = session.observe(\.outputVolume, options: [.new]) { [weak self] _, change in
            guard let v = change.newValue else { return }
            DispatchQueue.main.async { self?.changed(to: v) }
        }
    }

    func stop() {
        observation?.invalidate()
        observation = nil
        if let v = restoreTo { set(v) }
        restoreTo = nil
    }

    private func changed(to v: Float) {
        if Date() < settingUntil, abs(v - Self.middle) < 0.02 { return } // our own reset echoing back
        if abs(v - Self.middle) < 0.01 { return }
        if v < Self.middle { onNext?() } else { onPrev?() }
        set(Self.middle)
    }

    private func set(_ v: Float) {
        settingUntil = Date().addingTimeInterval(0.4)
        VolumeHUDSuppressor.setVolume(v)
    }
}

/** A near-invisible MPVolumeView: hides the system volume HUD and lets us set the volume. */
struct VolumeHUDSuppressor: UIViewRepresentable {
    fileprivate static weak var shared: MPVolumeView?

    func makeUIView(context: Context) -> MPVolumeView {
        let v = MPVolumeView(frame: CGRect(x: 0, y: 0, width: 1, height: 1))
        v.alpha = 0.0001
        v.isUserInteractionEnabled = false
        VolumeHUDSuppressor.shared = v
        return v
    }

    func updateUIView(_ uiView: MPVolumeView, context: Context) {}

    static func setVolume(_ value: Float) {
        // The slider appears a moment after the view is in a window.
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.05) {
            guard let slider = shared?.subviews.compactMap({ $0 as? UISlider }).first else { return }
            slider.setValue(value, animated: false)
            slider.sendActions(for: .valueChanged)
        }
    }
}

/**
 * A Bluetooth presenter remote or keyboard paired to the iPhone: PageDown/PageUp,
 * arrows, space and Return, B or . for blank — the same keys the deck takes.
 */
struct KeyCatcher: UIViewControllerRepresentable {
    var onNext: () -> Void
    var onPrev: () -> Void
    var onBlank: () -> Void

    func makeUIViewController(context: Context) -> Controller { Controller() }
    func updateUIViewController(_ vc: Controller, context: Context) {
        vc.onNext = onNext; vc.onPrev = onPrev; vc.onBlank = onBlank
    }

    final class Controller: UIViewController {
        var onNext: () -> Void = {}
        var onPrev: () -> Void = {}
        var onBlank: () -> Void = {}

        override var canBecomeFirstResponder: Bool { true }
        override func viewDidAppear(_ animated: Bool) { super.viewDidAppear(animated); becomeFirstResponder() }

        override var keyCommands: [UIKeyCommand]? {
            let next = [UIKeyCommand.inputPageDown, UIKeyCommand.inputRightArrow, UIKeyCommand.inputDownArrow, " ", "\r"]
            let prev = [UIKeyCommand.inputPageUp, UIKeyCommand.inputLeftArrow, UIKeyCommand.inputUpArrow]
            func cmd(_ input: String, _ sel: Selector) -> UIKeyCommand {
                let c = UIKeyCommand(input: input, modifierFlags: [], action: sel)
                c.wantsPriorityOverSystemBehavior = true
                return c
            }
            return next.map { cmd($0, #selector(nextKey)) } + prev.map { cmd($0, #selector(prevKey)) }
                + ["b", "."].map { cmd($0, #selector(blankKey)) }
        }

        @objc private func nextKey() { onNext() }
        @objc private func prevKey() { onPrev() }
        @objc private func blankKey() { onBlank() }
    }
}

enum Haptics {
    private static let gen = UIImpactFeedbackGenerator(style: .light)
    static func tick() { gen.impactOccurred() }
}
