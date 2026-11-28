/**
 * The saber's contact sound, played by the deck (the room's speakers), not the
 * phone. It follows the same power stages as the picture (saber-fx.ts), like a
 * laser cutter working into a painted panel:
 *
 *   ~15%+    a soft electric hum (synthesised: a low buzz, nothing near ultrasound)
 *   ~10–35%  the paint crackles as it scorches and smokes
 *   ~47%     flame catches: one ignition whoomp
 *   ~45–70%  the fire roars
 *   ~50–80%  the metal opens: the molten sizzle
 *   ~72%+    sparks shower
 *
 * Every layer loops from the first contact at zero volume and is faded in and
 * out by power, so turning the dial walks smoothly through them. The sizzle and
 * sparks also swell with how fast the tip drags. Sound effects by ElevenLabs.
 *
 * Browsers only let a page make sound after someone has interacted with it.
 * The presenter has always pressed a key or clicked on the deck by the time
 * the phone points, so resuming the context then works; if not, it stays
 * silent and the picture is unchanged.
 */
import sizzleA from './sounds/saber-burn-1.mp3'
import sizzleB from './sounds/saber-burn-2.mp3'
import crackleUrl from './sounds/saber-crackle.mp3'
import roarUrl from './sounds/saber-roar.mp3'
import sparksUrl from './sounds/saber-sparks.mp3'
import igniteUrl from './sounds/saber-ignite.mp3'

const FADE_IN = 0.05
const FADE_OUT = 0.35
/** Power where flame catches (matches saber-fx FLASH_AT). */
const IGNITE_AT = 0.47

const ramp = (p: number, a: number, b: number) => {
  const x = Math.min(1, Math.max(0, (p - a) / (b - a)))
  return x * x * (3 - 2 * x)
}

type Layer = { src: AudioBufferSourceNode; gain: GainNode }

export class SaberBurnSound {
  private ctx: AudioContext | null = null
  private loading: Promise<void> | null = null
  private master: GainNode | null = null
  private filter: BiquadFilterNode | null = null
  private bufs: Record<string, AudioBuffer> = {}
  private voice: GainNode | null = null
  private layers: Record<string, Layer> = {}
  private hum: { osc: OscillatorNode[]; gain: GainNode } | null = null
  private lastSizzle = -1
  private lastPower = 0

  private load(): Promise<void> {
    if (this.loading) return this.loading
    const ctx = (this.ctx ??= new AudioContext())
    this.filter = ctx.createBiquadFilter()
    this.filter.type = 'lowpass'
    this.filter.frequency.value = 9000
    this.master = ctx.createGain()
    this.master.gain.value = 0.8
    this.filter.connect(this.master).connect(ctx.destination)
    const files: Record<string, string> = { sizzleA, sizzleB, crackle: crackleUrl, roar: roarUrl, sparks: sparksUrl, ignite: igniteUrl }
    this.loading = Promise.all(
      Object.entries(files).map(([name, url]) =>
        fetch(url)
          .then(r => r.arrayBuffer())
          .then(b => ctx.decodeAudioData(b))
          .then(buf => { this.bufs[name] = buf }),
      ),
    ).then(() => undefined, e => console.warn('saber burn sound unavailable:', e))
    return this.loading
  }

  private loop(ctx: AudioContext, buf: AudioBuffer | undefined, out: AudioNode): Layer | null {
    if (!buf) return null
    const src = ctx.createBufferSource()
    src.buffer = buf
    src.loop = true
    src.playbackRate.value = 0.94 + Math.random() * 0.12
    const gain = ctx.createGain()
    gain.gain.value = 0
    src.connect(gain).connect(out)
    src.start(0, Math.random() * buf.duration) // random start, so contacts don't all begin the same way
    return { src, gain }
  }

