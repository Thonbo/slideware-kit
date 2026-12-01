/**
 * direct-link — the phone link with no server in the middle: a WebRTC data
 * channel set up entirely by QR codes.
 *
 *   1. The deck makes an offer and puts it in its pairing QR (`&d=<token>`).
 *   2. The phone scans it, answers, and shows its answer as a QR on screen.
 *   3. The deck reads that QR through the laptop's webcam (see useWebcamQr).
 *   4. The channel opens and carries exactly the messages the room carries.
 *
 * Built for the phone's hotspot: laptop and phone share one small network, so
 * their host candidates connect with no internet at all. A public STUN server is
 * only a bonus for other networks. The room (pair-room.ts) stays joined alongside,
 * so if the direct channel dies the link carries on over the room by itself.
 *
 * Tokens are a compact re-encoding of the SDP — just what a data channel needs:
 *   1!<ufrag>!<pwd>!<sha-256 fingerprint, base64url>!<candidates>
 * candidates: `h` (host) or `s` (srflx) + address + `_` + port, joined by `~`.
 * `!` and `~` never occur in ICE credentials or addresses.
 */

const STUN: RTCIceServer[] = [{ urls: 'stun:stun.l.google.com:19302' }]
const GATHER_MS = 1800
const MAX_CANDIDATES = 5
/** The answer QR the phone shows starts with this, so the webcam ignores other codes. */
export const ANSWER_PREFIX = 'SWA:'

export type DirectStatus = 'off' | 'offering' | 'connecting' | 'open' | 'closed'

// ─── Token codec ─────────────────────────────────────────────────────────────

const b64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const unb64url = (s: string) =>
  Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))

export function encodeSdp(sdp: string): string {
  const get = (k: string) => sdp.match(new RegExp(`^a=${k}:(.+)$`, 'm'))?.[1].trim() ?? ''
  const ufrag = get('ice-ufrag')
  const pwd = get('ice-pwd')
  const fpHex = (get('fingerprint').split(' ')[1] ?? '').split(':').map(h => parseInt(h, 16))
  const cands: string[] = []
  for (const line of sdp.split(/\r?\n/)) {
    // a=candidate:<foundation> <component> <proto> <priority> <addr> <port> typ <type> …
    const m = line.match(/^a=candidate:\S+ 1 udp \d+ (\S+) (\d+) typ (host|srflx)/i)
    if (!m) continue
    const [, addr, port, type] = m
    if (addr.includes(':')) continue // IPv6: skip, IPv4 or mDNS is enough and keeps the QR small
    const c = `${type === 'host' ? 'h' : 's'}${addr}_${port}`
    if (!cands.includes(c)) cands.push(c)
  }
  return ['1', ufrag, pwd, b64url(Uint8Array.from(fpHex)), cands.slice(0, MAX_CANDIDATES).join('~')].join('!')
}

export function decodeSdp(token: string, type: 'offer' | 'answer'): string {
  const [v, ufrag, pwd, fp, cands = ''] = token.split('!')
  if (v !== '1' || !ufrag || !pwd || !fp) throw new Error('not a Slideware direct-link token')
  const fingerprint = Array.from(unb64url(fp), b => b.toString(16).padStart(2, '0').toUpperCase()).join(':')
  const lines = [
    'v=0',
    `o=- ${Date.now()} 2 IN IP4 127.0.0.1`,
    's=-',
    't=0 0',
    'a=group:BUNDLE 0',
    'a=msid-semantic: WMS',
    'm=application 9 UDP/DTLS/SCTP webrtc-datachannel',
    'c=IN IP4 0.0.0.0',
    `a=ice-ufrag:${ufrag}`,
    `a=ice-pwd:${pwd}`,
    'a=ice-options:trickle',
    `a=fingerprint:sha-256 ${fingerprint}`,
    `a=setup:${type === 'offer' ? 'actpass' : 'active'}`,
    'a=mid:0',
    'a=sctp-port:5000',
    'a=max-message-size:262144',
  ]
  cands.split('~').filter(Boolean).forEach((c, i) => {
    const host = c[0] === 'h'
    const [addr, port] = c.slice(1).split('_')
    const prio = (host ? 2122260223 : 1686052607) - i
    lines.push(`a=candidate:${i + 1} 1 udp ${prio} ${addr} ${port} typ ${host ? 'host' : 'srflx raddr 0.0.0.0 rport 0'}`)
  })
  lines.push('a=end-of-candidates')
  return lines.join('\r\n') + '\r\n'
}

/** Waits for ICE gathering to finish, or GATHER_MS, whichever comes first (STUN can hang). */
function gathered(pc: RTCPeerConnection): Promise<void> {
  if (pc.iceGatheringState === 'complete') return Promise.resolve()
  return new Promise(resolve => {
    const done = () => { pc.removeEventListener('icegatheringstatechange', check); resolve() }
    const check = () => { if (pc.iceGatheringState === 'complete') done() }
    pc.addEventListener('icegatheringstatechange', check)
    window.setTimeout(done, GATHER_MS)
  })
}

// ─── The deck's side ─────────────────────────────────────────────────────────

export class DirectLink {
  status: DirectStatus = 'off'
  private pc: RTCPeerConnection | null = null
  private dc: RTCDataChannel | null = null

  constructor(
    private readonly onMessage: (payload: unknown) => void,
    private readonly onStatus: (s: DirectStatus) => void = () => {},
  ) {}

  private set(s: DirectStatus) {
    if (this.status === s) return
    this.status = s
    this.onStatus(s)
  }

  /** A fresh offer token for the QR. Closes any earlier attempt. */
  async offer(): Promise<string | null> {
    this.close()
    if (typeof RTCPeerConnection === 'undefined') return null
    const pc = new RTCPeerConnection({ iceServers: STUN })
    this.pc = pc
    const dc = pc.createDataChannel('slideware', { ordered: true })
    this.dc = dc
    dc.onopen = () => this.set('open')
    dc.onclose = () => { if (this.dc === dc) this.set('closed') }
    dc.onmessage = e => {
      try { this.onMessage(JSON.parse(String(e.data))) } catch { /* ignore malformed */ }
    }
    pc.onconnectionstatechange = () => {
      if (this.pc !== pc) return
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') this.set('closed')
    }
    this.set('offering')
    await pc.setLocalDescription(await pc.createOffer())
    await gathered(pc)
    if (this.pc !== pc || !pc.localDescription) return null
    return encodeSdp(pc.localDescription.sdp)
  }

  /** The phone's answer, read off its screen by the webcam. */
  async accept(answer: string): Promise<boolean> {
    const pc = this.pc
    if (!pc || pc.signalingState !== 'have-local-offer') return false
    const token = answer.startsWith(ANSWER_PREFIX) ? answer.slice(ANSWER_PREFIX.length) : answer
    try {
      await pc.setRemoteDescription({ type: 'answer', sdp: decodeSdp(token, 'answer') })
      this.set('connecting')
      return true
    } catch {
      return false
    }
  }

  get open(): boolean {
    return this.dc?.readyState === 'open'
  }

  send(message: object): void {
    if (this.dc?.readyState !== 'open') return
    try { this.dc.send(JSON.stringify(message)) } catch { /* closing: the room carries it */ }
  }

  close(): void {
    const pc = this.pc
    this.pc = null
    this.dc?.close()
    this.dc = null
    pc?.close()
    if (this.status !== 'off') this.set('off')
  }
}
