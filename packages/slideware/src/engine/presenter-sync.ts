/**
 * presenter-sync — the wire between the deck window and the notes window.
 *
 * Two windows of the same origin, no server. BroadcastChannel carries the live
 * messages; localStorage holds the last state the deck published, so a notes
 * window that opens late — or reloads mid-talk — paints something correct
 * before the first message arrives. Netlify serves this deck as static files:
 * there is nothing for a socket to connect to, and nothing here needs one.
 *
 * The deck window is the only writer of state. The notes window sends commands
 * and renders what it is told. That asymmetry is the whole design — with one
 * writer the two windows cannot drift into disagreeing about which slide is up,
 * which is the failure every presenter remembers.
 *
 * BroadcastChannel has been in every current browser since Safari 15.4, but the
 * deck is presented off whatever laptop is in the room, so there is a
 * localStorage fallback underneath. It is the same trick remark.js has used for
 * a decade: write a key, let the other window hear the `storage` event.
 */

import { PairRoom, storedPairCode, storePairCode } from './pair-room'
import { DirectLink, type DirectStatus } from './direct-link'

/** BroadcastChannel name, and the localStorage key prefix for the fallback. */
/**
 * Decks published together share one origin, so BroadcastChannel and
 * localStorage are shared too. Scope everything by the deck's base path
 * ("/talk-a/", "/talk-b/" …) or two open decks hear each other's
 * commands and state — a phone paired to one deck would briefly show the other.
 */
export const DECK_SCOPE = import.meta.env.BASE_URL || '/'
const CHANNEL = `deck-presenter@${DECK_SCOPE}`
/** Last published state. Read on mount, so a late window is never blank. */
const STATE_KEY = `${CHANNEL}:state`
/** Fallback transport: messages are written here when there is no channel. */
const MSG_KEY = `${CHANNEL}:msg`

/** How often the deck says it is still alive. */
export const HEARTBEAT_MS = 2000
/** Silence longer than this and the notes window admits it is disconnected. */
export const STALE_MS = 6000

/**
 * Everything the notes window needs to render, and nothing it can compute for
 * itself. `displayIndex` matches DeckStage's own: 0 is the cover, 1..N are the
 * cards.
 */
export interface DeckState {
  displayIndex: number
  total: number
  blanked: boolean
  /**
   * Epoch ms the clock last started, or null while it is stopped. The elapsed
   * time is derived from this rather than counted up, so a throttled background
   * tab — which is exactly what the notes window is once the deck is
   * fullscreened — cannot lose time. See elapsedMs.
   */
  runningSince: number | null
  /** Milliseconds banked by previous runs, added to the current one. */
  banked: number
  /** When the deck produced this state. Staleness only; never the timer. */
  ts: number
}

export type Command =
  | { type: 'next' }
  | { type: 'prev' }
  | { type: 'goto'; displayIndex: number }
  | { type: 'blank'; on: boolean }
  | { type: 'timer'; action: 'start' | 'pause' | 'reset' }
  /** Move the notes window to the other display. Only the deck can do it — it
   *  owns the popup handle — so the button posts and the deck acts. */
  | { type: 'swap-displays' }
  /** From the notes window: show / regenerate / close the pairing card. */
  | { type: 'pair'; action: 'show' | 'new' | 'close' | 'direct' }
  /** The phone's direct-link answer, read by the webcam in the notes window. */
  | { type: 'direct-answer'; token: string }

/** Static deck info for remote screens (the Android speaker app) that cannot
 *  import the registry. Sent on connect and on every `hello`. */
export interface DeckMeta {
  title: string
  slides: Array<{
    /** displayIndex: 0 = cover */
    index: number
    id: string
    label: string
    chapter?: string
    notes: string
    /** seconds */
    duration?: number
    /** path to a thumbnail, relative to the deck origin */
    thumbnail?: string
  }>
}

