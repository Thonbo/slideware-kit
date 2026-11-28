import Foundation
import Combine

/**
 * The phone's half of the presenter link — a port of the Android app's
 * RelayClient.kt, kept line for line so the two apps behave the same on stage.
 * Speaks the deck's own protocol (packages/slideware/src/engine/presenter-sync.ts):
 *
 *   in:  {kind:'state', state:DeckState} · {kind:'meta', meta:DeckMeta} · {kind:'ack', id}
 *   out: {kind:'hello'} · {kind:'ping'} · {kind:'command', id, command:{…}}
 *
 * over one of two transports:
 *
 *   Room   — the 6-character code the deck shows (Q). Both join the broadcast
 *            channel `realtime:slideware-pair-<CODE>` on Supabase Realtime
 *            (Phoenix v1 frames, event "msg"), so it works on any network.
 *   Local  — host:port of `npm run relay` on the laptop, same Wi-Fi. Fallback.
 *
 * The deck is the only writer of state; this client only sends commands, so the
 * phone and the projector can never disagree about which slide is up.
 *
 * Reliability (hardened on a real phone, see docs/lessons and the deck-ship skill):
 *  - every command carries an id; the deck acks every message and drops resent ids;
 *  - an unacked click is resent every 0.9 s and dropped after CLICK_TTL (5 s), never played late;
 *  - no ack for ACK_MS (4 s) → the deck cannot hear us even if we hear it → fresh socket;
 *  - no deck state for REJOIN_MS (8 s) → fresh socket (the hosted room sometimes says
 *    "joined" and then never routes broadcasts);
 *  - every socket has a generation; a replaced socket's late callbacks are ignored.
 *
 * Threading: everything runs on the main thread (socket callbacks are delivered on
 * the main queue, timers are main run-loop timers), like the UI that observes it.
 *
 * @param deviceId stable random id for this install, sent with every room message so
 *   the deck can lock the pairing room to this phone (first device to speak owns it).
 */
final class RelayClient: ObservableObject {
    enum Status { case idle, connecting, connected, noDeck, failed }

    enum Target: Equatable {
        case room(code: String)
        case local(address: String, pin: String)
        var isRoom: Bool { if case .room = self { return true } else { return false } }
    }

    static let STALE_MS: Double = 6000
    static let REJOIN_MS: Double = 8000
    /** No ack from the deck for this long → it cannot hear us: rejoin. */
    static let ACK_MS: Double = 4000
    /** A click not delivered within this is dropped, never played late. */
    static let CLICK_TTL_MS: Double = 5000
    /** The deck's code alphabet: no 0/O, 1/I/L. */
    static let CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"

    static func normalizeCode(_ raw: String) -> String {
        let up = raw.uppercased().replacingOccurrences(of: "0", with: "O").replacingOccurrences(of: "1", with: "I")
        return String(up.filter { CODE_ALPHABET.contains($0) }.prefix(6))
    }

    @Published private(set) var status: Status = .idle
    @Published private(set) var error: String?
    @Published private(set) var state: DeckState?
    @Published private(set) var meta: DeckMeta?
    /** What we are connected to, for the UI. */
    @Published private(set) var current: Target?

    /** Optional trace (the test harness prints it). */
    var logger: ((String) -> Void)?

    private let deviceId: String
    private var socket: Socket?
    private var target: Target?
    private var joined = false
    private var ref = 0
    private var generation = 0
    private var lastStateAt: Double = 0
    /** When the current socket was opened; silence is counted from here or the last state. */
    private var openedAt: Double = 0
    /** Phoenix: the join's ref, sent as join_ref on every later frame on the channel. */
    private var joinRef: String?
    private var pendingBeat: String?
    /** When we sent the oldest message the deck has not acknowledged yet (0 = none). */
    private var awaitingSince: Double = 0
    private struct Pending { let id: String; let cmd: [String: Any]; let at: Double; var sentAt: Double }
    private var pending: [Pending] = []
    private var cmdSeq = 0