  /** The tip touched the slide. */
  start(): void {
    void this.load().then(() => {
      const ctx = this.ctx
      if (!ctx || !this.filter || this.voice) return
      if (ctx.state === 'suspended') void ctx.resume().catch(() => {})
      const voice = ctx.createGain()
      voice.gain.setValueAtTime(0, ctx.currentTime)
      voice.gain.linearRampToValueAtTime(1, ctx.currentTime + FADE_IN)
      voice.connect(this.filter)
      this.voice = voice
      let take = Math.random() < 0.5 ? 0 : 1
      if (take === this.lastSizzle) take = 1 - take
      this.lastSizzle = take
      const layers: Record<string, Layer | null> = {
        sizzle: this.loop(ctx, this.bufs[take ? 'sizzleB' : 'sizzleA'], voice),
        crackle: this.loop(ctx, this.bufs.crackle, voice),
        roar: this.loop(ctx, this.bufs.roar, voice),
        sparks: this.loop(ctx, this.bufs.sparks, voice),
      }
      this.layers = Object.fromEntries(Object.entries(layers).filter(([, l]) => l)) as Record<string, Layer>
      // The hum: detuned low saws through a gentle low-pass, a mains-like buzz.
      const humGain = ctx.createGain()
      humGain.gain.value = 0
      const lp = ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.value = 900
      const osc = [110, 110.7, 220.4].map(f => {
        const o = ctx.createOscillator()
        o.type = 'sawtooth'
        o.frequency.value = f
        o.connect(lp)
        o.start()
        return o
      })
      lp.connect(humGain).connect(voice)
      this.hum = { osc, gain: humGain }
    })
  }

  /**
   * Tip speed, 0 (still) … 1 (fast drag), and `power` (0..1, eased on the deck):
   * each layer fades in and out with its stage.
   */
  drag(speed: number, power = 1): void {
    const ctx = this.ctx
    if (!ctx || !this.voice) return
    const s = Math.min(1, Math.max(0, speed))
    const p = Math.min(1, Math.max(0, power))
    const t = ctx.currentTime
    const set = (g: GainNode | undefined, v: number) => g?.gain.setTargetAtTime(v, t, 0.08)
    set(this.hum?.gain, 0.05 * ramp(p, 0.15, 0.35) * (1 - 0.7 * ramp(p, 0.45, 0.75)))
    set(this.layers.crackle?.gain, 0.7 * ramp(p, 0.1, 0.35) * (1 - 0.55 * ramp(p, 0.6, 0.9)))
    set(this.layers.roar?.gain, 0.75 * ramp(p, 0.45, 0.7))
    set(this.layers.sizzle?.gain, (0.55 + 0.45 * s) * ramp(p, 0.5, 0.8))
    set(this.layers.sparks?.gain, (0.65 + 0.25 * ramp(p, 0.9, 1)) * ramp(p, 0.72, 0.95) * (0.6 + 0.4 * s))
    this.filter?.frequency.setTargetAtTime(3000 + 9000 * Math.max(s, 0.4) * (0.4 + 0.6 * p), t, 0.08)
    // Flame catching: one whoomp on the way up.
    if (this.lastPower < IGNITE_AT && p >= IGNITE_AT) this.oneShot('ignite', 0.9)
    this.lastPower = p
  }

  private oneShot(name: string, level: number) {
    const ctx = this.ctx
    const buf = this.bufs[name]
    if (!ctx || !buf || !this.voice) return
    const src = ctx.createBufferSource()
    src.buffer = buf
    src.playbackRate.value = 0.95 + Math.random() * 0.1
    const g = ctx.createGain()
    g.gain.value = level
    src.connect(g).connect(this.voice)
    src.start()
  }

  /** The blade left the slide. */
  stop(): void {
    const ctx = this.ctx
    const voice = this.voice
    this.voice = null
    this.lastPower = 0
    if (!ctx || !voice) return
    const t = ctx.currentTime
    voice.gain.cancelScheduledValues(t)
    voice.gain.setValueAtTime(voice.gain.value, t)
    voice.gain.linearRampToValueAtTime(0, t + FADE_OUT)
    for (const l of Object.values(this.layers)) l.src.stop(t + FADE_OUT + 0.02)
    for (const o of this.hum?.osc ?? []) o.stop(t + FADE_OUT + 0.02)
    this.layers = {}
    this.hum = null
  }

  dispose(): void {
    this.stop()
    void this.ctx?.close().catch(() => {})
    this.ctx = null
  }
}
