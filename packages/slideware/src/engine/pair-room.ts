/**
 * pair-room — the phone link over the internet, paired by a short code.
 *
 * The deck and the phone join the same broadcast channel on Supabase Realtime
 * (your own free project, realtime only — no tables, no data; see docs/phone-link.md):
 *     topic  realtime:slideware-pair-<CODE>
 * and exchange exactly the messages the local relay carries (state, meta,
 * command, hello). So it works on venue Wi-Fi, 4G, anything, with no laptop
 * relay and nothing to install on the network.
 *
 * Raw Phoenix-channel protocol, no SDK: join, heartbeat every 25 s, broadcast
 * with event "msg". Rejoins forever with a short back-off, because a phone or
 * laptop dropping off the network mid-talk must never take the deck with it.
 *
 * The code is the only key to the room. 6 characters from a 31-letter
 * alphabet ≈ 887 million codes, regenerated per talk — guessing one during a
 * talk is not realistic, and the worst a guesser could do is change slides.
 */

/**
 * Your Supabase project, from `.env` at the repo root (see `.env.example`).
 * The publishable key is public by design — it ships in every Supabase web app.
 * Unset → pairing over the internet is off; the local relay (`npm run relay`) still works.
 */
export const PAIR_SUPABASE_URL: string = import.meta.env.VITE_PAIR_SUPABASE_URL ?? ''
export const PAIR_SUPABASE_KEY: string = import.meta.env.VITE_PAIR_SUPABASE_KEY ?? ''
export const pairingConfigured = !!(PAIR_SUPABASE_URL && PAIR_SUPABASE_KEY)
/**
 * Where the QR code points. Default: the app's own scheme, which needs no domain.
 * Set VITE_PAIR_LINK_BASE=https://<your-domain>/pair/ to use an Android App Link instead.
 */
export const PAIR_LINK_BASE: string = import.meta.env.VITE_PAIR_LINK_BASE || 'slideware://pair'

/** No 0/O, 1/I/L — codes are read off a projector and typed on a phone. */
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
// Per deck: a tab that moves from one deck to another must not re-join the first deck's room.
const STORE_KEY = `deck-presenter@${import.meta.env.BASE_URL || '/'}:pair`

export function newPairCode(): string {
  const bytes = new Uint8Array(6)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, b => ALPHABET[b % ALPHABET.length]).join('')
}

/** The code this deck window is paired under, if any (survives reloads, not new tabs). */
export function storedPairCode(): string | null {
  try {
    const v = sessionStorage.getItem(STORE_KEY)
    return v && /^[A-Z2-9]{6}$/.test(v) ? v : null
  } catch {
    return null
  }
}
export function storePairCode(code: string | null): void {
  try {
    if (code) sessionStorage.setItem(STORE_KEY, code)
    else sessionStorage.removeItem(STORE_KEY)
  } catch {
    /* private mode — pairing still works for this page load */
  }
}

/**
 * The QR carries the deck's backend too, so a phone that has never seen it can join,
 * plus `direct`: the deck's WebRTC offer (direct-link.ts), when it has one.
 */
export const pairLink = (code: string, direct?: string | null) =>
  `${PAIR_LINK_BASE}?c=${code}&u=${encodeURIComponent(PAIR_SUPABASE_URL)}&k=${encodeURIComponent(PAIR_SUPABASE_KEY)}` +
  (direct ? `&d=${encodeURIComponent(direct)}` : '')
/** "K7QM2P" → "K7Q M2P" for reading aloud / off a screen. */
export const formatPairCode = (code: string) => `${code.slice(0, 3)} ${code.slice(3)}`

type Status = 'connecting' | 'joined' | 'closed'

export class PairRoom {
  readonly code: string
  status: Status = 'connecting'
  private ws: WebSocket | null = null
  private ref = 0
  private joinRef: string | null = null
  private retry: number | null = null
  private closed = false
  private readonly topic: string
  /** This deck's own id in the room, for the self-echo probe. */
  private readonly selfId = 'deck-' + Math.random().toString(36).slice(2, 10)

  constructor(
    code: string,
    private readonly onMessage: (payload: unknown) => void,
    private readonly onJoined: () => void,
    private readonly onStatus: (s: Status) => void = () => {},
  ) {
    this.code = code
    this.topic = `realtime:slideware-pair-${code}`
    this.connect()
  }

  private setStatus(s: Status) {
    this.status = s
    this.onStatus(s)
  }

