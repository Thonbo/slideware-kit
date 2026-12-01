import { useEffect, useRef, useState } from 'react'
import { gsap } from 'gsap'
import { Header } from '@components/Header'
import { InfoBox } from '@components/InfoBox'
import { Logo } from '@components/Logo'
import { useInSlideNavigation } from '@components/SlideContext'
import { build } from '../motion/aeDemo'
import { dur } from '../lib/motion'

/**
 * Pattern: AFTER EFFECTS → GSAP. Layers Orb, Ring and Bar were keyframed in a
 * Bodymovin comp (decks/_template/motion/ae-sources/demo/Demo.json), converted with
 *   npm run ae -- decks/_template/motion/ae-sources/demo/Demo.json decks/_template/src/motion/aeDemo.ts --name aeDemo
 * and are driven here by build(tl, { Orb, Ring, Bar }). Never hand-edit aeDemo.ts: regenerate.
 * One click plays the comp; Previous plays it back.
 */
export default function AfterEffectsSlide() {
  const orb = useRef<HTMLDivElement>(null)
  const ringWrap = useRef<HTMLDivElement>(null)
  const ring = useRef<HTMLDivElement>(null)
  const bar = useRef<HTMLDivElement>(null)
  const tl = useRef<gsap.core.Timeline | null>(null)
  const [step, setStep] = useState(0)

  useEffect(() => {
    gsap.set(orb.current, { scale: 0 })
    gsap.set(ringWrap.current, { autoAlpha: 0 })
    const t = gsap.timeline({ paused: true })
    // The ring only exists while its keyframes run.
    t.set(ringWrap.current, { autoAlpha: 1 }, 0.2)
    build(t, { Orb: orb.current, Ring: ring.current, Bar: bar.current })
    tl.current = t
    return () => { t.kill() }
  }, [])

  const play = (forward: boolean) => {
    const t = tl.current
    if (!t) return
    setStep(forward ? 1 : 0)
    if (dur(1) === 0) { t.progress(forward ? 1 : 0); return }
    t.tweenTo(forward ? t.duration() : 0, { ease: 'none', duration: t.duration() })
  }

  useInSlideNavigation({
    next: () => {
      if (tl.current?.isActive()) return true
      if (step >= 1) return false
      play(true)
      return true
    },
    prev: () => {
      if (tl.current?.isActive()) return true
      if (step <= 0) return false
      play(false)
      return true
    },
  })

  const START_X = 200, START_Y = 310
  return (
    <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', width: '100%', height: '100%', padding: 120, gap: 32 }}>
      <Header label="Build: After Effects" heading="Keyframes in, tweens out" size="subheading" />
      <div style={{ display: 'flex', gap: 64, flex: 1, minHeight: 0 }}>
        <div style={{ position: 'relative', width: 1020, flexShrink: 0, borderRadius: 'var(--radius-lg)', background: 'var(--color-surface-raised)', border: '1px solid var(--color-border)', overflow: 'hidden' }}>
          <div ref={ringWrap} style={{ position: 'absolute', left: START_X - 60, top: START_Y - 60, width: 120, height: 120 }}>
            <div ref={ring} style={{ width: '100%', height: '100%', borderRadius: '50%', border: '8px solid var(--color-accent-400)', boxSizing: 'border-box' }} />
          </div>
          <div ref={orb} style={{ position: 'absolute', left: START_X - 60, top: START_Y - 60, width: 120, height: 120, borderRadius: '50%', background: 'var(--color-emphasis)' }} />
          <div ref={bar} style={{ position: 'absolute', left: START_X - 100, top: START_Y + 220 - 14, width: 200, height: 28, borderRadius: 14, background: 'var(--color-text-primary)' }} />
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 24, justifyContent: 'center', flex: 1 }}>
          <InfoBox number="01">Export JSON</InfoBox>
          <InfoBox number="02">npm run ae</InfoBox>
          <InfoBox number="03">Call build()</InfoBox>
        </div>
      </div>
      <Logo />
    </div>
  )
}
