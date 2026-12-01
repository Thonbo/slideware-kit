import { useEffect, useRef, useState } from 'react'
import type { PointerMessage } from '@engine/presenter-sync'

/**
 * The mouse as the air pointer, for rehearsing without the phone or presenting
 * from the laptop. Two ways in:
 *
 * - Press and drag while the phone is pointing (anywhere on the deck that is not
 *   a button, link, field or the pen's canvas): the mouse takes the pointer while
 *   the button is held, and the phone's movement is shut out. Only the position
 *   is taken: the laser stays exactly as the phone's dial set it (style, power,
 *   trail), and the wheel changes nothing. Let go and it goes back to the phone. With no phone pointing, the mouse never lights a laser by
 *   itself: moving, clicking and dragging do what they always did.
 * - P (or L) latches it on (P, L or Esc turns it off). Latched, the phone wins: while the
 *   phone is pointing the mouse keeps quiet, and takes over again when it lets go.
 *
 * The scroll wheel (or Shift+up/down, in 10% steps) is the power dial while either is on, like the phone's: at
 * zero it is the classic laser dot, scrolling up walks through the saber's
 * stages (it sets power instead of changing slides). The power is kept between
 * uses. It feeds the same PointerMessage stream as the phone, so LaserOverlay
 * and SaberOverlay draw and sound it exactly as they do the phone.
 */
const LASER_BELOW = 0.06
const KEEPALIVE_MS = 200 // under the overlays' 700 ms "stream went quiet" release
const WHEEL_STEP = 0.0012 // power per wheel pixel: a few flicks from laser to full
const DRAG_START_PX = 5

type Host = {
  emit: (m: PointerMessage) => void
  phonePointing: () => boolean
  /** Shut the phone's pointer stream out (true) or let it back in (false). */
  blockPhone: (block: boolean) => void
  /** The phone's laser as its dial set it (style, power, trail). */
  phoneLaser: () => { style: 'laser' | 'saber'; power: number; trail?: number }
}