export type Message =
  | { kind: 'state'; state: DeckState }
  | { kind: 'meta'; meta: DeckMeta }
  /** Deck → notes window ONLY (local channel, never the room or relay): the pairing card,
   *  shown in the notes window instead of on the projector while that window is open. */
  | { kind: 'pair'; pair: { code: string | null; status: 'off' | 'connecting' | 'joined'; phone: boolean; show: boolean; direct?: string | null; waiting?: boolean } }
  | { kind: 'command'; command: Command }
  /** "I just opened — publish, please." Answered with a state message. */
  | { kind: 'hello' }
  | PointerMessage

/**
 * Phone → deck: the air pointer (laser dot), see docs/air-pointer.md.
 *
 * A stream, not a command: never acknowledged, never resent, never
 * de-duplicated. A late position is worth nothing, so a lost one is simply
 * replaced by the next. To stay well inside the hosted relay's message budget
 * the phone samples at ~60 Hz and sends ~30 messages a second through the room
 * (two samples each), or every sample on the local relay (`p` = x0,y0,x1,y1,… in 0..1 of the deck window); the deck plays
 * them back one per frame, jumping to the newest if more than two wait. `down: false` (sent twice) puts the dot away, and
 * the deck also puts it away by itself if the stream goes quiet.
 */
export interface PointerMessage {
  kind: 'pointer'
  down: boolean
  /** Samples, flattened: x0, y0, x1, y1 … (only while down). */
  p?: number[]
  /**
   * How long the mark lingers, in ms, from the phone's tuning (optional):
   * the laser's trail, or the time the saber's burn takes to close.
   */
  trail?: number
  /** 'laser' (default): a red dot. 'saber': a blade burning into the slide. */
  style?: 'laser' | 'saber'
  /**
   * Saber power, 0..1 (default 1), from the phone's Power slider: how wide the
   * cut is and how much fire, sparks and sizzle it makes. At the slider's
   * bottom the phone switches to style 'laser' instead.
   */
  power?: number
}

/**
 * Elapsed time from timestamps, never from a tick count.
 *
 * A setInterval in a hidden window is throttled to roughly once a minute, so a
 * timer that increments a counter loses most of the talk. Subtracting two
 * Date.now() readings is immune to that: the window can be frozen solid and the
 * number is still right the moment it wakes.
 */
export function elapsedMs(
  s: Pick<DeckState, 'runningSince' | 'banked'>,
  now: number = Date.now(),
): number {
  return s.banked + (s.runningSince === null ? 0 : Math.max(0, now - s.runningSince))
}