    private var reconnectTimer: Timer?
    private var heartbeatTimer: Timer?
    private var watchdogTimer: Timer?
    private var resendTimer: Timer?

    init(deviceId: String) { self.deviceId = deviceId }

    // ─── Connect / disconnect ────────────────────────────────────────────────

    /** Pair with the 6-character code the deck shows (sound or typed), on the saved backend. */
    func pair(_ code: String) { start(.room(code: Self.normalizeCode(code))) }

    /** A pairing link (QR or URL). One that names a backend saves it for later pairings too. */
    func pair(_ link: PairLink) {
        link.backend?.save()
        pair(link.code)
    }

    /** `address` is host:port as the relay prints it, or a full ws:// URL. */
    func connect(address: String, pin: String) {
        start(.local(address: address.trimmingCharacters(in: .whitespaces), pin: pin.trimmingCharacters(in: .whitespaces)))
    }

    private func start(_ t: Target) {
        log("start \(t)")
        disconnect()
        target = t
        current = t
        error = nil
        state = nil
        meta = nil
        pending.removeAll()
        open()
        watchdogTimer = every(2.0) { [weak self] in self?.watchdogTick() }
        resendTimer = every(0.5) { [weak self] in self?.resendTick() }
    }

    func disconnect() {
        log("disconnect")
        generation += 1
        target = nil
        current = nil
        [reconnectTimer, heartbeatTimer, watchdogTimer, resendTimer].forEach { $0?.invalidate() }
        reconnectTimer = nil; heartbeatTimer = nil; watchdogTimer = nil; resendTimer = nil
        pending.removeAll()
        socket?.close()
        socket = nil
        joined = false
        status = .idle
    }

    /**
     * Back in front after the phone slept or the app was in the background: iOS
     * froze the socket, so do not wait for the watchdog — open a fresh one now.
     */
    func resume() {
        guard target != nil else { return }
        log("resume")
        open()
    }

    /** Test hook (tools/relay-harness): the socket dies silently, as on a dead network. */
    func simulateDeadSocket() { socket?.cancel() }

    private func open() {
        guard let t = target else { return }
        status = .connecting
        joined = false
        joinRef = nil
        pendingBeat = nil
        awaitingSince = 0
        openedAt = nowMs()
        generation += 1
        let gen = generation
        log("open gen=\(gen)")
        heartbeatTimer?.invalidate(); heartbeatTimer = nil
        socket?.cancel()
        socket = nil

        let urlString: String
        switch t {
        case .room:
            guard let backend = Backend.current else {
                error = "Scan the deck's pairing QR once: it tells the app which server to use."
                status = .failed
                target = nil
                return
            }
            urlString = backend.realtimeSocketURL
        case .local(let address, _): urlString = address.hasPrefix("ws") ? address : "ws://\(address)"
        }
        guard let url = URL(string: urlString), url.scheme == "ws" || url.scheme == "wss", url.host != nil else {
            error = "Not a valid address"
            status = .failed
            target = nil
            return
        }

        let ws = Socket(url: url)
        socket = ws
        ws.onOpen = { [weak self, weak ws] in
            guard let self, let ws else { return }
            guard gen == self.generation else { return ws.cancel() }
            self.onOpen(ws, t, gen)
        }
        ws.onText = { [weak self] text in
            guard let self, gen == self.generation else { return }
            self.onMessage(text, t)
        }
        ws.onClosed = { [weak self] code in
            guard let self else { return }
            self.log("closed gen=\(gen)/\(self.generation) code=\(code)")
            guard gen == self.generation else { return }
            if code == 4001 {
                self.error = "Wrong PIN"
                self.target = nil
            }
            self.retry()
        }
        ws.onFailure = { [weak self] message in
            guard let self else { return }
            self.log("failure gen=\(gen)/\(self.generation) \(message)")
            guard gen == self.generation else { return }
            self.error = message
            self.retry()
        }
        ws.start()
    }

