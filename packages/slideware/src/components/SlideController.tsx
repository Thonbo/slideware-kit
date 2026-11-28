import { useEffect, useRef, useState } from 'react'
import { NavButton } from './NavButton'

interface SlideControllerProps {
  /** Zero-based index of the currently visible slide. */
  activeIndex: number
  /** Total number of slides in the deck. Used with `activeIndex` to render the counter and disable boundary buttons. */
  totalSlides: number
  /** Jump to the first slide. Triggered by the "first" button. */
  onFirst: () => void
  /** Navigate one slide backward. Triggered by the "prev" button. */
  onPrev: () => void
  /** Navigate one slide forward. Triggered by the "next" button. */
  onNext: () => void
  /** Jump to the last slide. Triggered by the "last" button. */
  onLast: () => void
  /** Jump to a slide by zero-based index. Used by the typed slide number in the counter. */
  onGoTo?: (index: number) => void
  /** Cycle to the next theme of the deck's theme registry. */
  onThemeToggle?: () => void
  /** Show the "Next Theme" pill. Off by default (see the note in the render). */
  showThemeButton?: boolean
  /** Open (or focus) the presenter's notes window. Also bound to S. */
  onPresenter?: () => void
  /** Show the "pair your phone" card (also bound to Q). */
  onPair?: () => void
  /** A phone is paired and has spoken — shown on the button. */
  isPhonePaired?: boolean
  /** The deck's published PDF (scripts/render-pdfs.mjs). No button when absent. */
  onDownloadPdf?: () => void
  /** Whether the notes window is currently open — reflected in the button title. */
  isPresenterOpen?: boolean
  /** Toggle fullscreen mode. Triggered by the maximize/minimize button. */
  onFullscreen: () => void
  /** Whether the viewport is currently in fullscreen. Controls which icon the fullscreen button shows.
   * @default false
   */
  isFullscreen?: boolean
}

/**
 * SlideController — bottom-center navigation chrome.
 *
 * Layout: [first] [prev] — counter — [next] [last] | [theme] [fullscreen]
 * Fixed bottom-center, --space-12 from bottom edge.
 */