/** mm:ss, or h:mm:ss once a talk runs past the hour. */
export function formatElapsed(ms: number): string {
  const total = Math.floor(ms / 1000)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`
}

/** The last state the deck published, or null if it never has. */
export function readStoredState(): DeckState | null {
  try {
    const raw = localStorage.getItem(STATE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as DeckState
    // A hand-edited or half-written value should degrade to "no state", not
    // crash the window that is about to go on a projector.
    if (typeof parsed?.displayIndex !== 'number') return null
    return parsed
  } catch {
    return null
  }
}

/**
 * PresenterBus — post and subscribe, over BroadcastChannel where it exists and
 * localStorage where it does not.
 *
 * The two transports behave differently in one way that matters: a
 * BroadcastChannel never delivers to the window that posted, and a `storage`
 * event never fires in the window that wrote. Both give the same guarantee for
 * free — no echo, so neither window can talk itself into a loop.
 */
export class PresenterBus {
  private channel: BroadcastChannel | null = null
  private listeners = new Set<(m: Message) => void>()
  private onStorage: ((e: StorageEvent) => void) | null = null
  private seq = 0
  private socket: WebSocket | null = null
  private socketTimer: number | null = null
  private closed = false
  private room: PairRoom | null = null
  /**
   * The phone that owns the pairing room: the first device id that speaks after
   * a code is created. Messages from any other device are dropped, so someone
   * who read the code off a screen cannot take over. A new code clears it.
   */
  private roomOwner: string | null = null
  /** Called whenever the relay (re)connects or the pairing room is (re)joined, so the host can resend meta + state. */
  onRelayOpen: (() => void) | null = null
  /** Pairing room status, for the pairing overlay. */
  onRoomStatus: ((status: 'connecting' | 'joined' | 'closed') => void) | null = null
  /** A remote screen spoke in the room (hello or a command) — the phone is there. */
  onRoomPeer: (() => void) | null = null
  /** The direct (WebRTC) link, alongside the room. See direct-link.ts. */
  private direct: DirectLink | null = null
  onDirectStatus: ((s: DirectStatus) => void) | null = null
  /** The phone is showing its answer QR ('showing') or gave up on it ('skipped'). */
  onDirectPhase: ((phase: 'showing' | 'skipped') => void) | null = null

  /**
   * `remote: false` for the notes window: local channel only. A popup gets a
   * COPY of its opener's sessionStorage, so without this the notes window would
   * join the pairing room (and the relay) as a second deck.
   */
  constructor(opts: { remote?: boolean } = {}) {
    const remote = opts.remote ?? true
    const relay = remote ? relayUrl() : null
    if (relay) this.connectRelay(relay)
    // A deck that was paired keeps its code across reloads (sessionStorage).
    const code = remote ? storedPairCode() : null
    if (code) this.startPairing(code)

    try {
      this.channel = new BroadcastChannel(CHANNEL)
      this.channel.onmessage = (e: MessageEvent) => this.emit(e.data as Message)
    } catch {
      this.channel = null
    }

    if (!this.channel) {
      this.onStorage = (e: StorageEvent) => {
        if (e.key !== MSG_KEY || !e.newValue) return
        try {
          this.emit(JSON.parse(e.newValue).message as Message)
        } catch {
          /* a torn write is not worth taking the window down for */
        }
      }
      window.addEventListener('storage', this.onStorage)
    }
  }

  /** True when the good transport is in use — surfaced in the notes footer. */
  get usingChannel(): boolean {
    return this.channel !== null
  }

  /**
   * Relay transport — a WebSocket to `relay/server.mjs` on the laptop, which
   * fans messages out to the phone. Additive: BroadcastChannel keeps working
   * for the notes window. Reconnects forever with a 2 s back-off, because a
   * phone dropping off Wi-Fi mid-talk must never take the deck with it.
   */
  private connectRelay(url: string): void {
    if (this.closed) return
    try {
      const ws = new WebSocket(url)
      ws.onopen = () => {
        ws.send(JSON.stringify({ kind: 'role', role: 'deck' }))
        this.onRelayOpen?.()
      }
      ws.onmessage = (e: MessageEvent) => {
        try {
          this.emit(JSON.parse(String(e.data)) as Message)
        } catch {
          /* ignore malformed frames */
        }
      }
      ws.onclose = () => {
        this.socket = null
        if (!this.closed) this.socketTimer = window.setTimeout(() => this.connectRelay(url), 2000)
      }
      ws.onerror = () => ws.close()
      this.socket = ws
    } catch {
      this.socketTimer = window.setTimeout(() => this.connectRelay(url), 2000)
    }
  }

  /**
   * Pair over the internet: join the code's room on the hosted relay. Additive to
   * BroadcastChannel and the local relay — all three carry the same messages.
   */
  startPairing(code: string): void {
    if (this.room?.code === code) return
    this.room?.close()
    storePairCode(code)
    this.roomOwner = null
    this.hellos = []
    this.seenIds = []
    this.peerAt = 0
    this.room = new PairRoom(
      code,
      payload => this.fromPhone(payload, reply => this.room?.send(reply)),
      () => {
        this.roomJoinedAt = Date.now()
        this.onRelayOpen?.()
      },
      s => this.onRoomStatus?.(s),
    )
    // Backstop to PairRoom's self-echo probe: once a phone owns the room it pings every
    // 5 s, so 15 s without a word from it means rejoin (ownership is kept).
    if (this.roomTimer === null) {
      this.roomTimer = window.setInterval(() => {
        const room = this.room
        if (!room || room.status !== 'joined') return
        const now = Date.now()
        const quietFor = now - Math.max(this.roomJoinedAt, this.peerAt)
        if (this.roomOwner !== null && quietFor > 15_000) room.refresh()
      }, 5000)
    }
  }
  /**
   * One way in for everything the phone says, from the room or the direct link:
   * the owner check, the ack (on the transport it came by), de-duplication of
   * resent clicks, and the rejoin-on-repeated-hello rule. A click that arrives on
   * both transports is done once.
   */
  private fromPhone(payload: unknown, reply: (m: object) => void): void {
    const m = payload as Message & { from?: string }
    const kind = (m as { kind?: string } | null)?.kind
    if (kind !== 'hello' && kind !== 'command' && kind !== 'ping' && kind !== 'pointer' && kind !== 'direct') return // only phones speak
    const from = m.from ?? 'anonymous'
    if (this.roomOwner === null) this.roomOwner = from
    else if (from !== this.roomOwner) return // not our phone
    this.peerAt = Date.now()
    // The air pointer is a stream: no ack (that would double the traffic), no
    // de-duplication. See PointerMessage.
    if (kind === 'pointer') {
      this.emit(m)
      return
    }
    // Every word from the phone is acknowledged, so the phone knows we hear it: it
    // resends an unacknowledged click and rejoins if nothing is acknowledged.
    const id = (m as { id?: string }).id
    reply({ kind: 'ack', id: id ?? null })
    if (kind === 'ping') return // the phone's "still here", every 5 s
    if (kind === 'direct') {
      // The phone shows its answer QR: keep the card and webcam up until the link opens.
      const { phase, answer } = m as { phase?: string; answer?: string }
      // With the room up, the phone's answer comes back through it: no second QR needed.
      if (answer) void this.direct?.accept(answer)
      if (phase === 'showing' || phase === 'skipped') this.onDirectPhase?.(phase)
      return
    }
    if (id) {
      if (this.seenIds.includes(id)) return // a resend, or the same click by the other transport
      this.seenIds = [...this.seenIds.slice(-49), id]
    }
    // The phone repeats hello every 2 s while it gets no state from us. Hearing it
    // three times in 10 s over the room means our side of the room is not delivering: rejoin.
    if (m.kind === 'hello' && !this.direct?.open) {
      const now = Date.now()
      this.hellos = [...this.hellos.filter(t => now - t < 10_000), now]
      if (this.hellos.length >= 3) {
        this.hellos = []
        this.room?.refresh()
      }
    }
    // A phone that came in by the room (sound, typed code, or QR) gets a direct link
    // offered through the room: it builds itself in the background, nothing to show.
    if (m.kind === 'hello') void this.offerViaRoom()
    this.onRoomPeer?.()
    this.emit(m)
  }

  private directToken: string | null = null
  private offeredAt = 0
  private async offerViaRoom(): Promise<void> {
    if (!this.room || this.direct?.open) return
    // A QR offer still waiting: reuse it, so a phone answering the QR is not cut off.
    if (this.direct && this.directToken && this.direct.status === 'offering') {
      this.room.send({ kind: 'direct-offer', token: this.directToken })
      return
    }
    if (Date.now() - this.offeredAt < 20_000) return
    this.offeredAt = Date.now()
    const token = await this.startDirect()
    if (token) this.room?.send({ kind: 'direct-offer', token })
  }

  /**
   * Start a direct link: returns the offer token for the pairing QR, or null where
   * WebRTC is missing. The phone's answer comes back through acceptDirect().
   */
  async startDirect(): Promise<string | null> {
    this.direct?.close()
    const link = new DirectLink(
      payload => this.fromPhone(payload, reply => link.send(reply)),
      s => {
        if (s === 'open') this.onRelayOpen?.() // same as a fresh join: send meta + state
        // The direct channel died mid-talk: make sure the room is fresh to carry on.
        if (s === 'closed' && this.direct === link) this.room?.refresh()
        this.onDirectStatus?.(s)
      },
    )
    this.direct = link
    this.directToken = null
    const token = await link.offer()
    if (this.direct === link) this.directToken = token
    return token
  }

  acceptDirect(answer: string): Promise<boolean> {
    return this.direct?.accept(answer) ?? Promise.resolve(false)
  }

  /** Drops a direct link that never opened (card closed). An open one stays. */
  abandonDirect(): void {
    if (this.direct && !this.direct.open) {
      this.direct.close()
      this.direct = null
    }
  }

  get directOpen(): boolean {
    return !!this.direct?.open
  }

  private hellos: number[] = []
  private seenIds: string[] = []
  private roomJoinedAt = 0
  private peerAt = 0
  private roomTimer: number | null = null

  stopPairing(): void {
    this.room?.close()
    this.room = null
    this.direct?.close()
    this.direct = null
    storePairCode(null)
  }

  get pairCode(): string | null {
    return this.room?.code ?? null
  }

  get relayConnected(): boolean {
    return this.socket?.readyState === WebSocket.OPEN
  }

  post(message: Message): void {
    if (this.socket?.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify(message))
    }
    this.room?.send(message)
    this.direct?.send(message)
    if (this.channel) {
      this.channel.postMessage(message)
      return
    }
    try {
      // The nonce matters: localStorage does not fire `storage` when the value
      // is unchanged, and two identical "next" commands in a row are ordinary.
      localStorage.setItem(MSG_KEY, JSON.stringify({ n: ++this.seq, message }))
    } catch {
      /* private mode, full quota — the deck keeps presenting regardless */
    }
  }

  /** Local windows only (BroadcastChannel / localStorage) — never the room or the relay. */
  postLocal(message: Message): void {
    if (this.channel) {
      this.channel.postMessage(message)
      return
    }
    try {
      localStorage.setItem(MSG_KEY, JSON.stringify({ n: ++this.seq, message }))
    } catch {
      /* see post() */
    }
  }

  /** Publish state and mirror it for whoever opens next. Deck window only. */
  publish(state: DeckState): void {
    this.post({ kind: 'state', state })
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify(state))
    } catch {
      /* see above */
    }
  }

  subscribe(fn: (m: Message) => void): () => void {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  private emit(m: Message): void {
    for (const fn of this.listeners) fn(m)
  }

  close(): void {
    this.closed = true
    if (this.roomTimer !== null) window.clearInterval(this.roomTimer)
    this.room?.close()
    this.room = null
    this.direct?.close()
    this.direct = null
    if (this.socketTimer !== null) window.clearTimeout(this.socketTimer)
    this.socket?.close()
    this.socket = null
    this.listeners.clear()
    if (this.onStorage) window.removeEventListener('storage', this.onStorage)
    this.channel?.close()
    this.channel = null
  }
}

/** The window name, so pressing S twice focuses the notes window, not a second one. */
export const PRESENTER_WINDOW_NAME = CHANNEL
/** The route the notes window loads. Needs a Netlify 200-redirect to survive a build. */
export const PRESENTER_ROUTE = '/notes'
/** Absolute path including the deploy base (e.g. /<deck>/notes). */
export const PRESENTER_PATH = (import.meta.env.BASE_URL || '/').replace(/\/$/, '') + PRESENTER_ROUTE

/**
 * Where the relay lives. `?relay=192.168.1.20:8787` (or a full ws:// URL) turns
 * it on and remembers it for the session's later reloads; `?relay=off` clears it.
 */
export function relayUrl(): string | null {
  if (typeof window === 'undefined') return null
  const KEY = 'deck-presenter:relay'
  const param = new URLSearchParams(window.location.search).get('relay')
  try {
    if (param === 'off') {
      localStorage.removeItem(KEY)
      return null
    }
    if (param) localStorage.setItem(KEY, param)
    const v = param ?? localStorage.getItem(KEY)
    if (!v) return null
    return v.startsWith('ws') ? v : `ws://${v}`
  } catch {
    return param ? (param.startsWith('ws') ? param : `ws://${param}`) : null
  }
}
