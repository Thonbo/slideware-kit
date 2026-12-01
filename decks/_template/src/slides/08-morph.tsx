import { useEffect, useRef, useState } from 'react'
import { gsap } from 'gsap'
import { Header } from '@components/Header'
import { Logo } from '@components/Logo'
import { useInSlideNavigation } from '@components/SlideContext'
import { dur, tok } from '../lib/motion'
import { useTheme } from '../lib/useTheme'

/**
 * Pattern: MORPH BUILD — the same three objects change position, size, shape,
 * rotation and colour between states. Each object keeps a stable key (A, B, C),
 * so GSAP tweens it from wherever it is to the next state (850 ms ease-in-out).
 * Colours are resolved from tokens at tween time, so a theme switch is respected.
 */
type Tile = { x: number; y: number; scale: number; rotation: number; radius: number; color: string }
const STATES: { caption: string; tiles: Record<'A' | 'B' | 'C', Tile> }[] = [
  {
    caption: 'State 1: three squares in a row',
    tiles: {
      A: { x: -420, y: 0, scale: 1, rotation: 0, radius: 24, color: '--color-emphasis' },
      B: { x: 0, y: 0, scale: 1, rotation: 0, radius: 24, color: '--color-accent-400' },
      C: { x: 420, y: 0, scale: 1, rotation: 0, radius: 24, color: '--color-text-primary' },
    },
  },
  {
    caption: 'State 2: they become circles in a cluster',
    tiles: {
      A: { x: -110, y: 70, scale: 1.2, rotation: 90, radius: 120, color: '--color-text-primary' },
      B: { x: 110, y: 70, scale: 1.2, rotation: 180, radius: 120, color: '--color-emphasis' },
      C: { x: 0, y: -70, scale: 1.2, rotation: 270, radius: 120, color: '--color-accent-400' },
    },
  },
  {
    caption: 'State 3: one large diamond, two small',
    tiles: {
      A: { x: -480, y: 0, scale: 0.55, rotation: 45, radius: 8, color: '--color-accent-400' },
      B: { x: 0, y: 0, scale: 1.5, rotation: 135, radius: 8, color: '--color-emphasis' },
      C: { x: 480, y: 0, scale: 0.55, rotation: 225, radius: 8, color: '--color-text-primary' },
    },
  },
]
const KEYS = ['A', 'B', 'C'] as const

export default function MorphSlide() {
  const [step, setStep] = useState(0)
  const refs = useRef<Record<string, HTMLDivElement | null>>({})
  const busy = useRef(false)
  const theme = useTheme()

  const toState = (i: number, animate: boolean) => {
    for (const k of KEYS) {
      const t = STATES[i].tiles[k]
      const vars = { x: t.x, y: t.y, scale: t.scale, rotation: t.rotation, borderRadius: t.radius, backgroundColor: tok(t.color) }
      const el = refs.current[k]
      if (!el) continue
      if (!animate) gsap.set(el, vars)
      else gsap.to(el, { ...vars, duration: dur(0.85), ease: 'power2.inOut', overwrite: true, onComplete: () => { busy.current = false } })
    }
    gsap.to('.morph-caption', { opacity: (n: number) => (n === i ? 1 : 0), duration: dur(0.3), ease: 'none' })
  }

  // Initial state, and re-resolve colours when the theme changes.
  useEffect(() => {
    toState(step, false)
    gsap.set('.morph-caption', { opacity: (n: number) => (n === step ? 1 : 0) })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [theme.id])
  useEffect(() => () => { gsap.killTweensOf(Object.values(refs.current)); gsap.killTweensOf('.morph-caption') }, [])

  const go = (to: number) => {
    busy.current = true
    if (dur(1) === 0) busy.current = false
    setStep(to)
    toState(to, true)
  }

  useInSlideNavigation({
    next: () => {
      if (busy.current) return true
      if (step >= STATES.length - 1) return false
      go(step + 1)
      return true
    },
    prev: () => {
      if (busy.current) return true
      if (step <= 0) return false
      go(step - 1)
      return true
    },
  })

  return (
    <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', width: '100%', height: '100%', padding: 120, gap: 32 }}>
      <Header label="Build: morph" heading="One object, three states" size="subheading" />
      <div style={{ position: 'relative', flex: 1, minHeight: 0 }}>
        {KEYS.map(k => (
          <div
            key={k}
            ref={el => { refs.current[k] = el }}
            style={{ position: 'absolute', left: '50%', top: '50%', width: 200, height: 200, marginLeft: -100, marginTop: -100 }}
          />
        ))}
      </div>
      <div style={{ position: 'relative', height: 42 }}>
        {STATES.map(s => (
          <div key={s.caption} className="morph-caption" style={{ position: 'absolute', left: 0, top: 0, opacity: 0, fontFamily: 'var(--font-sans)', fontSize: 'var(--text-label)', color: 'var(--color-text-secondary)' }}>
            {s.caption}
          </div>
        ))}
      </div>
      <Logo />
    </div>
  )
}
