package com.thonbo.slideware.speaker

import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import org.json.JSONObject
import android.util.Log
import java.util.concurrent.TimeUnit

/**
 * The phone's half of the presenter link. Speaks the deck's own protocol
 * (packages/slideware/src/engine/presenter-sync.ts):
 *
 *   in:  {kind:'state', state:DeckState} · {kind:'meta', meta:DeckMeta}
 *   out: {kind:'hello'} · {kind:'command', command:{…}} · {kind:'pointer', …} (air pointer stream)
 *
 * over one of two transports, chosen by how the user connects:
 *
 *   Room   — a pairing code shown by the deck (Q). Both join the broadcast
 *            channel `slideware-pair-<CODE>` on Supabase Realtime, so it
 *            works on any network (venue Wi-Fi, 4G). The default.
 *   Local  — host:port of `npm run relay` on the laptop, same Wi-Fi. Fallback.
 *
 * The deck is the only writer of state — this client only sends commands, so
 * the phone and the projector can never disagree about which slide is up.
 * Reconnects forever with a short back-off: network blips mid-talk are normal.
 */
/**
 * @param deviceId stable random id for this install; sent with every room message so the
 *   deck can lock the pairing room to this phone (first device to speak owns it).
 */
class RelayClient(private val deviceId: String) {
    enum class Status { Idle, Connecting, Connected, NoDeck, Failed }

    sealed class Target {
        data class Room(val code: String) : Target()
        data class Local(val address: String, val pin: String) : Target()
    }

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val http = OkHttpClient.Builder()
        .pingInterval(15, TimeUnit.SECONDS)
        .connectTimeout(8, TimeUnit.SECONDS)
        .build()

    private var socket: WebSocket? = null
    private var reconnectJob: Job? = null
    private var heartbeatJob: Job? = null
    private var watchdogJob: Job? = null
    private var target: Target? = null
    private var joined = false
    private var ref = 0
    /**
     * Bumped for every socket we open. A socket's callbacks only act while it is
     * still the current one. Without this, a replaced socket's late onClosed /
     * onFailure was taken for the NEW connection dropping and triggered a
     * reconnect, which closed that socket, whose callback triggered another
     * reconnect: a loop of short-lived joins. Deck → phone looked fine (each join
     * gets state), but phone → deck commands fell into the gaps.
     */
    @Volatile private var generation = 0
    private var lastStateAt = 0L
    /** When the current socket was opened; silence is counted from here or the last state. */
    private var openedAt = 0L
    /** Phoenix: the join's ref, sent as join_ref on every later frame on the channel. */
    @Volatile private var joinRef: String? = null
    @Volatile private var pendingBeat: String? = null
    /**
     * The deck acknowledges every message from us (ack). awaitingSince is when we sent
     * the oldest message still unacknowledged: 4 s without an ack means the deck cannot
     * hear us, even if we can hear it, so rejoin. Clicks wait in `pending` until acked
     * and are resent (the deck drops duplicates by id); a click older than 5 s is
     * dropped rather than landing late.
     */
    @Volatile private var awaitingSince = 0L
    private data class Pending(val id: String, val cmd: JSONObject, val at: Long, var sentAt: Long)
    private val pending = java.util.concurrent.CopyOnWriteArrayList<Pending>()
    private var resendJob: Job? = null
    private var cmdSeq = 0

    /**
     * The direct link (DirectPeer), when the deck's QR offered one. It runs alongside
     * the room: words go out on both and the deck drops the duplicate by id; the air
     * pointer goes direct only. If it dies, the room carries on by itself.
     */
    @Volatile private var direct: DirectPeer? = null
    private val directOpen get() = direct?.isOpen == true