    private func onOpen(_ ws: Socket, _ t: Target, _ gen: Int) {
        switch t {
        case .room:
            joinRef = phx(ws, topic(t), "phx_join", ["config": [
                "broadcast": ["self": false, "ack": false],
                "presence": ["key": ""],
                "private": false,
            ]])
            var n = 0
            heartbeatTimer?.invalidate()
            heartbeatTimer = every(5.0) { [weak self, weak ws] in
                guard let self, let ws, gen == self.generation else { return }
                // "Still here" to the deck every 5 s, so it can tell a quiet phone from a dead room.
                if self.joined { self.sendMessage(["kind": "ping"]) }
                n += 1
                if n % 5 == 0 {
                    // Phoenix heartbeat every 25 s; one still unanswered means a dead socket.
                    if self.pendingBeat != nil { ws.cancel(); self.retry(); return }
                    self.pendingBeat = self.phx(ws, "phoenix", "heartbeat", [:], onChannel: false)
                }
            }
        case .local(_, let pin):
            ws.send(json(["kind": "role", "role": "speaker", "pin": pin]))
            joined = true
            ws.send(json(["kind": "hello"]))
            status = .connected
        }
    }

    private func onMessage(_ text: String, _ t: Target) {
        guard t.isRoom else { return handle(text) }
        guard let frame = parse(text) else { return }
        let frameRef = frame["ref"] as? String
        let frameTopic = frame["topic"] as? String
        if frameTopic == "phoenix" && frameRef != nil && frameRef == pendingBeat { pendingBeat = nil; return }
        guard frameTopic == topic(t) else { return }
        switch frame["event"] as? String {
        case "phx_reply":
            guard frameRef != nil, frameRef == joinRef else { return }
            let ok = ((frame["payload"] as? [String: Any])?["status"] as? String) == "ok"
            if !ok {
                log("join refused \(text)"); socket?.cancel(); retry() // join refused: start again
            } else if !joined {
                log("joined \(topic(t))")
                joined = true
                status = .connected
                sendMessage(["kind": "hello"])
            }
        case "phx_error", "phx_close":
            // The server dropped the channel; the open socket alone is useless.
            log("channel \(frame["event"] ?? "")"); socket?.cancel(); retry()
        case "broadcast":
            if let inner = (frame["payload"] as? [String: Any])?["payload"] as? [String: Any] { handle(inner) }
        default: break
        }
    }

    private func retry() {
        heartbeatTimer?.invalidate(); heartbeatTimer = nil
        joined = false
        guard target != nil else {
            status = error != nil ? .failed : .idle
            return
        }
        status = .connecting
        reconnectTimer?.invalidate()
        reconnectTimer = Timer(timeInterval: 1.5, repeats: false) { [weak self] _ in self?.open() }
        RunLoop.main.add(reconnectTimer!, forMode: .common)
    }

    private var connectingTicks = 0

    /** Connected but no deck heartbeat for a while → say so, rather than show a frozen slide as live. */
    private func watchdogTick() {
        guard let t = target else { return }
        switch status {
        case .connected, .noDeck:
            connectingTicks = 0
            let now = nowMs()
            let unheard = t.isRoom && awaitingSince > 0 && now - awaitingSince > 2500
            let stale = now - lastStateAt > Self.STALE_MS || unheard
            status = stale ? .noDeck : .connected
            // In a room, a deck that reloaded (or opened after the phone) needs a nudge.
            if stale && t.isRoom { sendMessage(["kind": "hello"]) }
            // The hosted relay sometimes answers a join "ok" and then never routes
            // broadcasts (about 1 pairing in 15). Only a fresh connection gets out of it.
            if t.isRoom && now - max(lastStateAt, openedAt) > Self.REJOIN_MS { log("watchdog: no deck state, rejoin"); open() }
        case .connecting:
            // A socket that never opens, or a join nobody answers.
            connectingTicks += 1
            if connectingTicks >= 5 { connectingTicks = 0; open() }
        default:
            connectingTicks = 0
        }
    }

