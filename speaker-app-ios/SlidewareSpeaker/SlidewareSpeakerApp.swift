import SwiftUI
import UIKit

/**
 * One window, two screens: Connect → Speaker. The speaker screen shows whenever
 * we are connected to something, so a pairing link jumps straight to it.
 */
@main
struct SlidewareSpeakerApp: App {
    @StateObject private var relay = RelayClient(deviceId: SlidewareSpeakerApp.deviceId())
    @Environment(\.scenePhase) private var scenePhase

    var body: some Scene {
        WindowGroup {
            RootView(relay: relay, active: scenePhase == .active)
                .preferredColorScheme(.dark)
                .onOpenURL { handlePairLink($0) }
                .onContinueUserActivity(NSUserActivityTypeBrowsingWeb) { a in if let u = a.webpageURL { handlePairLink(u) } }
                .onChange(of: scenePhase) { phase in
                    // iOS froze the socket while we were away; reopen at once.
                    if phase == .active { relay.resume() }
                }
        }
    }

    /** Every pairing link (QR, camera app, Safari's /pair page) goes through PairLink. */
    private func handlePairLink(_ url: URL) {
        guard let link = PairLink.parse(url.absoluteString) else { return }
        relay.pair(link)
        Haptics.tick()
    }

    /** Random per install, never derived from the hardware: only lets a deck tell its own phone apart. */
    static func deviceId() -> String {
        let d = UserDefaults.standard
        if let id = d.string(forKey: "deviceId") { return id }
        let id = UUID().uuidString.lowercased()
        d.set(id, forKey: "deviceId")
        return id
    }
}

struct RootView: View {
    @ObservedObject var relay: RelayClient
    /** App in front: sound pairing only listens then (mic off in background, always). */
    let active: Bool

    var body: some View {
        Group {
            if relay.current == nil {
                ConnectView(relay: relay, active: active)
            } else {
                SpeakerView(relay: relay, onLeave: { relay.disconnect() })
            }
        }
        .onChange(of: relay.current != nil) { live in setPresenting(live) }
    }

    /**
     * While paired: the screen never sleeps, and the proximity sensor turns it off
     * in a pocket (like during a call) — no stray taps, and the app stays in front.
     */
    private func setPresenting(_ on: Bool) {
        UIApplication.shared.isIdleTimerDisabled = on
        UIDevice.current.isProximityMonitoringEnabled = on
    }
}
