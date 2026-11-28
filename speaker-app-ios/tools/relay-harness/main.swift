import Foundation

/**
 * relay-harness — the iOS app's RelayClient (and its config and models), compiled
 * for macOS and driven over stdin, so the phone link can be tested against a real
 * deck without a phone or a Simulator. tools/test-ios-relay.mjs drives it.
 *
 *   stdin:  pair <CODE> · link <pairing URL> · forget-backend · next · prev · goto <n> · blank on|off · kill · leave · quit
 *   stdout: one JSON object per line: {ev:'status'|'state'|'meta'|'log', …}
 */
setvbuf(stdout, nil, _IOLBF, 0)

func emit(_ o: [String: Any]) {
    if let d = try? JSONSerialization.data(withJSONObject: o) { print(String(decoding: d, as: UTF8.self)) }
}

let relay = RelayClient(deviceId: UUID().uuidString.lowercased())
relay.logger = { emit(["ev": "log", "msg": $0]) }

var bag: [Any] = []
bag.append(relay.$error.sink { if let e = $0 { emit(["ev": "error", "msg": e]) } })
bag.append(relay.$status.removeDuplicates().sink { emit(["ev": "status", "status": "\($0)"]) })
bag.append(relay.$state.sink { s in
    guard let s else { return }
    emit(["ev": "state", "index": s.displayIndex, "total": s.total, "blanked": s.blanked, "running": s.running])
})
bag.append(relay.$meta.sink { m in
    guard let m else { return }
    emit(["ev": "meta", "title": m.title, "slides": m.slides.count, "notes0": m.slides.first?.notes.prefix(40) ?? ""])
})

var buffer = ""
FileHandle.standardInput.readabilityHandler = { h in
    let data = h.availableData
    if data.isEmpty { DispatchQueue.main.async { exit(0) } ; return }
    DispatchQueue.main.async {
        buffer += String(decoding: data, as: UTF8.self)
        while let nl = buffer.firstIndex(of: "\n") {
            let line = String(buffer[..<nl]).trimmingCharacters(in: .whitespaces)
            buffer = String(buffer[buffer.index(after: nl)...])
            let parts = line.split(separator: " ").map(String.init)
            switch parts.first {
            case "pair": relay.pair(parts.count > 1 ? parts[1] : "")
            case "link":
                if parts.count > 1, let link = PairLink.parse(parts[1]) {
                    emit(["ev": "link", "code": link.code, "backend": link.backend?.url ?? ""])
                    relay.pair(link)
                } else { emit(["ev": "link", "code": ""]) }
            case "forget-backend":
                UserDefaults.standard.removeObject(forKey: "backendURL"); UserDefaults.standard.removeObject(forKey: "backendKey")
            case "next": relay.next()
            case "prev": relay.prev()
            case "goto": relay.goTo(Int(parts.count > 1 ? parts[1] : "0") ?? 0)
            case "blank": relay.blank(parts.count > 1 && parts[1] == "on")
            case "kill": relay.simulateDeadSocket()
            case "leave": relay.disconnect()
            case "quit": exit(0)
            default: break
            }
        }
    }
}

RunLoop.main.run()
