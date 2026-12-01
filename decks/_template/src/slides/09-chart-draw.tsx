import { useEffect, useRef, useState } from 'react'
import { gsap } from 'gsap'
import { Header } from '@components/Header'
import { Logo } from '@components/Logo'
import { useInSlideNavigation } from '@components/SlideContext'
import { dur } from '../lib/motion'

/**
 * Pattern: CHART THAT DRAWS IN — one paused GSAP timeline with a label per step.
 * Next tweens to s1 (bars rise, staggered), then s2 (line draws, values fade in).
 * Previous tweens back. Transform, opacity and stroke-dashoffset only.
 */
const DATA = [34, 52, 47, 71, 88]
const LABELS = ['Q1', 'Q2', 'Q3', 'Q4', 'Q5']
const W = 1680, H = 440, BASE = 380, MAX = 300, COL = 336, BAR = 160
const bx = (i: number) => COL * i + (COL - BAR) / 2
const cx = (i: number) => COL * i + COL / 2
const cy = (v: number) => BASE - (v / 100) * MAX
const LINE = DATA.map((v, i) => `${i ? 'L' : 'M'}${cx(i)} ${cy(v)}`).join(' ')

export default function ChartDrawSlide() {
  const root = useRef<HTMLDivElement>(null)
  const tl = useRef<gsap.core.Timeline | null>(null)
  const [step, setStep] = useState(0)

  useEffect(() => {
    const ctx = gsap.context(() => {
      const t = gsap.timeline({ paused: true })
      t.addLabel('s0')
        .fromTo('.bar', { scaleY: 0 }, { scaleY: 1, duration: dur(0.7), ease: 'power2.out', stagger: dur(0.12) }, 's0')
        .addLabel('s1')
        .fromTo('.line', { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: dur(1), ease: 'power1.inOut' }, 's1')
        .fromTo('.dot, .val', { opacity: 0 }, { opacity: 1, duration: dur(0.3), ease: 'none', stagger: dur(0.15) }, 's1+=0.3')
        .addLabel('s2')
      gsap.set('.bar', { scaleY: 0 })
      gsap.set('.line', { strokeDashoffset: 1 })
      gsap.set('.dot, .val', { opacity: 0 })
      tl.current = t
    }, root)
    return () => ctx.revert()
  }, [])

  const goto = (n: number) => {
    setStep(n)
    tl.current?.tweenTo(`s${n === 0 ? 0 : n}`, { ease: 'none' })
  }

  useInSlideNavigation({
    next: () => {
      if (tl.current?.isActive()) return true
      if (step >= 2) return false
      // s0 is the empty state; step 1 plays 's0'→'s1', step 2 plays 's1'→'s2'
      goto(step + 1)
      return true
    },
    prev: () => {
      if (tl.current?.isActive()) return true
      if (step <= 0) return false
      goto(step - 1)
      return true
    },
  })

  return (
    <div ref={root} style={{ position: 'relative', display: 'flex', flexDirection: 'column', width: '100%', height: '100%', padding: 120, gap: 32 }}>
      <Header label="Build: chart" heading="A chart that draws in" size="subheading" />
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ flex: 1, minHeight: 0 }} preserveAspectRatio="xMinYMid meet" role="img" aria-label="Bar chart with a line over it">
        {DATA.map((v, i) => (
          <g key={i}>
            <rect className="bar" x={bx(i)} y={cy(v)} width={BAR} height={BASE - cy(v)} rx={12} fill="var(--color-accent-400)" style={{ transformBox: 'fill-box', transformOrigin: '50% 100%' }} />
            <text x={cx(i)} y={H - 4} textAnchor="middle" fontSize={28} fill="var(--color-text-secondary)" style={{ fontFamily: 'var(--font-sans)' }}>{LABELS[i]}</text>
          </g>
        ))}
        <path className="line" d={LINE} pathLength={1} strokeDasharray={1} fill="none" stroke="var(--color-emphasis)" strokeWidth={8} strokeLinecap="round" strokeLinejoin="round" />
        {DATA.map((v, i) => (
          <g key={i}>
            <circle className="dot" cx={cx(i)} cy={cy(v)} r={14} fill="var(--color-emphasis)" />
            <text className="val" x={cx(i)} y={cy(v) - 32} textAnchor="middle" fontSize={28} fontWeight={700} fill="var(--color-text-primary)" style={{ fontFamily: 'var(--font-sans)' }}>{v}</text>
          </g>
        ))}
      </svg>
      <Logo />
    </div>
  )
}