    /** Resends unacknowledged clicks; rejoins when the deck has stopped acknowledging us. */
    private func resendTick() {
        guard let t = target, t.isRoom, joined else { return }
        let now = nowMs()
        pending.removeAll { now - $0.at > Self.CLICK_TTL_MS }
        for i in pending.indices where now - pending[i].sentAt > 900 {
            pending[i].sentAt = now
            log("resend \(pending[i].id)")
            sendMessage(["kind": "command", "id": pending[i].id, "command": pending[i].cmd])
        }
        if awaitingSince > 0 && now - awaitingSince > Self.ACK_MS {
            log("deck has not acknowledged us for \(Int(now - awaitingSince)) ms: rejoin")
            open()
        }
    }

    private func handle(_ text: String) { if let msg = parse(text) { handle(msg) } }

    private func handle(_ msg: [String: Any]) {
        switch msg["kind"] as? String {
        case "ack":
            awaitingSince = 0
            if let id = msg["id"] as? String, !id.isEmpty { pending.removeAll { $0.id == id } }
        case "state":
            guard let s = msg["state"] as? [String: Any] else { return }
            if nowMs() - lastStateAt > 5000 { log("state after silence") }
            lastStateAt = nowMs()
            state = DeckState.from(s, receivedAt: lastStateAt)
            if status == .noDeck { status = .connected }
        case "meta":
            if let m = msg["meta"] as? [String: Any] { meta = DeckMeta.from(m) }
        default: break
        }
    }

    // ─── Commands ────────────────────────────────────────────────────────────

    func next() { command(["type": "next"]) }
    func prev() { command(["type": "prev"]) }
    func goTo(_ displayIndex: Int) { command(["type": "goto", "displayIndex": displayIndex]) }
    func blank(_ on: Bool) { command(["type": "blank", "on": on]) }
    func timer(_ action: String) { command(["type": "timer", "action": action]) }

    private func command(_ cmd: [String: Any]) {
        let now = nowMs()
        cmdSeq += 1
        let id = "\(deviceId.suffix(4))-\(Int(now) % 100000)-\(cmdSeq)"
        if target?.isRoom == true { pending.append(Pending(id: id, cmd: cmd, at: now, sentAt: now)) }
        sendMessage(["kind": "command", "id": id, "command": cmd])
    }

    private func sendMessage(_ msg: [String: Any]) {
        let kind = (msg["kind"] as? String) ?? ""
        guard let ws = socket else { return log("drop \(kind): no socket") }
        if kind != "ping" && kind != "hello" { log("send \(kind) \(msg["command"] ?? "") joined=\(joined) status=\(status)") }
        switch target {
        case .room?:
            guard joined else { return log("drop \(kind): not joined") }
            if awaitingSince == 0 { awaitingSince = nowMs() }
            var payload = msg
            payload["from"] = deviceId
            phx(ws, topic(target!), "broadcast", ["type": "broadcast", "event": "msg", "payload": payload])
        case .local?:
            ws.send(json(msg))
        case nil:
            break
        }
    }

    private func topic(_ t: Target) -> String {
        if case .room(let code) = t { return "realtime:slideware-pair-\(code)" }
        return ""
    }

    /** Sends a Phoenix frame and returns its ref. Channel frames carry the join's ref as join_ref. */
    @discardableResult
    private func phx(_ ws: Socket, _ topic: String, _ event: String, _ payload: [String: Any], onChannel: Bool = true) -> String {
        ref += 1
        let r = String(ref)
        let frame: [String: Any] = [
            "topic": topic, "event": event, "payload": payload, "ref": r,
            "join_ref": onChannel ? (joinRef ?? r) : NSNull(),
        ]
        ws.send(json(frame))
        return r
    }

    private func every(_ seconds: TimeInterval, _ body: @escaping () -> Void) -> Timer {
        let timer = Timer(timeInterval: seconds, repeats: true) { _ in body() }
        RunLoop.main.add(timer, forMode: .common)
        return timer
    }

    private func log(_ m: String) { logger?(m) }
}

// ─── JSON helpers ────────────────────────────────────────────────────────────

