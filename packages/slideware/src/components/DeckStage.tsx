import { useEffect, useRef, useState } from 'react'
import { DeckController } from '@engine/deck-controller'
import { asset } from '@engine/asset'
import { BRAND } from '@deck/brand'
import type { DeckEngineState } from '@engine/types'
import * as registry from '@presentation/slide-registry'
const { slides } = registry
/** Optional `export const coverThumbnail` in the deck's registry: the cover's picture in the M map. */
const COVER_THUMBNAIL = (registry as { coverThumbnail?: string }).coverThumbnail
import { themes, DEFAULT_THEME_ID } from '@presentation/theme-registry'
import { transitionPresets } from '@engine/transition-presets'
import { SlideCard } from './SlideCard'
import { SlideController } from './SlideController'
import { Lightbox, type LightboxItem } from './Lightbox'
import { DrawOverlay } from './DrawOverlay'
import { LaserOverlay } from './LaserOverlay'
import { SaberOverlay } from './SaberOverlay'
import { useMouseLaser } from './useMouseLaser'
import { CutoutLayer, type CutoutHandle } from './CutoutLayer'
import { PairOverlay } from './PairOverlay'
import { usePresenterHost } from './usePresenterHost'
import TitleSlide from '@slides/cover'
import { SlideContext } from './SlideContext'

/**
 * DeckStage — the React wrapper around the GSAP deck engine.
 *
 * The title slide is baked into the background and counted as slide 1
 * in the navigation, but is not managed by the GSAP engine.
 * Display index = 0 means title (no cards visible).
 * Display index = 1..N maps to engine index 0..N-1.
 */
const TOTAL_DISPLAY_SLIDES = slides.length + 1 // title + card slides

/**
 * Slide links: /<deck>/#<slide-id> opens the deck on that slide, and the
 * address bar follows the deck as it moves, so any slide can be shared by
 * copying the URL. The id is the registry id, never a number: numbers shift
 * when a slide is added and differ between the cuts of one deck.
 */
function slideIndexFromHash(): number {
  const id = decodeURIComponent(window.location.hash.slice(1))
  return id ? slides.findIndex(s => s.id === id) : -1
}