export function useMouseLaser(host: Host, suspended: boolean) {
  const [latched, setLatched] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [power, setPower] = useState(0)
  const [yielded, setYielded] = useState(false)
  const hostRef = useRef(host)
  hostRef.current = host
  const powerRef = useRef(0)
  const draggingRef = useRef(false)
  const latchedRef = useRef(false)
  latchedRef.current = latched

  // L / Esc, and press-and-drag detection (always listening).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable) return
      if (e.metaKey || e.ctrlKey || e.altKey) return
      // P (without Shift: Shift+P is the pen) or L: the mouse is the laser.
      const k = e.key.toLowerCase()
      if (k === 'l' || (k === 'p' && !e.shiftKey)) { e.preventDefault(); setLatched(a => !a) }
      if (e.key === 'Escape') setLatched(false)
    }
    let start: { x: number; y: number } | null = null
    const onDown = (e: MouseEvent) => {
      if (e.button !== 0) return
      const t = e.target as HTMLElement
      if (t.closest('canvas, button, a, input, textarea, select, [role="dialog"], [contenteditable="true"]')) return
      start = { x: e.clientX, y: e.clientY }
      // While the laser is in use, a press is for pointing, never for selecting the slide's text.
      if (latchedRef.current || hostRef.current.phonePointing()) {
        e.preventDefault()
        window.getSelection()?.removeAllRanges()
      }
    }
    const onMove = (e: MouseEvent) => {
      if (!start || draggingRef.current || !(e.buttons & 1)) return
      if (Math.hypot(e.clientX - start.x, e.clientY - start.y) < DRAG_START_PX) return
      // Only to take the pointer over from the phone (or while latched): never a laser out of nowhere.
      if (!latchedRef.current && !hostRef.current.phonePointing()) { start = null; return }
      draggingRef.current = true
      hostRef.current.blockPhone(true)
      setDragging(true)
    }
    const onUp = () => {
      start = null
      if (!draggingRef.current) return
      draggingRef.current = false
      hostRef.current.blockPhone(false)
      setDragging(false)
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('mousedown', onDown)
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
    window.addEventListener('blur', onUp)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('mousedown', onDown)
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
      window.removeEventListener('blur', onUp)
      hostRef.current.blockPhone(false)
    }
  }, [])

  const on = (latched || dragging) && !suspended

  useEffect(() => {
    if (!on) return
    let x = 0.5, y = 0.5, placed = false
    const p = () => powerRef.current
    const style = (): 'saber' | 'laser' => (p() >= LASER_BELOW ? 'saber' : 'laser')
    let quiet = false
    let lastStyle: 'saber' | 'laser' = 'laser'
    const send = () => {
      if (!placed) return // no position yet: wait for the first mouse move
      // Held (dragging), the mouse owns the pointer. Latched, the phone wins.
      const phone = !draggingRef.current && hostRef.current.phonePointing()
      if (phone !== quiet) { quiet = phone; setYielded(phone) }
      if (phone) return
      if (draggingRef.current) {
        // A takeover moves the dot, nothing else: the phone's dial keeps the laser's state.
        const ph = hostRef.current.phoneLaser()
        hostRef.current.emit({ kind: 'pointer', down: true, style: ph.style, power: ph.power, trail: ph.trail, p: [x, y] })
        lastStyle = ph.style
        return
      }
      hostRef.current.emit({
        kind: 'pointer', down: true, style: style(), power: p(),
        trail: style() === 'saber' ? 2600 : 350, p: [x, y],
      })
      lastStyle = style()
    }
    const onMove = (e: MouseEvent) => {
      x = e.clientX / window.innerWidth
      y = e.clientY / window.innerHeight
      placed = true
      send()
    }
    const setP = (next: number) => {
      const was = style()
      let v = Math.min(1, Math.max(0, next))
      if (v < LASER_BELOW) v = 0
      powerRef.current = v
      // Back down to the laser: put the burn away. (Up from the laser needs nothing: the dot fades out by itself.)
      if (was === 'saber' && style() === 'laser' && !quiet) hostRef.current.emit({ kind: 'pointer', down: false, style: 'saber' })
      setPower(v)
      send()
    }
    const onWheel = (e: WheelEvent) => {
      // Ours while the mouse laser is on: power, not slides.
      e.preventDefault()
      e.stopPropagation()
      if (draggingRef.current) return // a takeover: only the phone's dial sets the power
      setP(p() - e.deltaY * WHEEL_STEP)
    }
    // Shift+up/down: power in 10% steps, like the phone's dial (ours, not the deck's, while on).
    const onKey = (e: KeyboardEvent) => {
      if (!e.shiftKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return
      e.preventDefault()
      e.stopPropagation()
      if (draggingRef.current) return
      const step = e.key === 'ArrowUp' ? 0.1 : -0.1
      setP(Math.round((p() + step) * 10) / 10)
    }
    const keepAlive = window.setInterval(send, KEEPALIVE_MS)
    window.addEventListener('mousemove', onMove)
    window.addEventListener('wheel', onWheel, { capture: true, passive: false })
    window.addEventListener('keydown', onKey, { capture: true })
    const prevCursor = document.body.style.cursor
    document.body.style.cursor = 'none'
    // No text selection while the mouse is the laser.
    const prevSelect = document.body.style.userSelect
    document.body.style.userSelect = 'none'
    window.getSelection()?.removeAllRanges()
    setPower(powerRef.current)
    return () => {
      window.clearInterval(keepAlive)
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('wheel', onWheel, { capture: true })
      window.removeEventListener('keydown', onKey, { capture: true })
      document.body.style.cursor = prevCursor
      document.body.style.userSelect = prevSelect
      setYielded(false)
      if (!quiet && placed) hostRef.current.emit({ kind: 'pointer', down: false, style: lastStyle })
    }
  }, [on])

  return { active: on, latched, dragging, power, yielded, phoneLaser: () => hostRef.current.phoneLaser() }
}