  private connect(): void {
    if (this.closed) return
    if (!pairingConfigured) {
      console.warn('[slideware] Phone pairing is off: set VITE_PAIR_SUPABASE_URL and VITE_PAIR_SUPABASE_KEY in .env (see docs/phone-link.md).')
      return this.setStatus('closed')
    }
    const url = `${PAIR_SUPABASE_URL.replace(/^http/, 'ws')}/realtime/v1/websocket?apikey=${PAIR_SUPABASE_KEY}&vsn=1.0.0`
    let ws: WebSocket
    try {
      ws = new WebSocket(url)
    } catch {
      this.scheduleRetry()
      return
    }
    this.ws = ws
    this.joinRef = null
    this.setStatus('connecting')
    const mine = () => this.ws === ws && !this.closed
    // A socket that never opens, or a join that is never answered, would otherwise
    // sit at "connecting" forever: give it 8 s, then start again.
    const guard = window.setTimeout(() => {
      if (mine() && this.status !== 'joined') ws.close()
    }, 8000)
    let beat: number | null = null
    let probe: number | null = null
    let pendingBeat: string | null = null
    let joinedAt = 0
    let echoAt = 0
    ws.onopen = () => {
      if (!mine()) return
      // Phoenix protocol: the join's ref becomes the join_ref of every later frame on
      // this channel, and the reply to the join carries the same ref.
      this.joinRef = this.raw({
        topic: this.topic,
        event: 'phx_join',
        payload: { config: { broadcast: { self: true, ack: false }, presence: { key: '' }, private: false } },
      })
      // Heartbeat; one still unanswered at the next beat means the socket is dead.
      beat = window.setInterval(() => {
        if (!mine()) return
        if (pendingBeat !== null) return ws.close()
        pendingBeat = this.raw({ topic: 'phoenix', event: 'heartbeat', payload: {} }, false)
      }, 25_000)
    }
    ws.onmessage = e => {
      if (!mine()) return
      let m: { topic?: string; event?: string; ref?: string | null; payload?: { status?: string; payload?: unknown } }
      try {
        m = JSON.parse(String(e.data))
      } catch {
        return
      }
      if (m.topic === 'phoenix' && m.event === 'phx_reply' && m.ref === pendingBeat) {
        pendingBeat = null
        return
      }
      if (m.topic !== this.topic) return
      if (m.event === 'phx_reply' && m.ref === this.joinRef) {
        if (m.payload?.status !== 'ok') return ws.close() // join refused: start again
        if (this.status !== 'joined') {
          joinedAt = Date.now()
          this.setStatus('joined')
          this.onJoined()
          // Self-echo probe. The hosted relay now and then answers a join "ok" and then
          // routes nothing to this socket: the phone sees the deck, but the deck never
          // hears the phone. We join with self:true and send ourselves a probe every second;
          // no echo for 3 s means this socket is deaf, so rejoin at once.
          probe = window.setInterval(() => {
            if (!mine()) return
            if (Date.now() - Math.max(joinedAt, echoAt) > 3000) return ws.close()
            this.send({ kind: 'probe', from: this.selfId })
          }, 1000)
        }
      } else if (m.event === 'phx_error' || m.event === 'phx_close') {
        ws.close() // the server dropped the channel; the socket alone is useless
      } else if (m.event === 'broadcast') {
        const p = m.payload?.payload as { kind?: string; from?: string } | undefined
        if (p?.from === this.selfId) {
          if (p.kind === 'probe') echoAt = Date.now()
          return // our own messages come back too (self:true)
        }
        this.onMessage(p)
      }
    }
    ws.onclose = () => {
      window.clearTimeout(guard)
      if (beat !== null) window.clearInterval(beat)
      if (probe !== null) window.clearInterval(probe)
      if (this.ws !== ws) return
      this.ws = null
      this.joinRef = null
      if (!this.closed) {
        this.setStatus('connecting')
        this.scheduleRetry()
      }
    }
    ws.onerror = () => ws.close()
  }

  private scheduleRetry() {
    if (this.closed) return
    if (this.retry !== null) window.clearTimeout(this.retry)
    this.retry = window.setTimeout(() => {
      this.retry = null
      this.connect()
    }, 1000)
  }

  /** Sends a frame; returns its ref. Channel frames carry the join_ref. */
  private raw(frame: { topic: string; event: string; payload: unknown }, onChannel = true): string | null {
    if (this.ws?.readyState !== WebSocket.OPEN) return null
    const ref = String(++this.ref)
    const joinRef = onChannel ? (this.joinRef ?? ref) : null
    this.ws.send(JSON.stringify({ ...frame, ref, join_ref: joinRef }))
    return ref
  }

  /**
   * Drop the socket and join again with the same code. The hosted relay now and
   * then answers a join "ok" but never routes broadcasts between the two sides
   * (measured: about 1 pairing in 15). Neither socket closes, so only a fresh
   * connection gets out of it.
   */
  refresh(): void {
    if (this.closed || !this.ws) return
    this.ws.close()
  }

  send(message: object): void {
    if (this.status !== 'joined') return
    const payload = { ...message, from: (message as { from?: string }).from ?? this.selfId }
    this.raw({ topic: this.topic, event: 'broadcast', payload: { type: 'broadcast', event: 'msg', payload } })
  }

  close(): void {
    this.closed = true
    if (this.retry !== null) window.clearTimeout(this.retry)
    const ws = this.ws
    this.ws = null
    ws?.close()
    this.setStatus('closed')
  }
}