export function DeckStage() {
  const stageRef = useRef<HTMLDivElement>(null)
  const controllerRef = useRef<DeckController | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const pdfUrl = usePublishedPdf()
  const [onTitle, setOnTitle] = useState(true)
  const [uiHidden, setUiHidden] = useState(false)
  // B blacks the screen out, the way a projector's blank key does — for a break,
  // a question, or anything that should pull every eye off the wall.
  const [blanked, setBlanked] = useState(false)
  const [burnPage, setBurnPage] = useState(0) // The page burn: Shift+X sets the slide alight from a random corner or side
  const [lightbox, setLightbox] = useState<{ items: LightboxItem[]; index: number } | null>(null)
  const [engineState, setEngineState] = useState<DeckEngineState>({
    activeIndex: 0,
    prevIndex: null,
    direction: null,
    isTransitioning: false,
    targetIndex: null,
    globalTheme: DEFAULT_THEME_ID,
    safeMode: false,
  })

  // Display index: 0 = title, 1+ = card slides
  const displayIndex = onTitle ? 0 : engineState.activeIndex + 1

  useEffect(() => {
    if (!stageRef.current) return

    const controller = new DeckController(stageRef.current, slides, {
      initialTheme: DEFAULT_THEME_ID,
      themes,
      transitionPresets,
    })

    controller.setSpeed(1.18)
    // Start paused — title is showing, engine input disabled
    controller.pause()
    controller.hideAll()

    controllerRef.current = controller
    const unsub = controller.onStateChange(setEngineState)

    // Opened with #slide-id: skip the title and land on that slide.
    const start = slideIndexFromHash()
    if (start >= 0) {
      setOnTitle(false)
      controller.revealAt(start)
      controller.resume()
    }

    return () => {
      unsub()
      controller.destroy()
    }
  }, [])

  // Leave title → show first card
  const leaveTitle = () => {
    const c = controllerRef.current
    if (!c) return
    setOnTitle(false)
    c.revealAt(0)
    c.resume()
  }

  // Return to title → animate the active card out, then hide
  const enterTitle = () => {
    const c = controllerRef.current
    if (!c) return
    c.pause()
    c.dismissCurrent(() => {
      setOnTitle(true)
    })
  }

  // Unified navigation — accounts for the title as display slide 0
  const navTo = (displayIdx: number) => {
    if (displayIdx <= 0) {
      enterTitle()
      return
    }
    const c = controllerRef.current
    if (!c) return
    const targetEngineIdx = displayIdx - 1
    if (onTitle) {
      // Reveal straight to the target — skip the revealAt(0) + goTo dance
      // (revealAt's timeline doesn't drain the goTo queue, so the jump was lost).
      setOnTitle(false)
      c.revealAt(targetEngineIdx)
      c.resume()
    } else if (targetEngineIdx !== engineState.activeIndex) {
      c.goTo(targetEngineIdx)
    }
  }

  // Keep #slide-id in the address bar in step with the deck. replaceState, so
  // the back button leaves the deck instead of stepping back through slides.
  const linkedId = onTitle ? '' : (slides[engineState.targetIndex ?? engineState.activeIndex]?.id ?? '')
  const hashSynced = useRef(false)
  useEffect(() => {
    // The first run sees the title before a #slide-id start has landed — leave the link alone.
    if (!hashSynced.current) { hashSynced.current = true; return }
    const hash = linkedId ? `#${encodeURIComponent(linkedId)}` : ''
    if (window.location.hash === hash) return
    history.replaceState(history.state, '', window.location.pathname + window.location.search + hash)
  }, [linkedId])

  // A link pasted into the same tab (or the hash edited by hand) jumps there.
  const navToRef = useRef(navTo)
  navToRef.current = navTo
  useEffect(() => {
    const onHash = () => {
      const i = slideIndexFromHash()
      if (i >= 0) navToRef.current(i + 1)
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  /*
   * Slide bodies are injected as raw HTML (see slides/Slide.tsx), so they
   * cannot carry React handlers. The two interactions the deck needs are
   * delegated from the stage instead, keyed off data attributes in the markup:
   *
   *   [data-goto]     — the section index on slide 45; the value is a DISPLAY
   *                     index, so it goes through navTo and the title slide's
   *                     off-by-one is handled in one place.
   *   [data-lightbox] — a thumbnail group. Clicking any image opens the whole
   *                     group full size, starting on the one that was clicked.
   */
  const onStageClick = (e: React.MouseEvent) => {
    const el = e.target as HTMLElement

    const jump = el.closest<HTMLElement>('[data-goto]')
    if (jump) {
      const target = jump.dataset.goto
      if (!target) return
      // data-goto names a slide, it does not number one. A numeric index here
      // silently rots the moment a slide is inserted — three of these five rows
      // were pointing a slide early after the capture station went in, and
      // nothing failed loudly. Resolving by label means an insert cannot break
      // it. +1 because the cover is display 0 and is not a card.
      const i = slides.findIndex(s => s.label === target)
      if (i >= 0) navTo(i + 1)
      else console.warn(`[deck] data-goto="${target}" matches no slide label`)
      return
    }

    const img = el.closest<HTMLElement>('[data-lightbox] img') as HTMLImageElement | null
    if (img) {
      const group = img.closest<HTMLElement>('[data-lightbox]')
      if (!group) return
      const imgs = Array.from(group.querySelectorAll('img'))
      setLightbox({
        items: imgs.map(n => ({ src: n.currentSrc || n.src, alt: n.alt })),
        index: Math.max(0, imgs.indexOf(img)),
      })
    }
  }

  // The gallery owns the arrow keys while it is open, so the deck engine is
  // paused underneath it — otherwise one press would both change image and
  // change slide. Returning to the title leaves the engine paused, which is
  // its normal resting state there.
  useEffect(() => {
    const c = controllerRef.current
    if (!c) return
    if (lightbox || blanked) c.pause()
    else if (!onTitle) c.resume()
  }, [lightbox, blanked, onTitle])

  const navNext = () => {
    if (onTitle) { leaveTitle(); return }
    controllerRef.current?.next()
  }

  const navPrev = () => {
    if (!onTitle && engineState.activeIndex === 0) { enterTitle(); return }
    controllerRef.current?.prev()
  }

  /*
   * S opens the notes window on the presenter's own screen. It is a second view
   * of this same deck at /notes, kept in step over a BroadcastChannel — see
   * presentation/presenter-sync.
   *
   * Navigation arriving from that window is treated exactly as a keypress here
   * would be: while the screen is blanked the first press restores the picture
   * and nothing else, so coming back from a break never lands on the wrong
   * slide whichever window you reach for.
   */
  // What the phone / notes window are told: where the deck is HEADING, so the
  // next slide's notes appear the moment the click lands, not when the card does.
  const presentedIndex = onTitle ? 0 : (engineState.targetIndex ?? engineState.activeIndex) + 1
  const presenter = usePresenterHost({
    displayIndex: presentedIndex,
    total: TOTAL_DISPLAY_SLIDES,
    blanked,
    onNext: () => { if (blanked) { setBlanked(false); return } navNext() },
    onPrev: () => { if (blanked) { setBlanked(false); return } navPrev() },
    onGoTo: (i) => { setBlanked(false); navTo(i) },
    onBlank: setBlanked,
  })
  // L: the mouse as the pointer (scroll for power), same stream as the phone.
  const cutoutRef = useRef<CutoutHandle>(null)
  const mouseLaser = useMouseLaser(
    { emit: presenter.emitPointer, phonePointing: presenter.phonePointing, blockPhone: presenter.blockPhonePointer, phoneLaser: presenter.phoneLaserState },
    blanked,
  )

  // Keyboard + wheel handling — manages title ↔ deck transitions
  // The engine handles arrow keys within the deck, but crossing the
  // title boundary (display index 0) needs to be handled here.
  useEffect(() => {
    const c = controllerRef.current

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'm' || e.key === 'M') {
        if ((e.target as HTMLElement).tagName === 'INPUT') return
        setMenuOpen(open => !open)
      }
      // C hides the on-screen controls, for presenting. U is the original
      // binding and still works — C is the one worth remembering, and the one
      // to reach for in front of a room.
      if (e.key === 'c' || e.key === 'C' || e.key === 'u' || e.key === 'U') {
        if ((e.target as HTMLElement).tagName === 'INPUT') return
        setUiHidden(h => !h)
      }
      // B blanks the screen. Any key that would normally navigate un-blanks
      // instead of moving, so coming back from a break never lands you on the
      // wrong slide — see the guard below.
      if (e.key === 'b' || e.key === 'B' || e.key === '.') { // '.' = clicker blank key
        if ((e.target as HTMLElement).tagName === 'INPUT') return
        e.preventDefault()
        setBlanked(v => !v)
        return
      }
      // S opens the presenter's notes window, or focuses it if it is already
      // up. Must stay inside the keydown call stack — a window.open behind an
      // await has lost the gesture and the pop-up blocker takes it.
      // Q shows / hides the "pair your phone" card (starting a pairing if none is live).
      // Shift+X: the page burn (Shift, so a stray X can't set a slide alight).
      if ((e.key === 'x' || e.key === 'X') && e.shiftKey) {
        const t = e.target as HTMLElement
        if (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable) return
        e.preventDefault()
        setBurnPage(n => n + 1)
        return
      }
      if (e.key === 'q' || e.key === 'Q') {
        const t = e.target as HTMLElement
        if (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable) return
        e.preventDefault()
        if (presenter.pairCardOnDeck) presenter.hidePairing()
        else presenter.showPairing()
        return
      }
      if (e.key === 's' || e.key === 'S') {
        const t = e.target as HTMLElement
        if (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable) return
        e.preventDefault()
        presenter.open()
        return
      }
      // F follows the conventional presentation shortcut: toggle browser
      // fullscreen without changing the current slide or its build state.
      if (e.key === 'f' || e.key === 'F') {
        const t = e.target as HTMLElement
        if (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable) return
        e.preventDefault()
        if (document.fullscreenElement) document.exitFullscreen()
        else document.documentElement.requestFullscreen()
        return
      }
      if (e.key === 'Escape') {
        presenter.hidePairing()
        if (blanked) { setBlanked(false); return }
        setMenuOpen(false)
      }
      // While blanked, swallow navigation: the first keypress restores the
      // picture and nothing else. Escape and B are handled above.
      if (blanked) {
        e.preventDefault()
        setBlanked(false)
        return
      }

      if (onTitle) {
        // On title → advance into the deck
        if (['ArrowRight', 'ArrowDown', ' ', 'PageDown'].includes(e.key)) {
          e.preventDefault()
          leaveTitle()
        }
      } else if (c && !c.getState().isTransitioning && c.getState().activeIndex === 0) {
        // On first card → allow going back to title
        if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(e.key)) {
          e.preventDefault()
          enterTitle()
        }
      }
    }

    const onWheel = (e: WheelEvent) => {
      if (onTitle && e.deltaY > 0) {
        // Scroll down on title → enter deck. leaveTitle() resumes the engine
        // mid-gesture, so hand it the spent flick or its momentum carries
        // straight on past the first card.
        e.preventDefault()
        leaveTitle()
        controllerRef.current?.consumeGesture()
      } else if (
        !onTitle && c &&
        !c.getState().isTransitioning &&
        c.getState().activeIndex === 0 &&
        e.deltaY < 0
      ) {
        // Scroll up on first card → return to title
        e.preventDefault()
        enterTitle()
      }
    }

    window.addEventListener('keydown', onKey)
    window.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('wheel', onWheel)
    }
    // blanked is read inside onKey, so the listener has to be rebuilt when it
    // changes or the handler keeps a stale value and B never un-blanks.
  }, [onTitle, blanked])

  useEffect(() => {
    const onFullscreenChange = () => setIsFullscreen(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', onFullscreenChange)
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange)
  }, [])

  const handleFullscreen = () => {
    if (document.fullscreenElement) {
      document.exitFullscreen()
    } else {
      document.documentElement.requestFullscreen()
    }
  }

  const handleThemeToggle = () => {
    if (!controllerRef.current) return
    const themeIds = themes.map(t => t.id)
    const currentIdx = themeIds.indexOf(engineState.globalTheme)
    const nextIdx = (currentIdx + 1) % themeIds.length
    controllerRef.current.setTheme(themeIds[nextIdx])
  }

  return (
    <div style={{
      position: 'relative',
      width: '100%',
      height: '100%',
      background: 'transparent',
    }}>
      {/* Blank screen (B). Sits above everything including the chrome and the
          lightbox, and swallows its own pointer events so a click or a stray
          scroll on the blanked screen cannot reach the deck underneath. True
          black rather than the deck's charcoal — on a projector this is the
          state that actually goes dark. */}
      {blanked && (
        <div
          onClick={() => setBlanked(false)}
          onWheel={(e) => e.preventDefault()}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            background: '#000',
            cursor: 'none',
          }}
          aria-hidden="true"
        />
      )}

      {/* Title background — permanent graphics behind the card stack */}
      <TitleBackground onTitle={onTitle} />

      {/* Card stage — GSAP animates children directly */}
      <div
        ref={stageRef}
        onClick={onStageClick}
        style={{
          position: 'absolute',
          inset: 0,
          perspective: '1200px',
          perspectiveOrigin: '50% 50%',
        }}
      >
        {slides.map((slide, index) => (
          <SlideCard
            key={slide.id}
            slide={slide}
            index={index}
            isActive={index === engineState.activeIndex}
          />
        ))}
      </div>

      {/* UI Chrome — nav + controls. C (or U) slides it down like a toast.
          It keeps its DOM position so focus and tab order are unaffected; it is
          moved out of view rather than unmounted. */}
      <div className="deck-chrome" data-ui-hidden={uiHidden ? 'true' : undefined} style={{
        position: 'fixed',
        bottom: 'var(--space-12)',
        left: '50%',
        transform: uiHidden
          ? 'translateX(-50%) translateY(calc(100% + var(--space-12) + 32px))'
          : 'translateX(-50%) translateY(0)',
        transition: 'transform var(--duration-normal) var(--ease-out)',
        zIndex: 100,
      }}>
        <SlideController
          activeIndex={displayIndex}
          totalSlides={TOTAL_DISPLAY_SLIDES}
          onFirst={() => navTo(0)}
          onPrev={navPrev}
          onNext={navNext}
          onLast={() => navTo(TOTAL_DISPLAY_SLIDES - 1)}
          onGoTo={navTo}
          onPresenter={presenter.open}
          isPresenterOpen={presenter.isOpen}
          onPair={presenter.showPairing}
          isPhonePaired={presenter.pair.phone}
          onDownloadPdf={pdfUrl ? () => downloadPdf(pdfUrl) : undefined}
          onThemeToggle={handleThemeToggle}
          showThemeButton={(BRAND as { themeSwitcher?: boolean }).themeSwitcher === true && themes.length > 1}
          onFullscreen={handleFullscreen}
          isFullscreen={isFullscreen}
        />
      </div>

      {/* Slide menu — toggle with M. Floating panel with margins + rounded corners. */}
      <div
        style={{
          position: 'fixed',
          top: 'var(--space-6)',
          left: 'var(--space-6)',
          bottom: 'var(--space-6)',
          width: 340,
          background: 'var(--color-surface)',
          border: '1px solid var(--color-border)',
          borderRadius: 'var(--radius-xl)',
          boxShadow: 'var(--shadow-active)',
          backdropFilter: 'blur(var(--blur-lg))',
          zIndex: 200,
          transform: menuOpen
            ? 'translateX(0) scale(1)'
            : 'translateX(calc(-100% - var(--space-6))) scale(0.98)',
          opacity: menuOpen ? 1 : 0,
          transition:
            'transform var(--duration-normal) var(--ease-out), opacity var(--duration-normal) var(--ease-out)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            padding: 'var(--space-6) var(--space-6) var(--space-3)',
            borderBottom: '1px solid var(--color-border-subtle)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <span style={{
            fontFamily: 'var(--font-mono)',
            fontSize: 'var(--text-label-sm)',
            fontWeight: 'var(--font-semibold)',
            color: 'var(--color-text-primary)',
            letterSpacing: 'var(--tracking-wide)',
            textTransform: 'uppercase',
          }}>
            Slides
          </span>
          <span style={{
            fontFamily: 'var(--font-mono)',
            fontSize: 12,
            color: 'var(--color-text-muted)',
          }}>
            M to close
          </span>
        </div>
        <div style={{ overflowY: 'auto', flex: 1, padding: 'var(--space-2) 0' }}>
          {/* Title entry */}
          <div style={{ padding: '12px 20px', fontSize: 12, fontWeight: 700, opacity: 0.6 }}>Start</div>
          <MenuEntry
            index={0}
            label="Cover"
            thumbnail={COVER_THUMBNAIL}
            isActive={displayIndex === 0}
            onClick={() => { navTo(0); setMenuOpen(false) }}
          />
          {/* Card slides */}
          {slides.map((slide, index) => (
            <div key={slide.id}>
            {slide.chapter !== (index ? slides[index - 1].chapter : 'Start') &&
              <div style={{ padding: '16px 20px 8px', fontSize: 12, fontWeight: 700, opacity: 0.6 }}>{slide.chapter}</div>}
            <MenuEntry
              index={index + 1}
              label={slide.buildSteps ? `${slide.label} · ${slide.buildSteps.length} steps` : slide.label}
              thumbnail={slide.thumbnail}
              isActive={displayIndex === index + 1}
              onClick={() => { navTo(index + 1); setMenuOpen(false) }}
            />
            </div>
          ))}
        </div>
      </div>

      {/* Backdrop */}
      {menuOpen && (
        <div
          onClick={() => setMenuOpen(false)}
          style={{ position: 'fixed', inset: 0, zIndex: 199, background: 'transparent' }}
        />
      )}

      {/* Thumbnail gallery. Rendered here rather than inside a card: the stage
          is transformed for the card transitions, and a transformed ancestor
          becomes the containing block for position:fixed descendants. */}
      {lightbox && (
        <Lightbox
          items={lightbox.items}
          index={lightbox.index}
          onIndex={(i) => setLightbox(lb => (lb ? { ...lb, index: i } : lb))}
          onClose={() => setLightbox(null)}
        />
      )}

      {/* P: a pen over the whole window, wiped on every slide change. */}
      <DrawOverlay resetKey={displayIndex} suspended={blanked} />
      {/* The phone's air pointer: hold Point in the speaker app. */}
      <LaserOverlay subscribe={presenter.subscribePointer} suspended={blanked} />
      {/* A loop burnt through a paper card (slide 2 and up) is cut out and falls */}
      {/* Keyed on where the deck is HEADING (presentedIndex), so the burn reacts the moment a slide
          change starts, not when its ~1.2 s animation ends; nothing is cut mid-transition. */}
      <CutoutLayer
        ref={cutoutRef}
        resetKey={presentedIndex}
        getCard={() => (onTitle || blanked || displayIndex < 1 || presentedIndex !== displayIndex
          ? null
          : document.querySelector<HTMLElement>(`[data-card-index="${engineState.activeIndex}"]`))}
      />
      <SaberOverlay subscribe={presenter.subscribePointer} suspended={blanked} onLoop={poly => cutoutRef.current?.cut(poly)} onGrow={(id, poly) => cutoutRef.current?.grow(id, poly)} onLeave={url => cutoutRef.current?.bake(url)} resetKey={presentedIndex} burnPage={burnPage} onBurnPage={() => cutoutRef.current?.pageBox()} onPaper={url => cutoutRef.current?.paper(url)} />
      {mouseLaser.active && (
        <div aria-live="polite" style={{
          position: 'fixed', left: 16, bottom: 16, zIndex: 303, pointerEvents: 'none',
          padding: '8px 12px', borderRadius: 10, background: 'rgba(10,10,12,.72)', color: '#efebe5',
          font: '500 13px/1 var(--font-sans, system-ui)',
        }}>
          {mouseLaser.dragging ? 'Mouse pointing · the phone sets the laser · release to hand back' : mouseLaser.yielded ? 'Phone has the pointer · P to stop' : `Laser · power ${Math.round(mouseLaser.power * 100)}% · scroll or Shift+↑↓ for power · P to stop`}
        </div>
      )}
      {presenter.pairCardOnDeck && presenter.pair.code && (
        <PairOverlay
          code={presenter.pair.code}
          status={presenter.pair.status}
          phone={presenter.pair.phone}
          onClose={presenter.hidePairing}
          onNewCode={() => presenter.startPairing(true)}
          direct={presenter.directOffer}
          waiting={presenter.directWaiting}
          onCameraReady={presenter.startDirect}
          onAnswer={presenter.acceptDirect}
        />
      )}

      {/* The slide-id overlay that used to sit here was a dev reference and was
          shipping to production, printing e.g. "s17-pirate-campaign" over the
          top-right of a client deck. Removed. */}
    </div>
  )
}

