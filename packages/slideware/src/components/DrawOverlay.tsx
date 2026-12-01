import { useEffect, useRef, useState } from 'react'

/**
 * DrawOverlay — a pen over the whole screen. Shift+P turns it on and off (P alone is the mouse laser).
 *
 * It sits on the browser window, not on the moving slide, so a stroke stays put
 * while you talk and is wiped when the slide changes, the pen is switched off,
 * or you press E (or Delete / Backspace). Mouse, touch and stylus all draw.
 * While the pen is on, clicks draw instead of advancing; arrow keys still move
 * through the deck.
 */

type Point = { x: number; y: number }
type Stroke = Point[]

const INK = '#E5232E'
const WIDTH = 5

/** Canvas pixels: the screen's own, capped (a 4K TV gains nothing past this for pen strokes). */
const MAX_W = 2560
const penScale = () => Math.min(window.devicePixelRatio || 1, MAX_W / Math.max(1, window.innerWidth))

export function DrawOverlay({ resetKey, suspended }: { resetKey: number; suspended: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const strokes = useRef<Stroke[]>([])
  const current = useRef<Stroke | null>(null)
  const [on, setOn] = useState(false)
  const [hint, setHint] = useState(false)

  const paint = () => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    const dpr = penScale()
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.strokeStyle = INK
    ctx.fillStyle = INK
    ctx.lineWidth = WIDTH
    ctx.shadowColor = 'rgba(0,0,0,0.35)'
    ctx.shadowBlur = 4
    for (const s of strokes.current) {
      if (s.length === 1) {
        ctx.beginPath()
        ctx.arc(s[0].x, s[0].y, WIDTH / 2, 0, Math.PI * 2)
        ctx.fill()
        continue
      }
      ctx.beginPath()
      ctx.moveTo(s[0].x, s[0].y)
      for (let i = 1; i < s.length - 1; i++) {
        // smooth the line through midpoints so fast strokes do not look jagged
        const mx = (s[i].x + s[i + 1].x) / 2
        const my = (s[i].y + s[i + 1].y) / 2
        ctx.quadraticCurveTo(s[i].x, s[i].y, mx, my)
      }
      ctx.lineTo(s[s.length - 1].x, s[s.length - 1].y)
      ctx.stroke()
    }
  }

  const clear = () => {
    strokes.current = []
    current.current = null
    paint()
  }

  // Size the canvas to the window (and redraw, since resizing wipes it).
  useEffect(() => {
    const fit = () => {
      const canvas = canvasRef.current
      if (!canvas) return
      const dpr = penScale()
      canvas.width = Math.round(window.innerWidth * dpr)
      canvas.height = Math.round(window.innerHeight * dpr)
      paint()
    }
    fit()
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [])

  // A new slide starts with a clean screen.
  useEffect(() => { clear() }, [resetKey])

  // The blank screen (B) takes the pen away too.
  useEffect(() => { if (suspended) { setOn(false); clear() } }, [suspended])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable) return
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if ((e.key === 'p' || e.key === 'P') && e.shiftKey) {
        e.preventDefault()
        setOn(v => !v)
        return
      }
      if (!on) return
      if (e.key === 'e' || e.key === 'E' || e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault()
        clear()
      } else if (e.key === 'Escape') {
        setOn(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [on])

  // Switching the pen off wipes the screen; switching it on shows a short hint.
  useEffect(() => {
    if (!on) { clear(); setHint(false); return }
    setHint(true)
    const id = window.setTimeout(() => setHint(false), 2600)
    return () => window.clearTimeout(id)
  }, [on])

  const down = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    current.current = [{ x: e.clientX, y: e.clientY }]
    strokes.current.push(current.current)
    paint()
  }
  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!current.current) return
    current.current.push({ x: e.clientX, y: e.clientY })
    paint()
  }
  const up = () => { current.current = null }

  return (
    <>
      <canvas
        ref={canvasRef}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        aria-hidden="true"
        style={{
          position: 'fixed',
          inset: 0,
          width: '100vw',
          height: '100vh',
          zIndex: 300,
          pointerEvents: on ? 'auto' : 'none',
          cursor: on ? 'crosshair' : 'default',
          touchAction: 'none',
        }}
      />
      {hint && (
        <div
          role="status"
          style={{
            position: 'fixed',
            left: '50%',
            top: 24,
            transform: 'translateX(-50%)',
            zIndex: 301,
            padding: '8px 14px',
            borderRadius: 999,
            background: 'rgba(20,22,26,0.82)',
            color: '#fff',
            font: '600 14px/1.2 system-ui, sans-serif',
            pointerEvents: 'none',
          }}
        >
          Pen on — E clears, Shift+P stops
        </div>
      )}
    </>
  )
}
