import { useEffect, useRef } from 'react'
import type { PointerMessage } from '@engine/presenter-sync'

/**
 * LaserOverlay — the phone's air pointer: a laser dot with a short fading
 * trail, over the whole window (like the pen). The speaker app sends it while
 * the presenter holds "Point"; see docs/air-pointer.md for the behaviour.
 *
 * Positions arrive in batches (~20 messages a second, a few ~60 Hz samples
 * each) and are played back one sample per frame, so the dot moves smoothly
 * even though the network delivers in bursts. The trail fades by time, not
 * length: a still dot is a clean dot, a sweep leaves a comet tail.
 *
 * It never strands a lit dot on the projector: a release message, a quiet
 * stream (QUIET_MS) or the blank screen all put it away.
 */

const COLOR: [number, number, number] = [255, 42, 42]
/** Dot diameter as a share of the window height. */
const SIZE = 0.018
const DEFAULT_TRAIL_MS = 350
const FADE_OUT_MS = 220
/** No pointer message for this long while "down" → treat as released. */
const QUIET_MS = 700
/** Samples allowed to wait; beyond that jump to the newest (a late position is worth nothing). */
const MAX_QUEUE = 2
/** Canvas pixels: the screen's own, capped (a 4K TV gains nothing past this for a dot and its trail). */
const MAX_W = 2560
const scaleOf = () => Math.min(window.devicePixelRatio || 1, MAX_W / Math.max(1, window.innerWidth))

type Sample = { x: number; y: number; t: number }