function MenuEntry({ index, label, thumbnail, isActive, onClick }: {
  index: number; label: string; thumbnail?: string; isActive: boolean; onClick: () => void
}) {
  const [hovered, setHovered] = useState(false)
  const ref = useRef<HTMLButtonElement>(null)

  // Bring the current slide into view whenever the map opens on it.
  useEffect(() => {
    if (isActive) ref.current?.scrollIntoView({ block: 'center' })
  }, [isActive])

  return (
    <button
      ref={ref}
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'stretch',
        gap: 'var(--space-2)',
        width: `calc(100% - var(--space-4))`,
        margin: '2px var(--space-2)',
        padding: 'var(--space-2)',
        borderRadius: 'var(--radius-md)',
        background: isActive
          ? 'var(--color-bg-accent-tint)'
          : hovered
            ? 'var(--color-surface-raised)'
            : 'transparent',
        border: 'none',
        cursor: 'pointer',
        textAlign: 'left',
        transition: 'background var(--duration-fast) var(--ease-out)',
      }}
    >
      {thumbnail && (
        <img
          src={thumbnail}
          alt=""
          loading="lazy"
          draggable={false}
          style={{
            display: 'block',
            width: '100%',
            aspectRatio: '1728 / 1117',
            objectFit: 'cover',
            borderRadius: 'var(--radius-sm)',
            outline: isActive ? '2px solid var(--color-emphasis)' : '1px solid var(--color-border)',
            outlineOffset: isActive ? 0 : -1,
            background: 'var(--color-surface-raised)',
          }}
        />
      )}
      <span style={{ display: 'flex', alignItems: 'baseline', gap: 'var(--space-3)', padding: '0 var(--space-1)' }}>
        <span style={{
          fontFamily: 'var(--font-mono)',
          fontSize: 12,
          color: isActive ? 'var(--color-emphasis)' : 'var(--color-text-muted)',
          fontWeight: 'var(--font-semibold)',
          minWidth: '2ch',
        }}>
          {String(index + 1).padStart(2, '0')}
        </span>
        <span style={{
          fontFamily: 'var(--font-mono)',
          fontSize: 14,
          color: isActive ? 'var(--color-text-primary)' : 'var(--color-text-secondary)',
          fontWeight: isActive ? 'var(--font-semibold)' : 'var(--font-regular)',
        }}>
          {label}
        </span>
      </span>
    </button>
  )
}

