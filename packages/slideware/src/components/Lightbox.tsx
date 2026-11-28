import { useEffect } from 'react'

export type LightboxItem = { src: string; alt: string }

/**
 * Lightbox — full-size view of a slide's thumbnails, with arrows to walk the
 * set and Esc (or a click on the scrim) to close.
 *
 * It lives outside the GSAP stage on purpose. The stage is transformed for the
 * card transitions, and a transformed ancestor makes itself the containing
 * block for `position: fixed` descendants — an overlay rendered inside a card
 * would be trapped in that card's box and would move with it.
 *
 * While this is open, DeckStage pauses the deck controller, so the arrow keys
 * belong to the gallery rather than to the deck. The handler here is bound to
 * the window in the capture phase for the same reason: the engine's own key
 * listener must not also see the event.
 */
export function Lightbox({ items, index, onIndex, onClose }: {
  items: LightboxItem[]
  index: number
  onIndex: (i: number) => void
  onClose: () => void
}) {
  const count = items.length
  const go = (delta: number) => onIndex((index + delta + count) % count)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(); return }
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === ' ') {
        e.preventDefault(); e.stopPropagation(); go(1); return
      }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault(); e.stopPropagation(); go(-1)
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [index, count])

  const item = items[index]
  if (!item) return null

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Enlarged image"
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 300,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
        // Tight: every pixel of chrome here is a pixel off the image. These
        // sketches are 16:10 in a 16:9 viewport, so height is always the
        // binding constraint and the only way to make them bigger is to give
        // the column back its vertical space.
        padding: '20px 24px',
        background: 'color-mix(in srgb, #2c3a42 92%, transparent)',  /* charcoal, not black */
        backdropFilter: 'blur(8px)',
      }}
    >
      <img
        src={item.src}
        alt={item.alt}
        onClick={(e) => e.stopPropagation()}
        style={{
          maxWidth: 'min(2000px, 96vw)',
          maxHeight: 'calc(100vh - 108px)',
          objectFit: 'contain',
          borderRadius: 24,
          boxShadow: '0 40px 120px rgba(0,0,0,.45)',
          filter: 'grayscale(1)',
        }}
      />

      <p
        onClick={(e) => e.stopPropagation()}
        style={{
          margin: 0,
          maxWidth: 'min(1200px, 88vw)',
          textAlign: 'center',
          font: '400 18px/26px Poppins, system-ui, sans-serif',
          color: 'rgba(255,255,255,.82)',
        }}
      >
        {item.alt}
      </p>

      {count > 1 && (
        <>
          <Arrow side="left" onClick={(e) => { e.stopPropagation(); go(-1) }} />
          <Arrow side="right" onClick={(e) => { e.stopPropagation(); go(1) }} />
          <p style={{
            margin: 0,
            font: '500 14px/1 Poppins, system-ui, sans-serif',
            letterSpacing: '.08em',
            color: 'rgba(255,255,255,.55)',
          }}>
            {index + 1} / {count}
          </p>
        </>
      )}

      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); onClose() }}
        aria-label="Close"
        style={{ ...chrome, top: 20, right: 24, width: 52, height: 52 }}
      >
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor"
             strokeWidth="2" strokeLinecap="round">
          <path d="M6 6 L18 18 M18 6 L6 18" />
        </svg>
      </button>
    </div>
  )
}

const chrome: React.CSSProperties = {
  position: 'fixed',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  borderRadius: 999,
  border: '1px solid rgba(255,255,255,.22)',
  background: 'rgba(255,255,255,.10)',
  color: '#fff',
  cursor: 'pointer',
  transition: 'background 140ms ease',
}

function Arrow({ side, onClick }: {
  side: 'left' | 'right'
  onClick: (e: React.MouseEvent) => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={side === 'left' ? 'Previous image' : 'Next image'}
      style={{
        ...chrome,
        top: '50%',
        transform: 'translateY(-50%)',
        [side]: 20,
        width: 64,
        height: 64,
      }}
    >
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor"
           strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d={side === 'left' ? 'M15 5 L8 12 L15 19' : 'M9 5 L16 12 L9 19'} />
      </svg>
    </button>
  )
}
