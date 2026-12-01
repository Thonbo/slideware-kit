import { BRAND } from '@deck/brand'
import { PairOverlay } from './PairOverlay'
import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { slides } from '@presentation/slide-registry'
import { COVER_NOTES } from '@presentation/speaker-notes'
import {
  PresenterBus,
  STALE_MS,
  elapsedMs,
  formatElapsed,
  readStoredState,
  type Command,
  type DeckState,
} from '@engine/presenter-sync'
import { SlideBackground } from './SlideBackground'
import { IconSprite } from './IconSprite'

/**
 * PresenterView — what the presenter sees, on the laptop, while the deck runs
 * on the projector. Served at /notes.
 *
 * It renders state it is given and never guesses: the deck window is the only
 * writer, so this window cannot drift out of step with the wall. Its buttons
 * and keys post commands back and wait to be told what happened.
 *
 * The layout answers the three questions a presenter actually has — what is on
 * the wall, what do I say, what is coming next — and the two they ask under
 * pressure: how long have I been talking, and is this thing still connected.
 *
 * Styles are scoped to this file rather than added to the deck stylesheet. Nothing on
 * the projector shares them, and the deck's stylesheet is the Figma design
 * pass's territory.
 */

const DESIGN_W = 1920
const DESIGN_H = 1080
const TOTAL = slides.length + 1 // the cover is display 0 and has no registry entry

const CoverSlide = React.lazy(() => import('@slides/cover'))