const DESIGN_W = 1920
const DESIGN_H = 1080

function TitleBackground({ onTitle }: { onTitle: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(1)
  // The whole stage in slide units, so a full-bleed cover can fill any window shape
  // with useSlideArea() — the cover is not a card and is not clipped to 16:9.
  const [area, setArea] = useState({ w: DESIGN_W, h: DESIGN_H })

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const update = () => {
      const s = Math.min(el.clientWidth / DESIGN_W, el.clientHeight / DESIGN_H)
      setScale(s)
      if (s > 0) setArea({ w: Math.round(el.clientWidth / s), h: Math.round(el.clientHeight / s) })
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  return (
    <div
      ref={ref}
      aria-hidden="true"
      className="title-bg"
      data-behind={onTitle ? undefined : 'true'}
      style={{
        position: 'absolute',
        inset: 0,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        pointerEvents: 'none',
        zIndex: 0,
      }}
    >
      <div style={{
        width: DESIGN_W,
        height: DESIGN_H,
        flexShrink: 0,
        transform: `scale(${scale})`,
        transformOrigin: 'center center',
      }}>
        <SlideContext.Provider value={{ isActive: onTitle, area }}>
          <TitleSlide />
        </SlideContext.Provider>
      </div>
    </div>
  )
}

/**
 * The deck's PDF, if one was published next to it (site/public/<slug>/deck.pdf, made by
 * scripts/render-pdfs.mjs). Checked once; in dev the file doesn't exist and Vite answers
 * with index.html, so the content type decides.
 */
function usePublishedPdf(): string | null {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    const u = asset('/deck.pdf')
    fetch(u, { method: 'HEAD' })
      .then(r => { if (r.ok && (r.headers.get('content-type') ?? '').includes('pdf')) setUrl(u) })
      .catch(() => {})
  }, [])
  return url
}

function downloadPdf(url: string) {
  const a = document.createElement('a')
  a.href = url
  a.download = `${document.title.replace(/[\\/:*?"<>|]/g, '').trim() || 'deck'}.pdf`
  document.body.appendChild(a)
  a.click()
  a.remove()
}