export function SlideController({
  activeIndex,
  totalSlides,
  onFirst,
  onPrev,
  onNext,
  onLast,
  onGoTo,
  onThemeToggle,
  showThemeButton = false,
  onPresenter,
  isPresenterOpen = false,
  onPair,
  isPhonePaired = false,
  onDownloadPdf,
  onFullscreen,
  isFullscreen = false,
}: SlideControllerProps) {
  const isFirst = activeIndex === 0
  const isLast = activeIndex === totalSlides - 1

  // The counter doubles as a "go to slide" box: click it, type a number, press Enter.
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (editing) inputRef.current?.select()
  }, [editing])

  const startEditing = () => {
    if (!onGoTo) return
    setDraft(String(activeIndex + 1))
    setEditing(true)
  }
  const commit = () => {
    const n = parseInt(draft, 10)
    if (Number.isFinite(n)) onGoTo?.(Math.min(totalSlides, Math.max(1, n)) - 1)
    setEditing(false)
  }

  return (
    <nav
      className="deck-nav"
      style={{
        display: 'flex',
        gap: 16,
        alignItems: 'center',
      }}
    >
      {/* Navigation buttons — prev group */}
      <div className="deck-nav-prev" style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <NavButton icon="chevron-first" onClick={onFirst} disabled={isFirst} title="First slide" />
        <NavButton icon="chevron-left" onClick={onPrev} disabled={isFirst} title="Previous slide" />
      </div>

      {/* Slide counter — click to type a slide number and jump to it */}
      <span className="deck-nav-count" style={{
        fontFamily: 'var(--font-sans)',
        fontWeight: 'var(--font-bold)',
        fontSize: 'var(--text-label)',
        color: 'var(--color-gray-600)',
        letterSpacing: '3.36px',
        textTransform: 'uppercase',
        minWidth: 48,
        textAlign: 'center',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}>
        {editing ? (
          <input
            ref={inputRef}
            value={draft}
            inputMode="numeric"
            aria-label="Go to slide number"
            onChange={(e) => setDraft(e.target.value.replace(/\D/g, '').slice(0, 3))}
            onBlur={() => setEditing(false)}
            // Keys typed here belong to the box, not the deck: stop them reaching the
            // deck's window listener (arrows would change slide, M would open the map).
            onKeyDown={(e) => {
              e.stopPropagation()
              if (e.key === 'Enter') commit()
              else if (e.key === 'Escape') setEditing(false)
            }}
            style={{
              width: `${Math.max(2, String(totalSlides).length) + 1}ch`,
              font: 'inherit',
              letterSpacing: 'inherit',
              textAlign: 'center',
              color: 'var(--color-gray-900)',
              background: 'var(--color-surface-raised, #fff)',
              border: '1px solid var(--color-gray-400)',
              borderRadius: 6,
              padding: '2px 4px',
              outline: 'none',
            }}
          />
        ) : (
          <button
            type="button"
            onClick={startEditing}
            title={onGoTo ? 'Go to slide… (click, type a number, Enter)' : undefined}
            style={{
              all: 'unset',
              cursor: onGoTo ? 'pointer' : 'default',
              font: 'inherit',
              letterSpacing: 'inherit',
              color: 'inherit',
              textTransform: 'inherit',
            }}
          >
            {activeIndex + 1}
          </button>
        )}
        /{totalSlides}
      </span>

      {/* Navigation buttons — next group */}
      <div className="deck-nav-next" style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <NavButton icon="chevron-right" onClick={onNext} disabled={isLast} title="Next slide" />
        <NavButton icon="chevron-last" onClick={onLast} disabled={isLast} title="Last slide" />
      </div>

      {/* Divider */}
      <div className="deck-nav-divider" style={{ width: 1, height: 24, background: 'var(--color-gray-400)', margin: '0 8px', opacity: 0.3 }} />

      {/* Theme switcher: opt-in per deck (BRAND.themeSwitcher). Off by default,
          because a stray click during a client presentation repaints the whole
          deck mid-sentence. On for talks where the live switch IS the point
          (UX Nordic: the deck demonstrates its own design system). */}
      {showThemeButton && onThemeToggle && <ThemeButton onClick={onThemeToggle} />}

      {/* Notes window. S does the same thing, but a shortcut nobody has been
          told is not an affordance, and Firefox will not remember an "allow
          pop-ups" decision for a keyboard-triggered window, only a clicked one. */}
      {onPresenter && (
        <div className="deck-nav-extra">
          <NavButton
            icon="presenter"
            onClick={onPresenter}
            title={isPresenterOpen ? 'Focus the notes window (S)' : 'Open speaker notes on a second screen (S)'}
          />
        </div>
      )}

      {/* Pair a phone over the internet — the code + QR card (Q). */}
      {onPair && (
        <div className="deck-nav-extra">
          <NavButton
            icon="phone"
            onClick={onPair}
            title={isPhonePaired ? 'Phone paired — show the pairing code (Q)' : 'Pair your phone (Q)'}
          />
        </div>
      )}

      {/* The whole deck as a PDF, every build shown. */}
      {onDownloadPdf && (
        <div className="deck-nav-extra">
          <NavButton icon="download" onClick={onDownloadPdf} title="Download as PDF" />
        </div>
      )}

      {/* Fullscreen toggle */}
      <div className="deck-nav-extra">
        <NavButton
          icon={isFullscreen ? 'minimize' : 'maximize'}
          onClick={onFullscreen}
          title={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
        />
      </div>
    </nav>
  )
}

function ThemeButton({ onClick }: { onClick: () => void }) {
  const [hovered, setHovered] = useState(false)
  return (
    <button
      onClick={onClick}
      title="Switch theme"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        border: 'none',
        borderRadius: 98,
        background: hovered ? '#fff' : 'var(--color-accent-600)',
        color: hovered ? 'var(--color-accent-600)' : '#fff',
        cursor: 'pointer',
        padding: '8px 16px 8px 20px',
        fontFamily: 'var(--font-sans)',
        fontWeight: 500,
        fontSize: 16,
        lineHeight: 1.45,
        whiteSpace: 'nowrap',
        transition: 'background 150ms, color 150ms',
      }}
    >
      Next Theme
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="m9 18 6-6-6-6" />
      </svg>
    </button>
  )
}