    fun attachDirect(peer: DirectPeer) {
        direct = peer
        peer.onMessage = { handle(it) }
        peer.onPhase = { phase -> sendMessage(JSONObject().put("kind", "direct").put("phase", phase)) }
        // With the room up, the answer goes back through it and no second QR is needed.
        // Only if the link has not opened 4 s later does the phone show its code for the webcam.
        peer.onAnswerReady = { token ->
            scope.launch {
                // The room joins at about the same moment the answer is ready: give it 3 s —
                // unless the phone has no internet at all, then the code goes up at once.
                var waited = 0
                val online = peer.hasInternet()
                if (!online) log("direct: no internet, showing the code at once")
                while (online && target is Target.Room && !joined && waited < 3000) { delay(100); waited += 100 }
                if (target is Target.Room && joined) {
                    log("direct: answer sent through the room")
                    sendMessage(JSONObject().put("kind", "direct").put("answer", token))
                    delay(4000)
                    if (!directOpen && !peer.roomOnly) peer.showAnswer(token)
                } else if (!peer.roomOnly) peer.showAnswer(token)
            }
        }
        peer.onOpenChanged = { open ->
            log("direct ${if (open) "open" else "closed"}")
            if (open) {
                if (target != null) status.value = Status.Connected
                sendMessage(JSONObject().put("kind", "hello"))
            } else if (target is Target.Room) {
                open() // make sure the room is fresh to carry on alone
            }
        }
    }

    val status = MutableStateFlow(Status.Idle)
    val error = MutableStateFlow<String?>(null)
    private val _state = MutableStateFlow<DeckState?>(null)
    val state: StateFlow<DeckState?> = _state
    private val _meta = MutableStateFlow<DeckMeta?>(null)
    val meta: StateFlow<DeckMeta?> = _meta
    /** What we are connected to, for the UI ("Paired · K7Q M2P"). */
    val current = MutableStateFlow<Target?>(null)
    /**
     * Confirmed both ways: the deck's state reached us AND the deck acknowledged us (on the
     * local relay, which never acknowledges, state alone). The app only enters the speaker view
     * once this is true, so it never shows notes for a link that cannot click. Reset on every
     * new pairing; a drop mid-talk does not reset it (the speaker view stays, showing the status).
     */
    private val _linked = MutableStateFlow(false)
    val linked: StateFlow<Boolean> = _linked
    @Volatile private var heardState = false
    @Volatile private var heardAck = false
    private fun checkLinked() {
        if (_linked.value) return
        if (heardState && (heardAck || target is Target.Local)) { log("linked both ways"); _linked.value = true }
    }

    /** Pair with the 6-character code the deck shows. */
    fun pair(code: String) = start(Target.Room(normalizeCode(code)))

    /** `address` is host:port as the relay prints it, or a full ws:// URL. */
    fun connect(address: String, pin: String) = start(Target.Local(address.trim(), pin.trim()))

    private fun start(t: Target) {
        log("start $t")
        disconnect()
        target = t
        current.value = t
        _linked.value = false
        heardState = false
        heardAck = false
        error.value = null
        _state.value = null
        _meta.value = null
        pending.clear()
        open()
        watchdogJob = watchdog()
        resendJob = resender()
    }

    fun disconnect() {
        log("disconnect")
        direct?.close()
        generation++
        target = null
        current.value = null
        _linked.value = false
        reconnectJob?.cancel()
        heartbeatJob?.cancel()
        watchdogJob?.cancel()
        resendJob?.cancel()
        pending.clear()
        socket?.close(1000, "bye")
        socket = null
        joined = false
        status.value = Status.Idle
    }

