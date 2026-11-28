/**
 * pair-sound — play the pairing code as a short chirp (data over sound).
 *
 * The phone app listens with its microphone and pairs on its own: no camera,
 * no typing. Encoded with ggwave (open source, MIT), the same codec the app
 * decodes with, as `SLW:<CODE>` — the prefix lets the app ignore any other
 * ggwave sound in the room.
 *
 * Audible "fast" protocol: ~1.5 s, survives laptop speakers and a few metres
 * of room. Venue PA systems often cut the high band, so play it from the
 * laptop's own speakers with the phone nearby. Ultrasound is quieter but much
 * less reliable on consumer speakers, so it is not the default.
 *
 * ggwave is loaded lazily (≈160 KB with its WebAssembly) — only when someone
 * actually presses "Play sound".
 */

type GG = {
  getDefaultParameters(): { sampleRateInp: number; sampleRateOut: number }
  init(p: unknown): number
  encode(inst: number, text: string, protocol: number, volume: number): Int8Array
  ProtocolId: Record<string, number>
}

let ready: Promise<GG> | null = null
let ctx: AudioContext | null = null
/**
 * ONE encoder instance, reused for every play. ggwave allows only 4 instances
 * per module and never frees them; creating one per click exhausted them after
 * four plays and the module aborted — every later Play was silent until reload.
 */
let encoder: { gg: GG; inst: number; rate: number } | null = null

async function getEncoder(rate: number): Promise<{ gg: GG; inst: number }> {
  if (encoder && encoder.rate === rate) return encoder
  const gg = await loadGG()
  const params = gg.getDefaultParameters()
  params.sampleRateInp = rate
  params.sampleRateOut = rate
  const inst = gg.init(params)
  if (inst < 0) throw new Error('ggwave: no free instance')
  encoder = { gg, inst, rate }
  return encoder
}

/** After an abort the WASM module is dead: drop it so the next play loads a fresh one. */
function resetCodec() {
  ready = null
  encoder = null
}

function loadGG(): Promise<GG> {
  if (!ready) {
    ready = import('ggwave').then(m => {
      const factory = (m as { default?: () => Promise<GG> }).default ?? (m as unknown as () => Promise<GG>)
      return factory()
    })
  }
  return ready
}

export const PAIR_SOUND_PREFIX = 'SLW:'

/**
 * Play the code `times` times with a short gap. Must be called from a user
 * gesture (a key press or click), because browsers only start audio then.
 * Resolves when the last chirp has finished.
 *
 * 'audible' (default): ~1.5 s chirp in the mid band — reliable on laptop speakers.
 * 'silent': near-ultrasound (~15–19.5 kHz). Opt-in only: inaudible to most adults,
 *           but some people (often younger) hear it as a painful whine, so it plays
 *           at the audible volume, not louder. Laptop speakers roll off up there and
 *           projector/PA systems usually filter it, so: laptop speakers, phone close.
 * The phone decodes either without a setting.
 */
export type PairSoundMode = 'audible' | 'silent'

export async function playPairSound(code: string, mode: PairSoundMode = 'audible', times = 2): Promise<void> {
  ctx ??= new AudioContext()
  if (ctx.state === 'suspended') await ctx.resume()
  let raw: Int8Array
  try {
    const { gg, inst } = await getEncoder(ctx.sampleRate)
    raw = encode(gg, inst, code, mode)
  } catch {
    // One clean retry on a fresh module (covers an aborted or half-loaded codec).
    resetCodec()
    const { gg, inst } = await getEncoder(ctx.sampleRate)
    raw = encode(gg, inst, code, mode)
  }
  const samples = new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4)

  const buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate)
  const pcm = new Float32Array(samples) // own copy: the WASM heap can move
  // 10 ms fade at each end: a hard start/stop is a broadband click, the harshest part of the chirp.
  const fade = Math.min(Math.floor(ctx.sampleRate * 0.01), pcm.length >> 2)
  for (let i = 0; i < fade; i++) {
    const g = i / fade
    pcm[i] *= g
    pcm[pcm.length - 1 - i] *= g
  }
  buffer.copyToChannel(pcm, 0)
  const gap = 0.6
  let at = ctx.currentTime + 0.05
  for (let i = 0; i < times; i++) {
    const src = ctx.createBufferSource()
    src.buffer = buffer
    src.connect(ctx.destination)
    src.onended = () => active.delete(src)
    active.add(src)
    src.start(at)
    at += buffer.duration + gap
  }
  await new Promise(r => setTimeout(r, (at - ctx!.currentTime) * 1000))
}

/** Every chirp scheduled and not yet finished — so a stop can cut them off mid-sound. */
const active = new Set<AudioBufferSourceNode>()

/** Stop all pairing sound immediately (card closed, phone connected, mode switched off). */
export function stopPairSound(): void {
  for (const src of active) {
    try { src.stop() } catch { /* already stopped */ }
  }
  active.clear()
}

/**
 * Loop the chirp until the returned stop() is called: ~1.5 s of chirp, then a
 * 1.5 s pause, over and over. The pairing card runs this while it is open and
 * no phone has connected, so the app (listening from launch) pairs on its own.
 */
export function loopPairSound(code: string, mode: PairSoundMode): () => void {
  let alive = true
  ;(async () => {
    while (alive) {
      try {
        await playPairSound(code, mode, 1)
      } catch (e) {
        console.warn('[deck] pairing sound failed', e)
        return
      }
      if (!alive) break
      await new Promise(r => setTimeout(r, 1500))
    }
  })()
  return () => {
    alive = false
    stopPairSound()
  }
}

function encode(gg: GG, inst: number, code: string, mode: PairSoundMode): Int8Array {
  const protocol = mode === 'silent' ? gg.ProtocolId.GGWAVE_PROTOCOL_ULTRASOUND_FAST : gg.ProtocolId.GGWAVE_PROTOCOL_AUDIBLE_FAST
  return gg.encode(inst, PAIR_SOUND_PREFIX + code, protocol, 25)
}
