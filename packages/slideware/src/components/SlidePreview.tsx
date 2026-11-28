import React, { Suspense, useEffect, useState } from 'react'
import { slides } from '@presentation/slide-registry'
import { SlideBackground } from './SlideBackground'
import { SlideContext } from './SlideContext'
import { IconSprite } from './IconSprite'
import TitleSlide from '@slides/cover'

const DESIGN_W = 1920
const DESIGN_H = 1080

/**
 * SlidePreview — one slide on its own, scaled to fit the window like a deck card.
 * Open with ?preview=SLIDE_ID (a registry id, or "cover"). No deck chrome, no
 * transitions — useful for checking a slide at any window size. Like a deck card it fills
 * the window and tells the slide how big that is (`SlideContext.area`).
 */
export function SlidePreview({ slideId }: { slideId: string }) {
  const [scale, setScale] = useState(1)
  const [area, setArea] = useState({ w: DESIGN_W, h: DESIGN_H })

  useEffect(() => {
    const update = () => {
      const s = Math.min(window.innerWidth / DESIGN_W, window.innerHeight / DESIGN_H)
      setScale(s)
      setArea({ w: Math.round(window.innerWidth / s), h: Math.round(window.innerHeight / s) })
    }
    update()
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [])

  const slide = slides.find((s) => s.id === slideId)
  const isCover = slideId === 'cover'

  if (!slide && !isCover) {
    return <div style={{ padding: 24, fontFamily: 'var(--font-mono)' }}>slide not found: {slideId}</div>
  }

  const Component = isCover ? TitleSlide : React.lazy(slide!.component)

  return (
    <div style={{ position: 'fixed', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#111', overflow: 'hidden' }}>
      <IconSprite />
      <div
        style={{
          position: 'relative',
          width: DESIGN_W,
          height: DESIGN_H,
          flexShrink: 0,
          transform: `scale(${scale})`,
          transformOrigin: 'center center',
          background: isCover ? 'var(--stage-background)' : 'var(--card-background)',
        }}
      >
        {!isCover && <SlideBackground />}
        <div style={{ position: 'relative', zIndex: 1, width: '100%', height: '100%' }}>
          <SlideContext.Provider value={{ isActive: true, area }}>
            <Suspense fallback={null}>
              <Component />
            </Suspense>
          </SlideContext.Provider>
        </div>
      </div>
    </div>
  )
}