export function LaserOverlay({
  subscribe,
  suspended,
}: {
  subscribe: (fn: (m: PointerMessage) => void) => () => void
  suspended: boolean
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const glowRef = useRef<HTMLCanvasElement>(null)
  const suspendedRef = useRef(suspended)
  suspendedRef.current = suspended

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    const glowCanvas = glowRef.current
    const gctx = glowCanvas?.getContext('2d')
    if (!canvas || !ctx || !glowCanvas || !gctx) return

    const queue: Array<[number, number]> = []
    let trail: Sample[] = []
    let last: [number, number] | null = null
    let down = false
    let releaseQueued = false
    let releasedAt = -Infinity
    let heardAt = 0
    let trailMs = DEFAULT_TRAIL_MS
    let raf = 0
    let idle = true
    // Brightness: 1 for the laser, fading out as an early saber's power rises
    // (the saber's tip fades in over the same range), so 0–20% is a crossfade, not a cut.
    let level = 1
    let levelTarget = 1
    let lastFrame = 0

    const fit = () => {
      const dpr = scaleOf()
      for (const c of [canvas, glowCanvas]) {
        c.width = Math.round(window.innerWidth * dpr)
        c.height = Math.round(window.innerHeight * dpr)
      }
    }
    fit()
    window.addEventListener('resize', fit)

    const release = (now: number) => {
      if (!down) return
      down = false
      releaseQueued = false
      queue.length = 0
      releasedAt = now
    }

    const frame = (now: number) => {
      raf = 0
      const dt = lastFrame ? Math.min(100, now - lastFrame) : 16.7
      lastFrame = now
      level += (levelTarget - level) * (1 - Math.exp(-dt / 400))
      const W = window.innerWidth
      const H = window.innerHeight
      const dpr = scaleOf()
      for (const g of [ctx, gctx]) {
        g.setTransform(dpr, 0, 0, dpr, 0, 0)
        g.clearRect(0, 0, W, H)
      }

      if (suspendedRef.current) release(now)
      if (down && now - heardAt > QUIET_MS) release(now)

      // Play back one sample per frame; skip ahead if the queue has piled up.
      if (down) {
        if (queue.length > MAX_QUEUE) queue.splice(0, queue.length - 1)
        const next = queue.shift()
        if (next) {
          last = next
          trail.push({ x: next[0], y: next[1], t: now })
        }
        if (!queue.length && releaseQueued) release(now)
      }

      const vis = (down ? 1 : 1 - (now - releasedAt) / FADE_OUT_MS) * level
      if (vis <= 0.003 || !last) {
        trail = []
        idle = true
        lastFrame = 0
        return // nothing on screen: stop the loop until the next message
      }

      const r = (SIZE * H) / 2
      const [cr, cg, cb] = COLOR
      const px = (s: { x: number; y: number }) => [s.x * W, s.y * H] as const

      // Trail: tapering, time-faded segments ending at the dot.
      trail = trail.filter(s => now - s.t < trailMs)
      const pts = [...trail, { x: last[0], y: last[1], t: now }]
      ctx.lineCap = 'butt' // round caps overlap at every sample and show as beads
      for (let i = 1; i < pts.length; i++) {
        const life = 1 - (now - pts[i].t) / trailMs
        if (life <= 0) continue
        const [ax, ay] = px(pts[i - 1])
        const [bx, by] = px(pts[i])
        ctx.strokeStyle = `rgba(${cr},${cg},${cb},${0.55 * life * life * vis})`
        ctx.lineWidth = Math.max(0.5, r * 1.3 * life)
        ctx.beginPath()
        ctx.moveTo(ax, ay)
        ctx.lineTo(bx, by)
        ctx.stroke()
      }

      // Dot: the ambient glow is additive (its own canvas: it brightens the colours
      // around it); the body and hot core are normal, so they read on white too.
      const [x, y] = px({ x: last[0], y: last[1] })
      const glow = gctx.createRadialGradient(x, y, 0, x, y, r * 3.2)
      glow.addColorStop(0, `rgba(${cr},${cg},${cb},${0.5 * vis})`)
      glow.addColorStop(1, `rgba(${cr},${cg},${cb},0)`)
      gctx.fillStyle = glow
      gctx.beginPath()
      gctx.arc(x, y, r * 3.2, 0, Math.PI * 2)
      gctx.fill()
      // The body fades out at its edge instead of stopping hard: it is light, not a sticker.
      const core = ctx.createRadialGradient(x, y, 0, x, y, r * 1.5)
      core.addColorStop(0, `rgba(255,240,240,${vis})`)
      core.addColorStop(0.3, `rgba(${cr},${cg},${cb},${vis})`)
      core.addColorStop(0.6, `rgba(${cr},${cg},${cb},${0.55 * vis})`)
      core.addColorStop(1, `rgba(${cr},${cg},${cb},0)`)
      ctx.fillStyle = core
      ctx.beginPath()
      ctx.arc(x, y, r * 1.5, 0, Math.PI * 2)
      ctx.fill()

      raf = requestAnimationFrame(frame)
    }

    const wake = () => {
      if (idle || !raf) {
        idle = false
        if (!raf) raf = requestAnimationFrame(frame)
      }
    }

    const unsubscribe = subscribe(m => {
      if (suspendedRef.current) return
      const now = performance.now()
      if (m.style === 'saber') {
        // A weak saber is still mostly the laser: keep drawing the dot, fading it
        // out as the power rises. Past ~22% the saber draws itself (SaberOverlay).
        const p = typeof m.power === 'number' ? m.power : 1
        const x = Math.min(1, Math.max(0, (p - 0.04) / 0.18))
        levelTarget = 1 - x * x * (3 - 2 * x)
        if (levelTarget <= 0.001) {
          if (down) { release(now); wake() }
          return
        }
      } else {
        levelTarget = 1
        if (typeof m.trail === 'number') trailMs = Math.min(2000, Math.max(0, m.trail))
      }
      heardAt = now
      if (!m.down) {
        // Let the queued samples finish, then fade.
        if (down) releaseQueued = true
        wake()
        return
      }
      if (!down) {
        down = true
        releaseQueued = false
        trail = [] // a fresh press starts a fresh trail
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
      window.removeEventListener('resize', fit)
      if (raf) cancelAnimationFrame(raf)
      // Never leave a dot behind (a remount would otherwise inherit the last frame).
      for (const g of [ctx, gctx]) { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, canvas.width, canvas.height) }
    }
  }, [subscribe])

  const layer = {
    position: 'fixed',
    inset: 0,
    width: '100vw',
    height: '100vh',
    zIndex: 302, // above the pen (300) and its hint (301), below the blank screen
    pointerEvents: 'none',
  } as const
  return (
    <>
      {/* the ambient glow, additive: it adds light to the slide like a real laser */}
      <canvas ref={glowRef} aria-hidden="true" style={{ ...layer, mixBlendMode: 'plus-lighter' }} />
      <canvas ref={canvasRef} aria-hidden="true" style={layer} />
    </>
  )
}