    private fun open() {
        val t = target ?: return
        status.value = if (directOpen) Status.Connected else Status.Connecting
        joined = false
        joinRef = null
        pendingBeat = null
        awaitingSince = 0L
        openedAt = System.currentTimeMillis()
        val gen = ++generation
        log("open gen=$gen")
        socket?.cancel()
        val url = when (t) {
            is Target.Room -> "${SUPABASE_WS}/realtime/v1/websocket?apikey=$SUPABASE_KEY&vsn=1.0.0"
            is Target.Local -> if (t.address.startsWith("ws")) t.address else "ws://${t.address}"
        }
        socket = try {
            http.newWebSocket(Request.Builder().url(url).build(), object : WebSocketListener() {
                override fun onOpen(ws: WebSocket, response: Response) {
                    if (gen != generation) return ws.cancel()
                    when (t) {
                        is Target.Room -> {
                            joinRef = phx(ws, topic(t), "phx_join", JSONObject().put("config", JSONObject()
                                .put("broadcast", JSONObject().put("self", false).put("ack", false))
                                .put("presence", JSONObject().put("key", ""))
                                .put("private", false)))
                            heartbeatJob?.cancel()
                            heartbeatJob = scope.launch {
                                var n = 0
                                while (isActive && gen == generation) {
                                    delay(5_000)
                                    // "Still here" to the deck every 5 s, so it can tell a quiet
                                    // phone from a dead room and rejoin on its side.
                                    if (joined) sendMessage(JSONObject().put("kind", "ping"))
                                    if (++n % 5 == 0) {
                                        // Phoenix heartbeat every 25 s; one still unanswered means a dead socket.
                                        if (pendingBeat != null) { ws.cancel(); retry(); break }
                                        pendingBeat = phx(ws, "phoenix", "heartbeat", JSONObject(), onChannel = false)
                                    }
                                }
                            }
                        }
                        is Target.Local -> {
                            ws.send(JSONObject().put("kind", "role").put("role", "speaker").put("pin", t.pin).toString())
                            joined = true
                            ws.send(JSONObject().put("kind", "hello").toString())
                            status.value = Status.Connected
                        }
                    }
                }

                override fun onMessage(ws: WebSocket, text: String) {
                    if (gen != generation) return
                    if (t !is Target.Room) return handle(text)
                    val frame = try { JSONObject(text) } catch (_: Exception) { return }
                    val ref = frame.optString("ref")
                    if (frame.optString("topic") == "phoenix" && ref == pendingBeat) { pendingBeat = null; return }
                    if (frame.optString("topic") != topic(t)) return
                    when (frame.optString("event")) {
                        "phx_reply" -> if (ref == joinRef) {
                            if (frame.optJSONObject("payload")?.optString("status") != "ok") {
                                log("join refused $text"); ws.cancel(); retry() // join refused: start again
                            } else if (!joined) {
                                log("joined gen=$gen ${topic(t)}")
                                joined = true
                                status.value = Status.Connected
                                sendMessage(JSONObject().put("kind", "hello"))
                            }
                        }
                        // The server dropped the channel; the open socket alone is useless.
                        "phx_error", "phx_close" -> { log("channel ${frame.optString("event")}"); ws.cancel(); retry() }
                        "broadcast" -> frame.optJSONObject("payload")?.optJSONObject("payload")?.let { handle(it.toString()) }
                    }
                }

                override fun onClosing(ws: WebSocket, code: Int, reason: String) {
                    if (gen != generation) return
                    if (code == 4001) {
                        error.value = "Wrong PIN"
                        target = null
                    }
                    ws.close(code, null)
                }

                override fun onClosed(ws: WebSocket, code: Int, reason: String) {
                    log("closed gen=$gen/$generation code=$code")
                    if (gen == generation) retry()
                }
                override fun onFailure(ws: WebSocket, t: Throwable, response: Response?) {
                    log("failure gen=$gen/$generation ${t.message}")
                    if (gen != generation) return
                    error.value = t.message
                    retry()
                }
            })
        } catch (e: IllegalArgumentException) {
            error.value = "Not a valid address"
            status.value = Status.Failed
            target = null
            null
        }
    }

    private fun retry() {
        heartbeatJob?.cancel()
        joined = false
        if (target == null) {
            status.value = if (error.value != null) Status.Failed else Status.Idle
            return
        }
        status.value = if (directOpen) Status.Connected else Status.Connecting
        reconnectJob?.cancel()
        reconnectJob = scope.launch {
            delay(1500)
            open()
        }
    }

