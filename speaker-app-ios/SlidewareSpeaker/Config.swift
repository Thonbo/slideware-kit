import Foundation

/**
 * Everything a fork of Slideware swaps out lives here, in one place.
 *
 * The pairing room runs on Supabase Realtime. Which Supabase project, the app
 * learns in this order:
 *
 *   1. the backend saved from the last pairing link that carried one
 *      (`slideware://pair?c=CODE&u=<supabase url>&k=<publishable key>`, the deck's QR);
 *   2. the build-time default below.
 *
 * Both strings are EMPTY here: the first QR scan sets the backend up, and sound
 * or typed pairing use it from then on. Fill them in to bake in your own default.
 *
 * The key is a Supabase *publishable* key. It is public by design (every deck
 * ships it to the browser); the 6-character code is the only key to a room.
 */
enum SlidewareConfig {
    /** Build-time default Supabase project URL (https). Empty = learn it from the first QR. */
    static let defaultSupabaseURL = ""
    /** Build-time default publishable (anon) key for that project. */
    static let defaultSupabaseKey = ""

    /**
     * Host that serves the decks. The deck's pairing QR may point at
     * https://<pairLinkHost>/pair/?c=<CODE>. Empty = accept only slideware:// links.
     */
    static let pairLinkHost = ""
    /** Custom URL scheme; must match CFBundleURLSchemes in Info.plist. */
    static let urlScheme = "slideware"
}

/** A Supabase project that hosts pairing rooms. */
struct Backend: Equatable {
    let url: String
    let key: String

    var realtimeSocketURL: String {
        let ws = url.replacingOccurrences(of: "https://", with: "wss://").replacingOccurrences(of: "http://", with: "ws://")
        let base = ws.hasSuffix("/") ? String(ws.dropLast()) : ws
        let k = key.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? key
        return "\(base)/realtime/v1/websocket?apikey=\(k)&vsn=1.0.0"
    }

    /** Only an http(s) URL with a host and a non-empty key counts. */
    static func make(url: String?, key: String?) -> Backend? {
        guard let u = url?.trimmingCharacters(in: .whitespaces), let k = key?.trimmingCharacters(in: .whitespaces),
              !k.isEmpty, let parsed = URL(string: u), parsed.scheme == "https" || parsed.scheme == "http", parsed.host != nil
        else { return nil }
        return Backend(url: u, key: k)
    }

    private static let urlKey = "backendURL", keyKey = "backendKey"

    /** The saved backend, else the build-time default, else nil (not set up yet). */
    static var current: Backend? {
        let d = UserDefaults.standard
        return make(url: d.string(forKey: urlKey), key: d.string(forKey: keyKey))
            ?? make(url: SlidewareConfig.defaultSupabaseURL, key: SlidewareConfig.defaultSupabaseKey)
    }

    func save() {
        UserDefaults.standard.set(url, forKey: Self.urlKey)
        UserDefaults.standard.set(key, forKey: Self.keyKey)
    }
}

/**
 * The deck's pairing links, from a QR scan, the camera app or Safari:
 *   https://<pairLinkHost>/pair/?c=K7QM2P
 *   slideware://pair?c=K7QM2P
 *   slideware://pair?c=K7QM2P&u=<supabase url>&k=<publishable key>
 */
struct PairLink: Equatable {
    let code: String
    let backend: Backend?

    static func parse(_ text: String) -> PairLink? {
        guard let url = URL(string: text.trimmingCharacters(in: .whitespacesAndNewlines)),
              let comps = URLComponents(url: url, resolvingAgainstBaseURL: false) else { return nil }
        let host = SlidewareConfig.pairLinkHost
        let isPair = (url.scheme == "https" && !host.isEmpty && url.host == host && url.path.hasPrefix("/pair"))
            || (url.scheme == SlidewareConfig.urlScheme && url.host == "pair")
        guard isPair else { return nil }
        let q = { (name: String) in comps.queryItems?.first(where: { $0.name == name })?.value }
        let code = RelayClient.normalizeCode(q("c") ?? "")
        guard code.count == 6 else { return nil }
        return PairLink(code: code, backend: Backend.make(url: q("u"), key: q("k")))
    }
}