export function PresenterView() {
  const busRef = useRef<PresenterBus | null>(null)
  // Paint the last known state immediately. A notes window opened mid-talk, or
  // reloaded after a stumble, should never show slide 1 for the half-second it
  // takes the deck to answer.
  const [state, setState] = useState<DeckState | null>(() => readStoredState())
  const [lastSeen, setLastSeen] = useState(0)
  const [now, setNow] = useState(() => Date.now())
  const [jumpOpen, setJumpOpen] = useState(false)
  /** The pairing card, mirrored from the deck — shown HERE, never on the projector. */
  const [pair, setPair] = useState<{ code: string | null; status: 'off' | 'connecting' | 'joined'; phone: boolean; show: boolean; direct?: string | null; waiting?: boolean } | null>(null)
  // Read inside the retry interval, which is set up once and must not capture
  // a stale lastSeen.
  const lastSeenRef = useRef(0)
  lastSeenRef.current = lastSeen

  useEffect(() => {
    const bus = new PresenterBus({ remote: false })
    busRef.current = bus
    const unsub = bus.subscribe(m => {
      if (m.kind === 'pair') { setPair(m.pair); return }
      if (m.kind !== 'state') return
      setState(m.state)
      setLastSeen(Date.now())
    })
    bus.post({ kind: 'hello' })
    // The deck may not be up yet — a notes window opened first, or the deck
    // reloading. Keep asking, quietly, until it answers, then stop: each hello
    // costs a full republish, and the 2 s heartbeat already proves liveness.
    const retry = window.setInterval(() => {
      if (Date.now() - lastSeenRef.current < STALE_MS) return
      bus.post({ kind: 'hello' })
    }, 2000)
    return () => {
      window.clearInterval(retry)
      unsub()
      bus.close()
      busRef.current = null
    }
  }, [])

  // One clock drives the elapsed readout and the staleness check. Both are
  // computed from timestamps, so this interval only decides how often the
  // number is repainted — it never accumulates the time itself.
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 250)
    return () => window.clearInterval(t)
  }, [])

  const send = (command: Command) => busRef.current?.post({ kind: 'command', command })

  const displayIndex = state?.displayIndex ?? 0
  const connected = lastSeen > 0 && now - lastSeen < STALE_MS
  const running = state?.runningSince != null

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return
      switch (e.key) {
        case 'ArrowRight': case 'ArrowDown': case ' ': case 'PageDown':
          e.preventDefault(); send({ type: 'next' }); break
        case 'ArrowLeft': case 'ArrowUp': case 'PageUp':
          e.preventDefault(); send({ type: 'prev' }); break
        case 'b': case 'B':
          e.preventDefault(); send({ type: 'blank', on: !state?.blanked }); break
        case 't': case 'T':
          e.preventDefault(); send({ type: 'timer', action: running ? 'pause' : 'start' }); break
        case 'm': case 'M':
          e.preventDefault(); setJumpOpen(v => !v); break
        case 'Escape':
          setJumpOpen(false); break
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [state?.blanked, running])

  const notes = displayIndex > 0 ? slides[displayIndex - 1]?.notes?.trim() : COVER_NOTES
  const label = displayIndex === 0 ? 'Cover' : slides[displayIndex - 1]?.label ?? '—'
  const nextLabel = displayIndex + 1 < TOTAL
    ? (displayIndex + 1 === 0 ? 'Cover' : slides[displayIndex]?.label)
    : null

  const elapsed = state ? elapsedMs(state, now) : 0
  const wall = useMemo(
    () => new Date(now).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    [Math.floor(now / 30000)], // eslint-disable-line react-hooks/exhaustive-deps
  )

  // The window lands on a taskbar and in a window switcher, next to the deck
  // itself. Naming it is the difference between picking the right one and
  // putting the notes on the projector.
  useEffect(() => { document.title = `Notes — ${BRAND.title}` }, [])

  return (
    <div className="pv">
      <style>{CSS}</style>
      {/* Slides reference icons by <use href="#i-name" />; App mounts the sprite
          for the deck window and this route has to mount its own. */}
      <IconSprite />

      <header className="pv__bar">
        <div className="pv__where">
          <span className="pv__count">{displayIndex + 1}<span className="pv__of">/{TOTAL}</span></span>
          <span className="pv__label">{label}</span>
        </div>

        <div className="pv__clockset">
          <button
            className={`pv__timer${running ? ' is-running' : ''}`}
            onClick={() => send({ type: 'timer', action: running ? 'pause' : 'start' })}
            title={running ? 'Pause the clock (T)' : 'Start the clock (T)'}
          >
            {formatElapsed(elapsed)}
          </button>
          <button className="pv__reset" onClick={() => send({ type: 'timer', action: 'reset' })} title="Reset the clock">
            Reset
          </button>
        </div>

        <div className="pv__right">
          <span className="pv__wall">{wall}</span>
          <span className={`pv__link${connected ? ' is-live' : ''}`}>
            {connected ? 'Linked' : lastSeen ? 'Reconnecting' : 'Waiting for the deck'}
          </span>
        </div>
      </header>

      <main className="pv__main">
        <section className="pv__stage">
          <div className="pv__now">
            <PreviewFrame displayIndex={displayIndex} blanked={!!state?.blanked} />
          </div>
          <div className="pv__nextrow">
            <div className="pv__next">
              {nextLabel !== null
                ? <PreviewFrame displayIndex={displayIndex + 1} blanked={false} />
                : <div className="pv__end">End of deck</div>}
            </div>
            <div className="pv__nextmeta">
              <span className="pv__eyebrow">Next</span>
              <span className="pv__nextlabel">{nextLabel ?? '—'}</span>
            </div>
          </div>
        </section>

        <section className="pv__notes">
          <span className="pv__eyebrow">Notes</span>
          {notes
            ? <div className="pv__notesbody"><NoteBody text={notes} /></div>
            : <p className="pv__nonotes">No notes for this slide.</p>}
        </section>
      </main>

      <footer className="pv__foot">
        <div className="pv__nav">
          <button onClick={() => send({ type: 'prev' })} disabled={displayIndex === 0}>Back</button>
          <button className="pv__primary" onClick={() => send({ type: 'next' })} disabled={displayIndex >= TOTAL - 1}>
            Next
          </button>
        </div>
        <div className="pv__tools">
          <button onClick={() => setJumpOpen(v => !v)}>Slides</button>
          <button onClick={() => send({ type: 'pair', action: 'show' })} title="Pair your phone — the code shows here, not on the projector (Q in the deck)">
            {pair?.phone ? 'Phone paired' : 'Pair phone'}
          </button>
          <button className={state?.blanked ? 'is-on' : ''} onClick={() => send({ type: 'blank', on: !state?.blanked })}>
            {state?.blanked ? 'Screen blanked' : 'Blank screen'}
          </button>
          <button onClick={() => send({ type: 'swap-displays' })} title="Move this window to the other display">
            Swap displays
          </button>
        </div>
      </footer>

      {pair?.show && pair.code && (
        <PairOverlay
          code={pair.code}
          status={pair.status}
          phone={pair.phone}
          onClose={() => send({ type: 'pair', action: 'close' })}
          onNewCode={() => send({ type: 'pair', action: 'new' })}
          direct={pair.direct ?? null}
          waiting={!!pair.waiting}
          onCameraReady={() => send({ type: 'pair', action: 'direct' })}
          onAnswer={token => send({ type: 'direct-answer', token })}
        />
      )}

      {jumpOpen && (
        <div className="pv__jump" role="dialog" aria-label="Jump to slide">
          <div className="pv__jumphead">
            <span className="pv__eyebrow">Jump to</span>
            <button onClick={() => setJumpOpen(false)} aria-label="Close">✕</button>
          </div>
          <ul>
            {[{ id: '__cover', label: 'Cover' }, ...slides].map((s, i) => (
              <li key={s.id}>
                <button
                  className={i === displayIndex ? 'is-active' : ''}
                  onClick={() => { send({ type: 'goto', displayIndex: i }); setJumpOpen(false) }}
                >
                  <span className="pv__jumpnum">{String(i + 1).padStart(2, '0')}</span>
                  <span>{s.label}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

/**
 * NoteBody — the notes, as they were actually written.
 *
 * These come from the speaker-notes field in Figma Slides, which is a plain
 * textarea: people write single-newline bullet lists in it and reach for
 * markdown asterisks for emphasis. Splitting on blank lines alone ran a whole
 * bulleted run-through together into one grey paragraph, which is precisely the
 * note you most need to scan rather than read.
 *
 * Deliberately not a markdown parser. Lines, bullets, rules and bold — the four
 * things the notes in this deck actually use.
 */
function NoteBody({ text }: { text: string }) {
  const blocks: React.ReactNode[] = []
  const lines = text.split('\n')
  let bullets: string[] = []
  let para: string[] = []

  const flushBullets = () => {
    if (!bullets.length) return
    blocks.push(
      <ul key={`u${blocks.length}`}>
        {bullets.map((b, i) => <li key={i}><Inline text={b} /></li>)}
      </ul>,
    )
    bullets = []
  }
  const flushPara = () => {
    if (!para.length) return
    blocks.push(<p key={`p${blocks.length}`}><Inline text={para.join(' ')} /></p>)
    para = []
  }

  for (const raw of lines) {
    const line = raw.trim()
    if (!line) { flushBullets(); flushPara(); continue }
    // A run of dashes is a divider in these notes — slide 47 uses one to
    // separate a first draft from a second.
    if (/^-{3,}$/.test(line)) {
      flushBullets(); flushPara()
      blocks.push(<hr key={`h${blocks.length}`} />)
      continue
    }
    const bullet = line.match(/^[-*•]\s+(.*)$/)
    if (bullet) { flushPara(); bullets.push(bullet[1]); continue }
    flushBullets()
    para.push(line)
  }
  flushBullets()
  flushPara()

  return <>{blocks}</>
}

/** **bold** and *italic*, left as written everywhere else. */
function Inline({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*\n]+\*)/g).filter(Boolean)
  return (
    <>
      {parts.map((p, i) => {
        if (p.startsWith('**') && p.endsWith('**') && p.length > 4) {
          return <strong key={i}>{p.slice(2, -2)}</strong>
        }
        if (p.startsWith('*') && p.endsWith('*') && p.length > 2) {
          return <em key={i}>{p.slice(1, -1)}</em>
        }
        return <React.Fragment key={i}>{p}</React.Fragment>
      })}
    </>
  )
}

/**
 * PreviewFrame — one slide, drawn at its authored 1920×1080 and scaled down to
 * whatever box it is given.
 *
 * reveal.js solves the same problem by loading a second copy of the whole deck
 * in an iframe and driving it one slide ahead. This deck does not need that: a
 * slide is a component, so the next one can simply be rendered. It costs two
 * mounted slides instead of a second engine, and the previews cannot animate
 * out of step with the wall because they never animate at all.
 */
function PreviewFrame({ displayIndex, blanked }: { displayIndex: number; blanked: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  // Fit on both axes, the way SlideCard does. Scaling on width alone leaves a
  // band of dead black under the slide the moment the frame is not exactly
  // 16:9 — and a CSS aspect-ratio loses to an explicit height, so the frame
  // often is not.
  const [box, setBox] = useState({ scale: 0, left: 0, top: 0 })

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const update = () => {
      const w = el.clientWidth
      const h = el.clientHeight
      if (!w || !h) return
      const scale = Math.min(w / DESIGN_W, h / DESIGN_H)
      setBox({ scale, left: (w - DESIGN_W * scale) / 2, top: (h - DESIGN_H * scale) / 2 })
    }
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // A preview is a still. One slide ships a video, and left alone it would play
  // — and be audible — in a window sitting next to a live microphone.
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const silence = () => {
      el.querySelectorAll('video, audio').forEach(m => {
        const media = m as HTMLMediaElement
        media.muted = true
        media.autoplay = false
        if (!media.paused) media.pause()
      })
    }
    silence()
    const mo = new MutationObserver(silence)
    mo.observe(el, { childList: true, subtree: true })
    return () => mo.disconnect()
  }, [displayIndex])

  const entry = displayIndex > 0 ? slides[displayIndex - 1] : null
  const Component = useMemo(
    () => (displayIndex === 0 ? CoverSlide : entry ? React.lazy(entry.component) : null),
    [displayIndex, entry?.id],
  )

  return (
    <div className="pv__frame" ref={ref}>
      {box.scale > 0 && Component && (
        <div
          className="pv__scaler"
          style={{
            width: DESIGN_W,
            height: DESIGN_H,
            transform: `translate(${box.left}px, ${box.top}px) scale(${box.scale})`,
          }}
        >
          {displayIndex === 0
            ? <div aria-hidden="true" style={{ position: 'absolute', inset: 0, zIndex: 0, background: 'var(--stage-background)' }} />
            : <SlideBackground />}
          <div className="pv__slide">
            <Suspense fallback={null}>
              <Component />
            </Suspense>
          </div>
        </div>
      )}
      {blanked && <div className="pv__blanked">Screen blanked</div>}
    </div>
  )
}

/* Dark, because the room is. Type is sized for a glance from a lectern, not for
   reading at a desk — notes at 26px is the smallest that survives a quick look
   down and back up. */
const CSS = `
.pv {
  position: fixed; inset: 0; display: flex; flex-direction: column;
  background: #131316; color: #ececef;
  font-family: var(--font-sans, system-ui, sans-serif);
  -webkit-font-smoothing: antialiased;
}
.pv button {
  font: inherit; color: inherit; cursor: pointer;
  background: #232329; border: 1px solid #34343c;
  border-radius: 8px; padding: 10px 16px;
  transition: background 120ms ease, border-color 120ms ease;
}
.pv button:hover:not(:disabled) { background: #2d2d35; border-color: #45454f; }
.pv button:disabled { opacity: .35; cursor: default; }
.pv button.is-on { background: #7a2626; border-color: #a13636; }
/* Every modifier below names the element too, because the base rule is already
   (0,1,1) specificity and a bare class would lose to it. */
.pv button.pv__primary { background: #ff6600; border-color: #ff6600; color: #fff; font-weight: 600; }
.pv button.pv__primary:hover:not(:disabled) { background: #ff7a20; border-color: #ff7a20; }

.pv__bar {
  display: grid; grid-template-columns: 1fr auto 1fr; align-items: center;
  gap: 24px; padding: 14px 24px; border-bottom: 1px solid #26262c; flex: 0 0 auto;
}
.pv__where { display: flex; align-items: baseline; gap: 14px; min-width: 0; }
.pv__count { font-size: 24px; font-weight: 700; font-variant-numeric: tabular-nums; }
.pv__of { font-size: 15px; color: #7c7c88; font-weight: 500; }
.pv__label {
  font-size: 17px; color: #a8a8b4;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.pv__clockset { display: flex; align-items: center; gap: 8px; }
.pv button.pv__timer {
  font-size: 34px; font-weight: 700; font-variant-numeric: tabular-nums;
  padding: 4px 18px; letter-spacing: .01em; background: transparent; border-color: transparent;
}
.pv button.pv__timer:hover { background: #232329; }
.pv button.pv__timer.is-running { color: #fff; }
.pv button.pv__timer:not(.is-running) { color: #8a8a96; }
.pv button.pv__reset {
  font-size: 12px; padding: 5px 11px; color: #8a8a96;
  background: transparent; border-color: #2f2f37;
}
.pv__right { display: flex; align-items: center; justify-content: flex-end; gap: 16px; }
.pv__wall { font-size: 17px; color: #a8a8b4; font-variant-numeric: tabular-nums; }
.pv__link {
  font-size: 12px; letter-spacing: .09em; text-transform: uppercase;
  color: #c98a3c; display: flex; align-items: center; gap: 7px; white-space: nowrap;
}
.pv__link::before {
  content: ''; width: 7px; height: 7px; border-radius: 50%; background: currentColor;
}
.pv__link.is-live { color: #4c9e6a; }

.pv__main {
  flex: 1 1 auto; min-height: 0;
  display: grid; grid-template-columns: 52fr 48fr; gap: 24px; padding: 24px;
}
.pv__stage { display: flex; flex-direction: column; gap: 18px; min-height: 0; }
.pv__now {
  flex: 1 1 auto; min-height: 0;
  display: flex; align-items: center; justify-content: center;
}
.pv__nextrow { flex: 0 0 auto; display: flex; align-items: center; gap: 16px; }
.pv__next { width: 34%; min-width: 190px; }
.pv__nextmeta { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.pv__nextlabel { font-size: 19px; color: #d2d2da; }
.pv__end {
  aspect-ratio: 16/9; display: flex; align-items: center; justify-content: center;
  border: 1px dashed #34343c; border-radius: 10px; color: #6c6c78; font-size: 14px;
}

.pv__frame {
  position: relative; width: 100%; aspect-ratio: 16/9; overflow: hidden;
  border-radius: 10px; background: #000; border: 1px solid #2a2a31;
  /* The slide is scaled, not reflowed, so nothing inside can react to a click
     that was meant for the deck. */
  pointer-events: none;
}
/* The big preview takes the whole slot and lets PreviewFrame letterbox inside
   it, rather than trying to hold a ratio in CSS against an explicit height. */
/* The big preview takes the whole slot and PreviewFrame letterboxes the slide
   inside it. The frame's own chrome comes off so the spare height reads as page
   rather than as black bars inside a bordered box — the slide paints its own
   background and supplies the edge. */
.pv__now .pv__frame {
  width: 100%; height: 100%; aspect-ratio: auto;
  background: transparent; border-color: transparent; border-radius: 0;
}
.pv__scaler { position: absolute; top: 0; left: 0; transform-origin: top left; }
.pv__slide { position: relative; z-index: 1; width: 100%; height: 100%; }
.pv__blanked {
  position: absolute; inset: 0; background: #000; color: #55555f;
  display: flex; align-items: center; justify-content: center;
  font-size: 15px; letter-spacing: .08em; text-transform: uppercase;
}

.pv__notes {
  display: flex; flex-direction: column; gap: 12px; min-height: 0;
  background: #191920; border: 1px solid #26262c; border-radius: 12px; padding: 22px 26px;
}
.pv__eyebrow {
  font-size: 11px; letter-spacing: .13em; text-transform: uppercase;
  color: #74747f; flex: 0 0 auto;
}
.pv__notesbody { overflow-y: auto; min-height: 0; }
.pv__notesbody p {
  font-size: 26px; line-height: 1.5; margin: 0 0 1em; color: #f2f2f5;
  max-width: 46ch; text-wrap: pretty;
}
.pv__notesbody p:last-child, .pv__notesbody ul:last-child { margin-bottom: 0; }
/* list-style is spelled out because Tailwind's preflight strips it, and a
   bulleted run-through with no bullets is just a wall. */
.pv__notesbody ul {
  margin: 0 0 1em; padding-left: 1.1em; max-width: 46ch; list-style: disc outside;
}
.pv__notesbody li {
  font-size: 25px; line-height: 1.42; color: #f2f2f5;
  margin-bottom: .42em; text-wrap: pretty;
}
.pv__notesbody li::marker { color: #ff8a3d; }
.pv__notesbody strong { font-weight: 700; color: #fff; }
.pv__notesbody em { font-style: italic; color: #d9d9e2; }
.pv__notesbody hr {
  border: 0; border-top: 1px solid #33333c; margin: 1.1em 0; max-width: 46ch;
}
.pv__nonotes { font-size: 17px; color: #5f5f6b; margin: 0; font-style: italic; }

.pv__foot {
  flex: 0 0 auto; display: flex; justify-content: space-between; align-items: center;
  gap: 16px; padding: 14px 24px; border-top: 1px solid #26262c;
}
.pv__nav { display: flex; gap: 10px; }
.pv__nav button { min-width: 110px; }
.pv__tools { display: flex; gap: 10px; }
.pv__tools button { font-size: 14px; }

.pv__jump {
  position: fixed; top: 0; right: 0; bottom: 0; width: 380px; z-index: 20;
  background: #191920; border-left: 1px solid #2a2a31;
  display: flex; flex-direction: column; box-shadow: -24px 0 48px rgba(0,0,0,.45);
}
.pv__jumphead {
  display: flex; justify-content: space-between; align-items: center;
  padding: 18px 20px; border-bottom: 1px solid #26262c;
}
.pv__jumphead button { padding: 4px 10px; background: transparent; border-color: transparent; }
.pv__jump ul { list-style: none; margin: 0; padding: 8px; overflow-y: auto; }
.pv__jump li button {
  display: flex; gap: 12px; width: 100%; text-align: left; font-size: 15px;
  background: transparent; border-color: transparent; padding: 9px 12px;
}
.pv__jump li button.is-active { background: rgba(255,102,0,.14); color: #ff9a52; }
.pv__jumpnum { color: #6c6c78; font-variant-numeric: tabular-nums; }

/* Narrow or portrait — a half-width window on one screen, or the notes docked
   beside the deck. Stack, cap the preview by viewport height rather than by a
   grid fraction (a 1fr row does not stop a height:100% child overflowing it and
   sitting on top of the notes), and drop the next-slide strip: at this size it
   costs more room than it earns. */
@media (max-width: 1100px) {
  .pv__main {
    grid-template-columns: 1fr;
    grid-template-rows: minmax(0, 34vh) minmax(0, 1fr);
  }
  .pv__stage, .pv__notes { min-height: 0; overflow: hidden; }
  .pv__nextrow { display: none; }
  .pv__notesbody p, .pv__notesbody li { font-size: 22px; }
  .pv__notesbody p, .pv__notesbody ul, .pv__notesbody hr { max-width: none; }
}
`