    /** Connected but no deck heartbeat for a while → say so, rather than show a frozen slide as live. */
    private fun watchdog() = scope.launch {
        var connectingTicks = 0
        while (target != null) {
            delay(2000)
            if (status.value == Status.Connected || status.value == Status.NoDeck) {
                connectingTicks = 0
                val now = System.currentTimeMillis()
                val unheard = target is Target.Room && awaitingSince > 0 && now - awaitingSince > 2500
                val stale = now - lastStateAt > STALE_MS || unheard
                status.value = if (stale) Status.NoDeck else Status.Connected
                // In a room, a deck that reloaded (or opened after the phone) needs a nudge.
                if (stale && target is Target.Room) sendMessage(JSONObject().put("kind", "hello"))
                // The hosted relay sometimes answers a join "ok" and then never routes
                // broadcasts (about 1 pairing in 15). The socket stays open, so only a
                // fresh connection gets out of it: rejoin after 8 s without deck state.
                if (target is Target.Room && now - maxOf(lastStateAt, openedAt) > REJOIN_MS) { log("watchdog: no deck state, rejoin"); open() }
            } else if (status.value == Status.Connecting) {
                // A socket that never opens, or a join nobody answers.
                if (++connectingTicks >= 5) {
                    connectingTicks = 0
                    open()
                }
            } else {
                connectingTicks = 0
            }
        }
    }

    /** Resends unacknowledged clicks; rejoins when the deck has stopped acknowledging us. */
    private fun resender() = scope.launch {
        while (target != null) {
            delay(500)
            if (target !is Target.Room || !(joined || directOpen)) continue
            val now = System.currentTimeMillis()
            pending.removeAll { now - it.at > CLICK_TTL_MS }
            pending.filter { now - it.sentAt > 900 }.forEach { p ->
                p.sentAt = now
                log("resend ${p.id}")
                sendMessage(JSONObject().put("kind", "command").put("id", p.id).put("command", p.cmd))
            }
            if (awaitingSince > 0 && now - awaitingSince > ACK_MS) {
                log("deck has not acknowledged us for ${now - awaitingSince} ms: rejoin")
                open()
            }
        }
    }

    private fun handle(text: String) {
        val msg = try { JSONObject(text) } catch (_: Exception) { return }
        when (msg.optString("kind")) {
            "ack" -> {
                heardAck = true
                checkLinked()
                awaitingSince = 0L
                val id = msg.optString("id")
                if (id.isNotEmpty()) pending.removeAll { it.id == id }
            }
            "state" -> {
                if (System.currentTimeMillis() - lastStateAt > 5000) log("state after silence")
                lastStateAt = System.currentTimeMillis()
                _state.value = DeckState.from(msg.getJSONObject("state"), lastStateAt)
                if (status.value == Status.NoDeck) status.value = Status.Connected
                heardState = true
                checkLinked()
            }
            "meta" -> _meta.value = DeckMeta.from(msg.getJSONObject("meta"))
            // The deck offers a direct link through the room (we came in by sound or code).
            "direct-offer" -> msg.optString("token").takeIf { it.isNotEmpty() }?.let { direct?.answer(it, viaRoom = true) }
        }
    }

    // ─── Commands ────────────────────────────────────────────────────────────
    fun next() = command(JSONObject().put("type", "next"))
    fun prev() = command(JSONObject().put("type", "prev"))
    fun goTo(displayIndex: Int) = command(JSONObject().put("type", "goto").put("displayIndex", displayIndex))
    fun blank(on: Boolean) = command(JSONObject().put("type", "blank").put("on", on))
    fun timer(action: String) = command(JSONObject().put("type", "timer").put("action", action))

    /**
     * Air pointer samples (AirPointer). A stream, not a command: no id, no resend, and it
     * must not arm the ack watchdog, because the deck never acknowledges it (that would
     * double the traffic). Dropped while not joined; the next sample replaces it anyway.
     */
    /**
     * Pointer samples per message: 1 on the local relay (no budget, lowest
     * latency), 2 through the hosted room (~30 messages a second keeps the
     * deck and a notes window well inside its rate limit).
     */
    fun pointerBatch(): Int = if (target is Target.Local || directOpen) 1 else 2

