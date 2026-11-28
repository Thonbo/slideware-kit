import { useEffect, useRef } from 'react'
import type { PointerMessage } from '@engine/presenter-sync'
import { SaberFx, CHAR_FACTOR, type SaberPoint } from './saber-fx'
import { SaberBurnSound } from './saber-burn-sound'

/**
 * SaberOverlay — the air pointer's "saber" style: the phone is a lightsaber
 * hilt and the slide is a blast door. Where it points, the blade's tip burns
 * in: a flickering white-hot contact point with a little fire around it,
 * sparks spraying off the cut, and behind it a glowing molten rift that slowly
 * closes again, shedding embers and smoke. The drawing lives in saber-fx.ts;
 * this component feeds it the phone's stream. The burn's sizzle plays from the
 * deck (saber-burn-sound.ts) while the tip is on the slide; the phone makes the
 * hum and the swings.
 *
 * Same stream handling as LaserOverlay (one sample per frame, skip ahead when
 * the queue piles up, put away on release / quiet / blank screen), except the
 * burn outlives the blade: after letting go the cut keeps closing on its own.
 */

const DEFAULT_BURN_MS = 2600
const QUIET_MS = 700
/** Samples allowed to wait; beyond that jump to the newest (a late position is worth nothing). */
const MAX_QUEUE = 2
/** Curve the cut between samples: one extra point per this much travel (screen heights), at most SUBDIV_MAX. */
const SUBDIV_STEP = 0.006
const SUBDIV_MAX = 10

/** Uniform Catmull-Rom between b and c (a and d are the neighbours). */
function catmull(a: number, b: number, c: number, d: number, t: number): number {
  const t2 = t * t
  const t3 = t2 * t
  return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t3)
}

/** A closed loop: the tip came back near where it was, this many samples ago at least. */
const LOOP_MIN_SAMPLES = 14
/** How close counts as "back" (screen heights), and the smallest loop that cuts. */
const LOOP_CLOSE = 0.03
const LOOP_MIN_LENGTH = 0.3
const LOOP_MIN_AREA = 0.008
/** Loop search looks back this many samples at most (~10 s): bounded memory and work on a long hold. */
const LOOP_HISTORY = 600
/** Power (eased) the blade needs before a loop cuts through: only from 75%. */
const LOOP_POWER = 0.75

