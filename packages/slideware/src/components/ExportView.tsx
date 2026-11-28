import React, { Suspense } from 'react'
import { slides } from '@presentation/slide-registry'
import { SlideBackground } from '@components/SlideBackground'

/**
 * ExportView — clean single-slide renderer for Figma export.
 *
 * Routes:
 *   /export          → index: list of all slides as links
 *   /export?slide=N  → renders slide N, full viewport, no chrome, no animations
 */
export function ExportView() {
  const params = new URLSearchParams(window.location.search)
  const slideParam = params.get('slide')
  const initialIndex = slideParam !== null ? parseInt(slideParam, 10) : null

  const [slideIndex, setSlideIndex] = React.useState<number | null>(initialIndex)

  // Expose a global so the capture script can advance slides without reload
  React.useEffect(() => {
    ;(window as any).__setExportSlide = (n: number | null) => setSlideIndex(n)
    return () => { delete (window as any).__setExportSlide }
  }, [])

  // ── Index page ──────────────────────────────────────────────────────────
  if (slideIndex === null) {
    return (
      <div
        style={{
          background: '#0a0a0a',
          minHeight: '100vh',
          padding: '48px 64px',
          fontFamily: 'var(--font-mono)',
        }}
      >
        <h1
          style={{
            color: 'var(--color-text-primary)',
            fontSize: 'var(--text-xl)',
            marginBottom: '8px',
          }}
        >
          Export index
        </h1>
        <p
          style={{
            color: 'var(--color-text-muted)',
            fontSize: 'var(--text-sm)',
            marginBottom: '40px',
          }}
        >
          {slides.length} slides — click to open, or navigate by ?slide=N
        </p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {slides.map((slide, i) => (
            <a
              key={slide.id}
              href={`?slide=${i}`}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '16px',
                padding: '12px 16px',
                background: 'var(--color-surface-raised)',
                border: '1px solid var(--color-border)',
                borderRadius: 'var(--radius-md)',
                color: 'var(--color-text-primary)',
                textDecoration: 'none',
                fontSize: 'var(--text-sm)',
                transition: 'border-color 0.15s',
              }}
            >
              <span style={{ color: 'var(--color-text-muted)', minWidth: '2ch' }}>
                {String(i).padStart(2, '0')}
              </span>
              <span>{slide.id}</span>
              <span style={{ color: 'var(--color-text-muted)', marginLeft: 'auto', fontSize: 'var(--text-label)' }}>
                {slide.type} · {slide.performance.weight}
              </span>
            </a>
          ))}
        </div>
      </div>
    )
  }

  // ── Single slide ─────────────────────────────────────────────────────────
  const slide = slides[slideIndex]
  if (!slide) {
    return (
      <div style={{ background: '#0a0a0a', color: '#fff', padding: 40, fontFamily: 'monospace' }}>
        Slide {slideIndex} not found. Total: {slides.length}
      </div>
    )
  }

  const Component = React.lazy(slide.component)

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'var(--card-background)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
      }}
    >
      {/* Same atmospheric background as SlideCard */}
      <SlideBackground />

      {/* Slide content */}
      <div
        style={{
          position: 'relative',
          zIndex: 1,
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Suspense fallback={null}>
          <Component />
        </Suspense>
      </div>
    </div>
  )
}