private func json(_ o: [String: Any]) -> String {
    guard let data = try? JSONSerialization.data(withJSONObject: o) else { return "{}" }
    return String(decoding: data, as: UTF8.self)
}

private func parse(_ text: String) -> [String: Any]? {
    guard let data = text.data(using: .utf8) else { return nil }
    return (try? JSONSerialization.jsonObject(with: data)) as? [String: Any]
}

// ─── One websocket ───────────────────────────────────────────────────────────

/**
 * A URLSessionWebSocketTask with OkHttp-like callbacks, all on the main queue.
 * Exactly one of onClosed / onFailure fires, once. Pings every 15 s (OkHttp's
 * pingInterval in the Android app): a missing pong fails the socket.
 */
final class Socket: NSObject, URLSessionWebSocketDelegate {
    var onOpen: (() -> Void)?
    var onText: ((String) -> Void)?
    var onClosed: ((Int) -> Void)?
    var onFailure: ((String) -> Void)?

    private var session: URLSession!
    private var task: URLSessionWebSocketTask!
    private var finished = false
    private var pingTimer: Timer?

    init(url: URL) {
        super.init()
        let config = URLSessionConfiguration.default
        config.timeoutIntervalForRequest = 8
        config.waitsForConnectivity = false
        session = URLSession(configuration: config, delegate: self, delegateQueue: .main)
        task = session.webSocketTask(with: url)
        task.maximumMessageSize = 4 * 1024 * 1024 // meta carries every slide's notes
    }

    func start() {
        task.resume()
        receive()
    }

    func send(_ text: String) {
        guard !finished else { return }
        task.send(.string(text)) { [weak self] err in
            guard let err else { return }
            DispatchQueue.main.async { self?.fail(err.localizedDescription) }
        }
    }

    /** Clean close: no callback (the owner already moved on). */
    func close() {
        finished = true
        teardown(code: .normalClosure)
    }

    /** Abort: no callback. */
    func cancel() {
        finished = true
        teardown(code: .goingAway)
    }

    private func teardown(code: URLSessionWebSocketTask.CloseCode) {
        pingTimer?.invalidate(); pingTimer = nil
        task.cancel(with: code, reason: nil)
        session.invalidateAndCancel()
    }

    private func receive() {
        task.receive { [weak self] result in
            guard let self, !self.finished else { return }
            switch result {
            case .success(.string(let text)): self.onText?(text); self.receive()
            case .success(.data(let data)): self.onText?(String(decoding: data, as: UTF8.self)); self.receive()
            case .success: self.receive()
            case .failure(let err):
                if let code = self.closeCodeIfClosed() { self.closed(code) } else { self.fail(err.localizedDescription) }
            }
        }
    }

    private func closeCodeIfClosed() -> Int? {
        task.closeCode == .invalid ? nil : task.closeCode.rawValue
    }

    private func fail(_ message: String) {
        guard !finished else { return }
        finished = true
        teardown(code: .abnormalClosure)
        onFailure?(message)
    }

    private func closed(_ code: Int) {
        guard !finished else { return }
        finished = true
        teardown(code: .normalClosure)
        onClosed?(code)
    }

    // URLSessionWebSocketDelegate — delivered on the main queue.
    func urlSession(_ session: URLSession, webSocketTask: URLSessionWebSocketTask, didOpenWithProtocol protocol: String?) {
        guard !finished else { return }
        let t = Timer(timeInterval: 15, repeats: true) { [weak self] _ in
            self?.task.sendPing { err in
                guard let err else { return }
                DispatchQueue.main.async { self?.fail("ping: \(err.localizedDescription)") }
            }
        }
        RunLoop.main.add(t, forMode: .common)
        pingTimer = t
        onOpen?()
    }

    func urlSession(_ session: URLSession, webSocketTask: URLSessionWebSocketTask,
                    didCloseWith closeCode: URLSessionWebSocketTask.CloseCode, reason: Data?) {
        closed(closeCode.rawValue)
    }

    func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
        if let error { fail(error.localizedDescription) } else if let code = closeCodeIfClosed() { closed(code) }
    }
}