export function SaberOverlay({
  subscribe,
  suspended,
  onLoop,
}: {
  subscribe: (fn: (m: PointerMessage) => void) => () => void
  suspended: boolean
  /** A closed loop was burnt through at cutting power: its outline, 0..1 of the window. */
  onLoop?: (poly: Array<[number, number]>) => void
}) {
  const glRef = useRef<HTMLCanvasElement>(null)
  const sparkRef = useRef<HTMLCanvasElement>(null)
  const glowRef = useRef<HTMLCanvasElement>(null)
  const suspendedRef = useRef(suspended)
  suspendedRef.current = suspended
  const onLoopRef = useRef(onLoop)
  onLoopRef.current = onLoop

  useEffect(() => {
    const glCanvas = glRef.current
    const sparkCanvas = sparkRef.current
    if (!glCanvas || !sparkCanvas) return
    // Created on the first saber message, so decks that never see one never pay for a WebGL context.
    let fx: SaberFx | null = null
    let broken = false
    const ensure = (): SaberFx | null => {
      if (fx || broken) return fx
      try {
        fx = new SaberFx(glCanvas, sparkCanvas, glowRef.current ?? undefined)
      } catch (e) {
        broken = true
        console.warn('saber pointer disabled:', e)
      }
      return fx
    }

    const queue: Array<[number, number]> = []
    let trail: SaberPoint[] = []
    let tip: { x: number; y: number } | null = null
    let down = false
    let gapNext = false
    let releaseQueued = false
    let heardAt = 0
    let burnMs = DEFAULT_BURN_MS
    // `power` is what the phone asks for; `shown` eases after it, so turning the
    // dial up swells the burn instead of snapping (and a fresh blade grows in).
    let power = 1
    let shown = 0
    let raf = 0
    let lastFrame = 0
    let along = 0
    let dragSpeed = 0
    // The last three samples actually received (not the curve points between them).
    let raw: SaberPoint[] = []
    // This stroke's fresh samples, for spotting a closed loop.
    let stroke: Array<[number, number]> = []
    const findLoop = (): Array<[number, number]> | null => {
      const a = aspect()
      const [lx, ly] = stroke[stroke.length - 1]
      for (let j = 0; j < stroke.length - LOOP_MIN_SAMPLES; j++) {
        const [x, y] = stroke[j]
        if (Math.hypot((x - lx) * a, y - ly) > LOOP_CLOSE) continue
        const poly = stroke.slice(j)
        let len = 0, area = 0
        for (let i = 0; i < poly.length; i++) {
          const [x0, y0] = poly[i], [x1, y1] = poly[(i + 1) % poly.length]
          len += Math.hypot((x1 - x0) * a, y1 - y0)
          area += (x0 * a) * y1 - (x1 * a) * y0
        }
        if (len >= LOOP_MIN_LENGTH && Math.abs(area / 2) >= LOOP_MIN_AREA) return poly
        return null // the nearest early point closes a loop too small to cut: not yet
      }
      return null
    }
    const sound = new SaberBurnSound()
    const aspect = () => window.innerWidth / Math.max(1, window.innerHeight)

    const onResize = () => fx?.fit()
    window.addEventListener('resize', onResize)

    const release = () => {
      if (!down) return
      down = false
      releaseQueued = false
      queue.length = 0
      tip = null
      gapNext = true
      dragSpeed = 0
      raw = []
      stroke = []
      sound.stop()
    }

    const frame = (now: number) => {
      raf = 0
      if (!fx) return
      const dt = lastFrame ? now - lastFrame : 16.7
      lastFrame = now

      if (suspendedRef.current) {
        // Blank screen: everything goes at once.
        release()
        trail = []
        fx.clear()
        lastFrame = 0
        return
      }
      if (down && now - heardAt > QUIET_MS) release()
      // Up slowly (~0.9 s), so a turn of the dial walks through the stages; down quicker (~0.3 s).
      shown += (power - shown) * (1 - Math.exp(-dt / (power > shown ? 900 : 300)))

      if (down) {
        if (queue.length > MAX_QUEUE) queue.splice(0, queue.length - 1)
        const next = queue.shift()
        if (next) tip = { x: next[0], y: next[1] }
        if (tip) {
          // The cut's width wanders along its length, like a blade pressed unevenly.
          const prev = trail[trail.length - 1]
          const step = prev && !gapNext ? Math.hypot((tip.x - prev.x) * aspect(), tip.y - prev.y) : 0
          along += step
          // Tip speed in screen-heights per second, smoothed, drives the sizzle.
          dragSpeed += (Math.min(1, (step / Math.max(1, dt)) * 1000 / 2.5) - dragSpeed) * 0.2
          sound.drag(dragSpeed, shown)
          const w = 1 + 0.24 * Math.sin(along * 31) + 0.14 * Math.sin(along * 83 + 1.3)
          const point: SaberPoint = { x: tip.x, y: tip.y, t: now, gap: gapNext, w }
          if (gapNext) raw = []
          // Samples arrive ~30 a second, so a fast circle would burn as a polygon.
          // Once the next sample is known, round off the segment before it.
          const at = next && raw.length === 3 ? trail.lastIndexOf(raw[2]) : -1
          if (at >= 0) {
            const [a, b, c] = raw
            const len = Math.hypot((c.x - b.x) * aspect(), c.y - b.y)
            const n = Math.min(SUBDIV_MAX, Math.floor(len / SUBDIV_STEP))
            const mid: SaberPoint[] = []
            for (let k = 1; k <= n; k++) {
              const u = k / (n + 1)
              mid.push({
                x: catmull(a.x, b.x, c.x, point.x, u),
                y: catmull(a.y, b.y, c.y, point.y, u),
                t: b.t + (c.t - b.t) * u,
                w: (b.w ?? 1) + ((c.w ?? 1) - (b.w ?? 1)) * u,
              })
            }
            trail.splice(at, 0, ...mid)
          }
          trail.push(point)
          // Only fresh samples shape the curve; a held tip repeats its last one each frame.
          if (next) {
            raw.push(point)
            if (raw.length > 3) raw.shift()
            // Closed a loop at cutting power: hand the shape over to be cut out.
            stroke.push([point.x, point.y])
            if (stroke.length > LOOP_HISTORY) stroke.splice(0, stroke.length - LOOP_HISTORY)
            if (onLoopRef.current && shown >= LOOP_POWER && stroke.length > LOOP_MIN_SAMPLES) {
              const loop = findLoop()
              if (loop) { onLoopRef.current(loop); stroke = [stroke[stroke.length - 1]] }
            }
          }
          gapNext = false
        }
        if (!queue.length && releaseQueued) release()
      }
      // Drop points whose burn has closed (keep one before the first live one as its segment start).
      let first = 0
      // A weaker blade's scorch also heals sooner.
      const life = burnMs * (0.3 + 0.7 * shown)
      // Points are kept while their char lasts (CHAR_FACTOR times the glow).
      const keep = life * CHAR_FACTOR
      while (first < trail.length - 1 && now - trail[first + 1].t > keep) first++
      if (first) trail = trail.slice(first)
      if (trail.length === 1 && now - trail[0].t > keep) trail = []

      if (fx.frame(now, dt, trail, tip, life, shown)) raf = requestAnimationFrame(frame)
      else lastFrame = 0
    }

    const wake = () => {
      if (!raf) raf = requestAnimationFrame(frame)
    }

    const unsubscribe = subscribe(m => {
      if (suspendedRef.current) return
      if (m.style !== 'saber') {
        if (down) { release(); wake() }
        return
      }
      if (!ensure()) return
      heardAt = performance.now()
      if (typeof m.trail === 'number') burnMs = Math.min(12000, Math.max(300, m.trail))
      if (typeof m.power === 'number' && Number.isFinite(m.power)) power = Math.min(1, Math.max(0.05, m.power))
      if (!m.down) {
        if (down) releaseQueued = true
        wake()
        return
      }
      if (!down) {
        down = true
        if (!trail.length) shown = Math.min(shown, 0.1) // nothing burning: the new blade grows in
        sound.start()
        releaseQueued = false
        queue.length = 0
      }
      const p = m.p ?? []
      for (let i = 0; i + 1 < p.length; i += 2) {
        const x = Math.min(1, Math.max(0, Number(p[i])))
        const y = Math.min(1, Math.max(0, Number(p[i + 1])))
        if (Number.isFinite(x) && Number.isFinite(y)) queue.push([x, y])
      }
      wake()
    })

    return () => {
      unsubscribe()
      window.removeEventListener('resize', onResize)
      if (raf) cancelAnimationFrame(raf)
      fx?.clear() // never leave a frame behind on a remount
      fx?.dispose()
      sound.dispose()
    }
  }, [subscribe])

  const layer = {
    position: 'fixed',
    inset: 0,
    width: '100vw',
    height: '100vh',
    pointerEvents: 'none',
  } as const
  return (
    <>
      {/* above the pen (300) and its hint (301), with the laser; below the blank screen */}
      <canvas ref={glRef} aria-hidden="true" style={{ ...layer, zIndex: 302 }} />
      {/* the contact's ambient bloom, additive: it brightens the slide's colours around the hot point */}
      <canvas ref={glowRef} aria-hidden="true" style={{ ...layer, zIndex: 302, mixBlendMode: 'plus-lighter' }} />
      <canvas ref={sparkRef} aria-hidden="true" style={{ ...layer, zIndex: 302, mixBlendMode: 'screen' }} />
    </>
  )
}
