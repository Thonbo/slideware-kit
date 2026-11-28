import Foundation

/** Epoch milliseconds, the unit the deck speaks in. */
func nowMs() -> Double { Date().timeIntervalSince1970 * 1000 }

/**
 * Mirrors DeckState in packages/slideware/src/engine/presenter-sync.ts.
 * displayIndex 0 is the cover.
 *
 * The talk timer is derived from timestamps, never counted. The laptop and the
 * phone have different clocks, so `clockOffset` (phone now − deck ts at receipt)
 * maps the deck's `runningSince` onto the phone's clock.
 */
struct DeckState: Equatable {
    let displayIndex: Int
    let total: Int
    let blanked: Bool
    let runningSince: Double?
    let banked: Double
    let clockOffset: Double

    var running: Bool { runningSince != nil }

    func elapsedMs(_ now: Double = nowMs()) -> Double {
        guard let since = runningSince else { return banked }
        return banked + max(0, now - (since + clockOffset))
    }

    static func from(_ o: [String: Any], receivedAt: Double) -> DeckState {
        let ts = num(o["ts"]) ?? receivedAt
        return DeckState(
            displayIndex: Int(num(o["displayIndex"]) ?? 0),
            total: Int(num(o["total"]) ?? 0),
            blanked: (o["blanked"] as? Bool) ?? false,
            runningSince: num(o["runningSince"]),
            banked: num(o["banked"]) ?? 0,
            clockOffset: receivedAt - ts
        )
    }
}

struct SlideInfo: Equatable, Identifiable {
    let index: Int
    let id: String
    let label: String
    let chapter: String?
    let notes: String
    let durationSec: Int?
}

struct DeckMeta: Equatable {
    let title: String
    let slides: [SlideInfo]

    func at(_ index: Int) -> SlideInfo? { slides.first { $0.index == index } }

    static func from(_ o: [String: Any]) -> DeckMeta {
        let arr = (o["slides"] as? [[String: Any]]) ?? []
        let slides = arr.map { s in
            SlideInfo(
                index: Int(num(s["index"]) ?? 0),
                id: (s["id"] as? String) ?? "",
                label: (s["label"] as? String) ?? "",
                chapter: (s["chapter"] as? String).flatMap { $0.isEmpty ? nil : $0 },
                notes: (s["notes"] as? String) ?? "",
                durationSec: num(s["duration"]).map { Int($0) }
            )
        }
        return DeckMeta(title: (o["title"] as? String) ?? "", slides: slides)
    }
}

/** JSON numbers arrive as NSNumber; null as NSNull. */
private func num(_ v: Any?) -> Double? {
    if let n = v as? NSNumber { return n.doubleValue }
    return nil
}

func formatElapsed(_ ms: Double) -> String {
    let total = Int(max(0, ms) / 1000)
    let h = total / 3600, m = (total % 3600) / 60, s = total % 60
    return h > 0 ? String(format: "%d:%02d:%02d", h, m, s) : String(format: "%02d:%02d", m, s)
}