    fun pointer(msg: JSONObject) {
        if (directOpen) return direct!!.send(msg.put("from", deviceId).toString())
        val ws = socket ?: return
        when (val t = target) {
            is Target.Room -> if (joined) phx(ws, topic(t), "broadcast", JSONObject()
                .put("type", "broadcast").put("event", "msg").put("payload", msg.put("from", deviceId)))
            is Target.Local -> ws.send(msg.toString())
            null -> Unit
        }
    }

    private fun command(cmd: JSONObject) {
        val now = System.currentTimeMillis()
        val id = "${deviceId.takeLast(4)}-${now % 100000}-${++cmdSeq}"
        if (target is Target.Room) pending.add(Pending(id, cmd, now, now))
        sendMessage(JSONObject().put("kind", "command").put("id", id).put("command", cmd))
    }

    private fun sendMessage(msg: JSONObject) {
        val kind = msg.optString("kind")
        if (target is Target.Room && directOpen) {
            if (kind != "hello" && awaitingSince == 0L) awaitingSince = System.currentTimeMillis()
            direct?.send(msg.put("from", deviceId).toString())
        }
        val ws = socket ?: return log("drop $kind: no socket")
        if (kind != "ping" && kind != "hello") log("send $kind ${msg.optJSONObject("command")} joined=$joined status=${status.value}")
        if (target is Target.Room && !joined) return log("drop $kind: not joined")
        when (val t = target) {
            is Target.Room -> if (joined) {
                if (awaitingSince == 0L) awaitingSince = System.currentTimeMillis()
                phx(ws, topic(t), "broadcast", JSONObject()
                .put("type", "broadcast").put("event", "msg").put("payload", msg.put("from", deviceId)))
            }
            is Target.Local -> ws.send(msg.toString())
            null -> Unit
        }
    }

    private fun topic(t: Target.Room) = "realtime:slideware-pair-${t.code}"

    /** Sends a Phoenix frame and returns its ref. Channel frames carry the join's ref as join_ref. */
    private fun phx(ws: WebSocket, topic: String, event: String, payload: JSONObject, onChannel: Boolean = true): String {
        val r = (++ref).toString()
        val frame = JSONObject().put("topic", topic).put("event", event).put("payload", payload).put("ref", r)
        frame.put("join_ref", if (onChannel) (joinRef ?: r) else JSONObject.NULL)
        ws.send(frame.toString())
        return r
    }

    private fun log(m: String) { Log.i("SlidewareRelay", m) }

    companion object {
        const val STALE_MS = 6000L
        const val REJOIN_MS = 8000L
        /** No ack from the deck for this long → it cannot hear us: rejoin. */
        const val ACK_MS = 4000L
        /** A click not delivered within this is dropped, never played late. */
        const val CLICK_TTL_MS = 5000L
        /**
         * The Supabase project the decks pair through (packages/slideware/src/engine/pair-room.ts).
         * Build-time default from speaker-app/pairing.properties; the deck's QR code carries
         * its own project (u, k) and the app remembers it, so one APK works with anyone's decks.
         * The publishable key is public by design.
         */
        @Volatile var SUPABASE_WS: String = BuildConfig.PAIR_SUPABASE_URL.replaceFirst("http", "ws")
        @Volatile var SUPABASE_KEY: String = BuildConfig.PAIR_SUPABASE_KEY
        val backendSet get() = SUPABASE_WS.isNotEmpty() && SUPABASE_KEY.isNotEmpty()
        /** The deck's code alphabet: no 0/O, 1/I/L. */
        const val CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"

        fun normalizeCode(raw: String): String =
            raw.uppercase().replace('0', 'O').replace('1', 'I').filter { it in CODE_ALPHABET }.take(6)
    }
}
