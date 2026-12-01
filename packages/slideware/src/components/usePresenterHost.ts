import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  HEARTBEAT_MS,
  PRESENTER_PATH,
  PRESENTER_WINDOW_NAME,
  PresenterBus,
  readStoredState,
  type Command,
  type DeckMeta,
  type DeckState,
  type PointerMessage,
} from '@engine/presenter-sync'
import { newPairCode } from '@engine/pair-room'
import { slides } from '@presentation/slide-registry'
import { COVER_NOTES } from '@presentation/speaker-notes'
import { BRAND } from '@deck/brand'

/** Everything a remote screen needs that it cannot compute itself. */
function buildMeta(): DeckMeta {
  return {
    title: BRAND.title,
    slides: [
      { index: 0, id: 'cover', label: 'Cover', chapter: 'Start', notes: COVER_NOTES },
      ...slides.map((s, i) => ({
        index: i + 1,
        id: s.id,
        label: s.label,
        chapter: s.chapter,
        notes: s.notes ?? '',
        duration: s.presenter?.estimatedDuration,
        thumbnail: s.thumbnail,
      })),
    ],
  }
}

/**
 * How old a stored clock may be and still be picked up after a reload. A deck
 * reloaded mid-talk should resume the talk; one opened the next morning should
 * not silently claim to be nineteen hours in.
 */
const CLOCK_RESUME_WINDOW_MS = 6 * 60 * 60 * 1000

/**
 * usePresenterHost — the deck window's half of the presenter link.
 *
 * Publishes state, answers the notes window's commands, and owns the popup
 * handle. The talk timer lives here rather than in DeckStage because nothing on
 * the projector ever shows it.
 */

interface HostOptions {
  /** 0 = cover, 1..N = cards. DeckStage's own display index. */
  displayIndex: number
  total: number
  blanked: boolean
  onNext: () => void
  onPrev: () => void
  onGoTo: (displayIndex: number) => void
  onBlank: (on: boolean) => void
}

