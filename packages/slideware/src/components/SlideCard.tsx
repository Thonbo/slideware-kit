import React, { Suspense, useMemo, useRef, useEffect, useState } from 'react'
import type { SlideRegistryEntry } from '@engine/types'
import { SlideBackground } from './SlideBackground'
import { SlideContext } from './SlideContext'
import { BRAND } from '@deck/brand'

/**
 * Card shape, per deck (BRAND.cardFit):
 *   'fill'  (default) the card fills the stage at any window shape and the 16:9
 *           content is scaled inside it — full-bleed slides use useSlideArea().
 *   'fixed' the card is always exactly 16:9, sized from the stage height, so it
 *           frames the 1920x1080 artwork exactly (baseline-grid decks).
 */
const CARD_FIT = (BRAND as { cardFit?: 'fill' | 'fixed' }).cardFit ?? 'fill'

const DESIGN_W = 1920
const DESIGN_H = 1080

interface SlideCardProps {
  slide: SlideRegistryEntry
  index: number
  isActive: boolean
}

/**
 * SlideCard — the shell that wraps each slide's content.
 *
 * Content is authored at 1920x1080 and scaled to fit the card container, which
 * fills the stage (same as the UX Nordic deck).
 * This component owns the DOM node that GSAP animates.
 *
 * Structure:
 *   [outer wrapper — GSAP target, data-card-index]
 *     [edge shadow — gradient that bleeds above the card for overlap depth]
 *     [clipped inner — overflow:hidden, border-radius, holds content]
 */
/** Margin between the card and the edge of the stage, on every side. */
const STAGE_INSET = CARD_FIT === 'fixed' ? 25 : 24 // LH's fixed cards used 25

export function SlideCard({ slide, index, isActive }: SlideCardProps) {
  const Component = useMemo(() => React.lazy(slide.component), [slide.id])
  const containerRef = useRef<HTMLDivElement>(null)
  const outerRef = useRef<HTMLDivElement>(null)
  const [box, setBox] = useState<{ left: number; top: number; width: number; height: number } | null>(null)
  const [scale, setScale] = useState(1)
  const [area, setArea] = useState({ w: DESIGN_W, h: DESIGN_H })

  useEffect(() => {
    const el = containerRef.current
    if (!el) return

    const update = () => {
      const w = el.clientWidth
      const h = el.clientHeight
      const s = Math.min(w / DESIGN_W, h / DESIGN_H)
      setScale(s)
      setArea({ w: Math.round(w / s), h: Math.round(h / s) })
    }

    update()
    const observer = new ResizeObserver(update)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  // 'fixed' cards: 16:9 box from the stage height, width only as a guard.
  useEffect(() => {
    if (CARD_FIT !== 'fixed') return
    const stage = outerRef.current?.parentElement
    if (!stage) return
    const update = () => {
      const availH = stage.clientHeight - STAGE_INSET * 2
      const availW = stage.clientWidth - STAGE_INSET * 2
      let height = availH
      let width = (height * DESIGN_W) / DESIGN_H
      if (width > availW) {
        width = availW
        height = (width * DESIGN_H) / DESIGN_W
      }
      setBox({ width, height, left: (stage.clientWidth - width) / 2, top: (stage.clientHeight - height) / 2 })
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(stage)
    return () => observer.disconnect()
  }, [])

  const ctx = useMemo(() => ({ isActive, area }), [isActive, area])

  return (
    <div
      ref={outerRef}
      data-card-index={index}
      data-slide-id={slide.id}
      aria-hidden={!isActive}
      style={CARD_FIT === 'fixed' && box ? {
        position: 'absolute',
        left: box.left,
        top: box.top,
        width: box.width,
        height: box.height,
      } : {
        // Like the UX Nordic deck: the card fills the stage (any window shape)
        // and the 1920x1080 content is scaled to fit inside it, centred. Left and
        // top are set with inset rather than transforms, because transform
        // belongs to the transition engine.
        position: 'absolute',
        inset: STAGE_INSET,
      }}
    >
      {/* Clipped card — overflow hidden + border radius */}
      <div
        data-card-clip
        ref={containerRef}
        style={{
          position: 'absolute',
          inset: 0,
          borderRadius: 'var(--card-radius)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: 'var(--color-neutral-100)',
          overflow: 'hidden',
          zIndex: 1,
        }}
      >
        <SlideBackground />

        {/* Scaled content layer — 1920x1080 design, scaled to fit */}
        <div
          style={{
            position: 'relative',
            zIndex: 1,
            width: DESIGN_W,
            height: DESIGN_H,
            flexShrink: 0,
            transform: `scale(${scale})`,
            transformOrigin: 'center center',
          }}
        >
          <SlideContext.Provider value={ctx}>
            <Suspense fallback={<SlideLoader />}>
              <Component />
            </Suspense>
          </SlideContext.Provider>
        </div>
      </div>
    </div>
  )
}

function SlideLoader() {
  return (
    <div
      style={{
        color: 'var(--color-text-muted)',
        fontSize: 28,
        fontFamily: 'var(--font-mono)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        height: '100%',
      }}
    >
      loading…
    </div>
  )
}
