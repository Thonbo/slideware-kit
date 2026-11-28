import { useState } from 'react'
import { useInSlideNavigation } from '@components/SlideContext'
import { Logo } from '@components/Logo'

/**
 * Pattern: BUILDS — Next/Prev reveal items before the deck moves on.
 * Reference implementation of useInSlideNavigation; see engine/IN_SLIDE_NAVIGATION.md.
 */
const ITEMS = ['First point', 'Second point', 'Third point']

export default function BuildsSlide() {
  const [step, setStep] = useState(0)

  useInSlideNavigation({
    next: () => {
      if (step >= ITEMS.length) return false
      setStep(v => v + 1)
      return true
    },
    prev: () => {
      if (step <= 0) return false
      setStep(v => v - 1)
      return true
    },
  })

  return (
    <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', justifyContent: 'center', width: '100%', height: '100%', padding: 120, gap: 40 }}>
      <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 'var(--text-subheading)', lineHeight: 'var(--leading-display)', margin: 0 }}>
        Builds before slides
      </h2>
      {ITEMS.map((text, i) => (
        <div
          key={text}
          style={{
            fontFamily: 'var(--font-sans)',
            fontSize: 'var(--text-body)',
            opacity: step > i ? 1 : 0,
            transform: step > i ? 'none' : 'translateY(16px)',
            transition: 'opacity var(--duration-normal) var(--ease-out), transform var(--duration-normal) var(--ease-out)',
          }}
        >
          {text}
        </div>
      ))}
      <Logo />
    </div>
  )
}