export function usePresenterHost(opts: HostOptions) {
  const { displayIndex, total, blanked, onNext, onPrev, onGoTo, onBlank } = opts

  const busRef = useRef<PresenterBus | null>(null)
  /**
   * Air pointer samples go straight to whoever draws them (LaserOverlay), not
   * through React state: they arrive ~20 times a second and must not re-render
   * the deck.
   */
  const pointerListeners = useRef(new Set<(m: PointerMessage) => void>())
  const phonePointerAt = useRef(0)
  const phoneBlocked = useRef(false)
  /** The phone's laser as its dial last set it: a mouse takeover borrows this, never changes it. */
  const phoneLaser = useRef<{ style: 'laser' | 'saber'; power: number; trail?: number }>({ style: 'laser', power: 0 })
  const phoneLaserState = useCallback(() => phoneLaser.current, [])
  /** Shut the phone's pointer stream out while the mouse holds the pointer. */
  const blockPhonePointer = useCallback((block: boolean) => { phoneBlocked.current = block }, [])
  /** The phone is pointing right now (a "down" message within the last 800 ms). */
  const phonePointing = useCallback(() => performance.now() - phonePointerAt.current < 800, [])
  const emitPointer = useCallback((m: PointerMessage) => {
    for (const fn of pointerListeners.current) fn(m)
  }, [])
  const subscribePointer = useCallback((fn: (m: PointerMessage) => void) => {
    pointerListeners.current.add(fn)
    return () => { pointerListeners.current.delete(fn) }
  }, [])
  /** Pairing over the internet: the code, the room status, and whether a phone has spoken. */
  const [pair, setPair] = useState<{ code: string | null; status: 'off' | 'connecting' | 'joined'; phone: boolean }>({
    code: null,
    status: 'off',
    phone: false,
  })
  const winRef = useRef<Window | null>(null)
  const [isOpen, setIsOpen] = useState(false)

  /*
   * Timer state. Timestamps, not ticks — see elapsedMs in presenter-sync.
   *
   * Seeded from the mirror, because the deck window is the sole writer and a
   * reload twenty minutes in would otherwise restart at 00:00 and then
   * overwrite the good value for the notes window too. A stuck transition and
   * a Cmd+R reflex is the likeliest thing to happen in a live talk.
   */
  const [runningSince, setRunningSince] = useState<number | null>(() => {
    const s = readStoredState()
    if (!s || Date.now() - s.ts > CLOCK_RESUME_WINDOW_MS) return null
    // Time spent reloading is time spent in front of the room, so a clock that
    // was running keeps running from when it started.
    return s.runningSince
  })
  const [banked, setBanked] = useState(() => {
    const s = readStoredState()
    if (!s || Date.now() - s.ts > CLOCK_RESUME_WINDOW_MS) return 0
    return s.banked
  })

  const state: DeckState = useMemo(
    () => ({ displayIndex, total, blanked, runningSince, banked, ts: Date.now() }),
    [displayIndex, total, blanked, runningSince, banked],
  )

  // The heartbeat and the message handler both need the current state, and both
  // outlive the render that produced it. A ref keeps them off the dependency
  // list so the channel is not torn down and rebuilt on every slide change.
  const stateRef = useRef(state)
  stateRef.current = state

  const handlersRef = useRef({ onNext, onPrev, onGoTo, onBlank })
  handlersRef.current = { onNext, onPrev, onGoTo, onBlank }

  /**
   * Put the notes window on the laptop and leave the projector to the deck.
   *
   * The Window Management API is the only way to know which screen is which;
   * where it is missing or refused, the window opens wherever the browser puts
   * it and the presenter drags it once. `isInternal` is the useful flag —
   * "primary" is whichever screen the OS was told to favour and is wrong as
   * often as it is right once a projector is plugged in.
   */
  const placeOnPresenterScreen = useCallback(async (win: Window, preferExternal = false) => {
    try {
      const api = window as unknown as {
        getScreenDetails?: () => Promise<{
          currentScreen: { isInternal: boolean }
          screens: Array<{
            availLeft: number; availTop: number
            availWidth: number; availHeight: number
            isInternal: boolean
          }>
        }>
      }
      if (!api.getScreenDetails) return

      // Only place the window if the permission is ALREADY granted. Calling
      // getScreenDetails un-granted raises a permission prompt, and the moment
      // it would appear is the moment the presenter is walking to the lectern
      // with the room watching. Un-granted means the window opens wherever the
      // browser puts it and gets dragged once — a far better failure.
      const perm = await navigator.permissions
        ?.query({ name: 'window-management' as PermissionName })
        .catch(() => null)
      if (perm && perm.state !== 'granted') return

      const details = await api.getScreenDetails()
      if (details.screens.length < 2) return

      const wanted = preferExternal
        ? details.screens.find(s => !s.isInternal)
        : details.screens.find(s => s.isInternal)
      const target = wanted ?? details.screens[0]

      win.moveTo(target.availLeft, target.availTop)
      win.resizeTo(target.availWidth, target.availHeight)
    } catch {
      // Permission refused, or no multi-screen support. Not worth a word to the
      // presenter — the window is open and draggable either way.
    }
  }, [])

  /** Which screen the notes window is currently parked on, for the swap toggle. */
  const onExternalRef = useRef(false)

  const open = useCallback(() => {
    const existing = winRef.current
    if (existing && !existing.closed) {
      existing.focus()
      return
    }

    // Synchronous, and first: a window.open that waits on an await has lost the
    // user gesture by the time it runs, and the pop-up blocker eats it. Screen
    // placement happens afterwards, on the handle we already hold.
    //
    // The query string comes along or the notes window loses the language:
    // presenting at ?lang=da would put Danish on the projector and English in
    // the previews, because i18n reads the lang off location.search per window.
    const win = window.open(
      PRESENTER_PATH + window.location.search,
      PRESENTER_WINDOW_NAME,
      'popup=yes,width=1280,height=800',
    )
    if (!win) {
      console.warn('[deck] the notes window was blocked — allow pop-ups for this site')
      return
    }
    winRef.current = win
    setIsOpen(true)
    onExternalRef.current = false
    void placeOnPresenterScreen(win, false)
  }, [placeOnPresenterScreen])

  const swapDisplays = useCallback(() => {
    const win = winRef.current
    if (!win || win.closed) return
    onExternalRef.current = !onExternalRef.current
    void placeOnPresenterScreen(win, onExternalRef.current)
  }, [placeOnPresenterScreen])

  const swapRef = useRef(swapDisplays)
  swapRef.current = swapDisplays
  // Set below (needs startPairing); the bus handler calls through this ref.
  const pairCommandRef = useRef<(a: 'show' | 'new' | 'close' | 'direct') => void>(() => {})
  const directAnswerRef = useRef<(token: string) => void>(() => {})

  // Bus lifetime: one channel for the life of the deck window.
  useEffect(() => {
    const bus = new PresenterBus()
    busRef.current = bus
    bus.onRoomStatus = st => setPair(p => ({ ...p, code: bus.pairCode, status: st === 'closed' ? 'off' : st }))
    bus.onRoomPeer = () => setPair(p => (p.phone ? p : { ...p, phone: true }))
    bus.onDirectPhase = phase => setDirectWaiting(phase === 'showing')
    bus.onDirectStatus = s => { if (s === 'open' || s === 'closed' || s === 'off') setDirectWaiting(false) }
    if (bus.pairCode) setPair(p => ({ ...p, code: bus.pairCode, status: 'connecting' }))

    const meta = buildMeta()
    bus.onRelayOpen = () => {
      bus.post({ kind: 'meta', meta })
      bus.publish({ ...stateRef.current, ts: Date.now() })
    }

    const unsub = bus.subscribe(m => {
      if (m.kind === 'hello') {
        bus.post({ kind: 'meta', meta })
        bus.publish({ ...stateRef.current, ts: Date.now() })
        return
      }
      if (m.kind === 'pointer') {
        // Remember the phone is pointing, so the mouse laser yields to it.
        phonePointerAt.current = m.down ? performance.now() : 0
        if (m.down) phoneLaser.current = { style: m.style ?? 'laser', power: m.power ?? (m.style === 'saber' ? 1 : 0), trail: m.trail }
        if (phoneBlocked.current) return // the mouse holds the pointer (press and drag)
        for (const fn of pointerListeners.current) fn(m)
        return
      }
      if (m.kind !== 'command') return
      const h = handlersRef.current
      switch (m.command.type) {
        case 'next': h.onNext(); break
        case 'prev': h.onPrev(); break
        case 'goto': h.onGoTo(m.command.displayIndex); break
        case 'blank': h.onBlank(m.command.on); break
        case 'swap-displays': swapRef.current(); break
        case 'pair': pairCommandRef.current(m.command.action); break
        case 'direct-answer': directAnswerRef.current(m.command.token); break
        case 'timer':
          if (m.command.action === 'start') {
            setRunningSince(prev => (prev === null ? Date.now() : prev))
          } else if (m.command.action === 'pause') {
            setRunningSince(prev => {
              if (prev !== null) setBanked(b => b + Math.max(0, Date.now() - prev))
              return null
            })
          } else {
            setBanked(0)
            setRunningSince(prev => (prev === null ? null : Date.now()))
          }
          break
      }
    })

    const beat = window.setInterval(
      () => bus.publish({ ...stateRef.current, ts: Date.now() }),
      HEARTBEAT_MS,
    )

    // A reload of the deck window must not leave a stale notes window claiming
    // to be live. Publishing on mount is what re-synchronises the pair.
    bus.publish({ ...stateRef.current, ts: Date.now() })

    return () => {
      window.clearInterval(beat)
      unsub()
      bus.close()
      busRef.current = null
    }
  }, [])

  // Publish on every real change, so the notes window turns with the deck
  // rather than up to one heartbeat behind it.
  useEffect(() => {
    busRef.current?.publish(state)
  }, [state])

  /*
   * Start the clock the moment the talk actually starts — leaving the cover.
   * Presenters do not remember to press start, and a timer reading 00:00
   * twenty minutes in is worse than no timer.
   *
   * Once only, tracked in a ref. Keying the guard off `banked === 0` meant
   * pressing Reset while paused re-armed this effect and started the clock
   * again, which is the opposite of what Reset is for.
   */
  const autoStarted = useRef(runningSince !== null || banked > 0)
  useEffect(() => {
    if (displayIndex > 0 && !autoStarted.current) {
      autoStarted.current = true
      setRunningSince(prev => (prev === null ? Date.now() : prev))
    }
  }, [displayIndex])

  // Track the notes window closing, so S re-opens rather than focusing a ghost.
  useEffect(() => {
    if (!isOpen) return
    const poll = window.setInterval(() => {
      if (winRef.current?.closed) {
        winRef.current = null
        setIsOpen(false)
      }
    }, 1000)
    return () => window.clearInterval(poll)
  }, [isOpen])

  /*
   * There is deliberately no auto-close of the notes window here.
   *
   * A `pagehide` handler that closed it looked tidy and was a live-presenting
   * bug: pagehide fires on reload too, so every Cmd+R on the deck destroyed the
   * notes window on the other screen — and a reload mid-talk is exactly when
   * you least want to be re-opening windows. The window is named, so re-opening
   * reuses it, and it re-syncs off the mirror on its own. An orphaned notes
   * window after the talk is a far cheaper mistake.
   */

  /*
   * Hold the screen awake while presenting. A long answer on one slide is
   * enough for the projector to dim, which no amount of sync design survives.
   *
   * It belongs in the deck window: the spec rejects a request outright while
   * visibilityState is 'hidden', so a lock taken in the notes window dies the
   * moment the deck is fullscreened over it. The lock also auto-releases on any
   * loss of visibility, hence the re-acquire.
   */
  useEffect(() => {
    type Sentinel = { released: boolean; release: () => Promise<void> }
    const nav = navigator as Navigator & {
      wakeLock?: { request: (t: 'screen') => Promise<Sentinel> }
    }
    if (!nav.wakeLock) return
    let sentinel: Sentinel | null = null
    let dropped = false

    const acquire = async () => {
      if (dropped || document.visibilityState !== 'visible') return
      if (sentinel && !sentinel.released) return
      try {
        sentinel = await nav.wakeLock!.request('screen')
      } catch {
        // Denied, or the OS is on battery saver. Nothing to say about it.
      }
    }
    void acquire()
    document.addEventListener('visibilitychange', acquire)
    return () => {
      dropped = true
      document.removeEventListener('visibilitychange', acquire)
      void sentinel?.release().catch(() => {})
    }
  }, [])

  /** Start pairing (new code unless one is live) — returns the code. */
  const startPairing = useCallback((fresh = false): string | null => {
    const bus = busRef.current
    if (!bus) return null
    const code = !fresh && bus.pairCode ? bus.pairCode : newPairCode()
    bus.startPairing(code)
    setPair({ code, status: 'connecting', phone: false })
    return code
  }, [])
  const stopPairing = useCallback(() => {
    busRef.current?.stopPairing()
    setPair({ code: null, status: 'off', phone: false })
  }, [])

  /**
   * Show the pairing card. With the notes window open it appears THERE, not on
   * the projector — a code on the big screen invites the audience in.
   */
  const [cardShown, setCardShown] = useState(false)
  const showPairing = useCallback(() => {
    startPairing()
    setCardShown(true)
  }, [startPairing])
  const hidePairing = useCallback(() => setCardShown(false), [])

  /**
   * Direct link (direct-link.ts): the card asks for it once its webcam is on, because
   * a page with camera permission gets real local addresses instead of mDNS names,
   * which is what lets a phone on the same hotspot find the laptop with no internet.
   */
  const [directOffer, setDirectOffer] = useState<string | null>(null)
  /** The phone is holding its answer QR up: the card (and webcam) must not close yet. */
  const [directWaiting, setDirectWaiting] = useState(false)
  const startDirect = useCallback(() => {
    const bus = busRef.current
    if (!bus || bus.directOpen) return
    void bus.startDirect().then(token => setDirectOffer(token))
  }, [])
  const acceptDirect = useCallback((token: string) => {
    void busRef.current?.acceptDirect(token)
  }, [])
  directAnswerRef.current = acceptDirect
  useEffect(() => {
    if (cardShown) return
    setDirectOffer(null)
    setDirectWaiting(false)
    // The phone may still send its answer through the room just after the card closes.
    const t = window.setTimeout(() => busRef.current?.abandonDirect(), 20_000)
    return () => window.clearTimeout(t)
  }, [cardShown])

  pairCommandRef.current = action => {
    if (action === 'show') showPairing()
    else if (action === 'new') { startPairing(true); setCardShown(true) }
    else if (action === 'direct') startDirect()
    else hidePairing()
  }
  // Mirror the card to the notes window (local channel only).
  useEffect(() => {
    busRef.current?.postLocal({ kind: 'pair', pair: { ...pair, show: cardShown && isOpen, direct: directOffer, waiting: directWaiting } })
  }, [pair, cardShown, isOpen, directOffer, directWaiting])
  // A phone connected → the card has done its job.
  useEffect(() => {
    if (!pair.phone || !cardShown || directWaiting) return
    const t = window.setTimeout(() => setCardShown(false), 1800)
    return () => window.clearTimeout(t)
  }, [pair.phone, cardShown, directWaiting])
  // A phone that showed its code and then nothing happened: give up after 45 s.
  useEffect(() => {
    if (!directWaiting) return
    const t = window.setTimeout(() => setDirectWaiting(false), 45_000)
    return () => window.clearTimeout(t)
  }, [directWaiting])

  return {
    open, isOpen, swapDisplays, pair, startPairing, stopPairing,
    /** Card visible on the DECK (only when the notes window is closed). */
    pairCardOnDeck: cardShown && !isOpen,
    showPairing, hidePairing,
    /** Direct link: the offer for the QR, and the hooks the card calls. */
    directOffer, directWaiting, startDirect, acceptDirect,
    /** The phone's air pointer stream, for LaserOverlay. */
    subscribePointer,
    /** Feed a pointer message in locally (the mouse laser), as if the phone sent it. */
    emitPointer,
    /** The phone has the pointer: local sources (the mouse laser) keep quiet. */
    phonePointing,
    blockPhonePointer,
    phoneLaserState,
  }
}

export type { Command }
