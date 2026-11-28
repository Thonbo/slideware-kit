import { gsap } from 'gsap'
import { Flip } from 'gsap/Flip'
import { Observer } from 'gsap/Observer'
import type {
  SlideRegistryEntry,
  DeckEngineState,
  DeckOptions,
  ThemeId,
  TransitionPreset,
} from './types'

gsap.registerPlugin(Flip, Observer)

type StateChangeCallback = (state: DeckEngineState) => void

export class DeckController {
  private containerEl: HTMLElement
  private slides: SlideRegistryEntry[]
  private options: DeckOptions
  private state: DeckEngineState
  private observers: StateChangeCallback[] = []
  private gsapObserver: ReturnType<typeof Observer.create> | null = null
  private speedMultiplier = 1.0
  private transitionOverride: string | null = null

  // ─── Base transition ────────────────────────────────────────────────────────
  private activeTl: ReturnType<typeof gsap.timeline> | null = null
  private currentToIndex = -1      // target index of the in-flight base transition
  private pendingQueue: number[] = [] // targets queued while a transition is active
  // Time between consecutive layer starts — small relative to transition duration
  // so multiple slides are all animating simultaneously during a fast-scroll burst.
  private readonly LAYER_STAGGER_SEC = 0.1
  private initRafId: number | null = null

  // ─── Layer / burst fields ───────────────────────────────────────────────────
  // Rapid scrolls fire as independent "layer" timelines on top of whatever is
  // already running — no killing, no snapping. Each new card gets a higher
  // z-index so the latest arrival sits on top. Once every layer has landed,
  // finalizeBurst() hides the intermediates and settles final state.
  private layerZ = 20                       // bumped per layer so newer cards float up
  private layerCount = 0                    // number of layer timelines still in-flight
  private finalLayerTarget: number | null = null  // toIndex of the most-recently-launched layer

  // ─── Wheel / touch pacing ───────────────────────────────────────────────────
  // Fast scrolling through the deck is a feature, not a fault: a burst of steps
  // is what feeds the layer stacking above, and several slides per second is the
  // intended feel. What is NOT wanted is an uncontrolled run — a trackpad flick
  // is not one event, and macOS momentum keeps firing wheel events for well over
  // a second after the fingers have left the glass. Ungoverned, one flick walked
  // twenty-odd slides.
  //
  // So the wheel is governed rather than gated, by two limits:
  //   MIN_STEP_MS            — floor on the interval between steps, i.e. a
  //                            ceiling on slides per second.
  //   MAX_STEPS_PER_GESTURE  — hard cap for a single unbroken gesture, however
  //                            long its momentum runs.
  //
  // The hard part is knowing when one gesture ends and the next begins. Silence
  // alone is not a reliable boundary: a real macOS momentum tail thins out to
  // gaps of several hundred milliseconds while still coasting, so a quiet timer
  // short enough to feel responsive expires mid-swipe and hands the rest of that
  // same swipe a fresh allowance. That is how a "quick swipe" reached 17 slides.
  //
  // The delta profile is the reliable signal. Momentum only ever decays, so a
  // raw event substantially larger than the ones before it can only be the hand
  // pushing again — that, not silence, starts a new gesture. Silence is kept as
  // a slower backstop for when the wheel genuinely stops.
  private readonly GESTURE_QUIET_MS = 400
  private readonly MIN_STEP_MS = 110
  private readonly MAX_STEPS_PER_GESTURE = 10
  // A fresh push has to clear the coasting deltas by this much to count.
  private readonly PUSH_RATIO = 1.5
  private readonly PUSH_FLOOR = 15
  private gestureSteps = 0
  private lastStepAt = 0
  private prevAbsDelta = 0
  private gestureQuietTimer: ReturnType<typeof setTimeout> | null = null

  constructor(
    containerEl: HTMLElement,
    slides: SlideRegistryEntry[],
    options: DeckOptions
  ) {
    this.containerEl = containerEl
    this.slides = slides
    this.options = options
    this.state = {
      activeIndex: 0,
      prevIndex: null,
      direction: null,
      isTransitioning: false,
      targetIndex: null,
      globalTheme: options.initialTheme,
      safeMode: options.safeMode ?? false,
    }

    this.applyTheme(options.initialTheme)
    this.initObserver()
    this.initRafId = requestAnimationFrame(() => {
      this.initRafId = null
      this.initCardPositions()
    })
  }

  // ─── Navigation ────────────────────────────────────────────────────────────
  //
  // During a transition, next/prev/goTo push to pendingQueue using the queue
  // tail as "from" so every rapid scroll advances by one step.
  // The overlap callback fires each queued item as a layerIn() — an independent
  // incoming animation that stacks on top of whatever is already running.

  next(): void {
    if (!this.state.isTransitioning && this.consumeInSlideNavigation('next')) return
    const from = this.state.isTransitioning
      ? (this.pendingQueue.at(-1) ?? this.finalLayerTarget ?? this.currentToIndex)
      : this.state.activeIndex
    const target = from + 1
    if (target >= this.slides.length) return
    if (!this.state.isTransitioning) {
      this.transition(target, 'forward')
    } else {
      this.pendingQueue.push(target)
      this.setState({ targetIndex: target })
    }
  }

  prev(): void {
    if (!this.state.isTransitioning && this.consumeInSlideNavigation('prev')) return
    const from = this.state.isTransitioning
      ? (this.pendingQueue.at(-1) ?? this.finalLayerTarget ?? this.currentToIndex)
      : this.state.activeIndex
    const target = from - 1
    if (target < 0) return
    if (!this.state.isTransitioning) {
      this.transition(target, 'backward')
    } else {
      this.pendingQueue.push(target)
      this.setState({ targetIndex: target })
    }
  }

  goTo(index: number): void {
    if (index < 0 || index >= this.slides.length) return
    const effective = this.state.isTransitioning
      ? (this.pendingQueue.at(-1) ?? this.finalLayerTarget ?? this.currentToIndex)
      : this.state.activeIndex
    if (index === effective) return
    if (!this.state.isTransitioning) {
      this.transition(index, index > effective ? 'forward' : 'backward')
    } else {
      // Direct jump — replace the whole queue; don't animate through intermediates
      this.pendingQueue = [index]
      this.setState({ targetIndex: index })
    }
  }

  // ─── Theme ─────────────────────────────────────────────────────────────────

  setTheme(themeId: ThemeId): void {
    this.applyTheme(themeId)
    this.setState({ globalTheme: themeId })
  }

  private applyTheme(themeId: ThemeId): void {
    const theme = this.options.themes.find((t) => t.id === themeId)
    if (!theme) return
    document.documentElement.className = theme.cssClass
  }

  // ─── Preset / speed ────────────────────────────────────────────────────────

  setTransitionPreset(id: string): void {
    this.activeTl?.kill()
    this.activeTl = null
    this.pendingQueue = []
    this.layerZ = 20
    this.layerCount = 0
    this.finalLayerTarget = null
    this.transitionOverride = id
    this.setState({ isTransitioning: false, direction: null })
    requestAnimationFrame(() => this.initCardPositions())
  }

  setSpeed(multiplier: number): void {
    this.speedMultiplier = Math.max(0.1, multiplier)
  }

  toggleSafeMode(): void {
    const safeMode = !this.state.safeMode
    this.setState({ safeMode })
    if (safeMode) {
      this.containerEl.setAttribute('data-safe-mode', 'true')
    } else {
      this.containerEl.removeAttribute('data-safe-mode')
    }
  }

  // ─── State subscription ────────────────────────────────────────────────────

  getState(): DeckEngineState {
    return { ...this.state }
  }

  onStateChange(cb: StateChangeCallback): () => void {
    this.observers.push(cb)
    return () => {
      this.observers = this.observers.filter((o) => o !== cb)
    }
  }

  // ─── Pause / resume ─────────────────────────────────────────────────────────

  /** Disable wheel/touch/keyboard input — cards stay where they are. */
  pause(): void {
    this.gsapObserver?.disable()
    window.removeEventListener('keydown', this.handleKeyDown)
  }

  /** Re-enable input after pause(). */
  resume(): void {
    this.gsapObserver?.enable()
    window.addEventListener('keydown', this.handleKeyDown)
  }

  /**
   * Treat the in-flight wheel gesture as already spent in full.
   *
   * For the caller that handles the title boundary itself: resume() re-enables
   * the Observer part-way through a flick, and without this the momentum tail
   * of the scroll that entered the deck would run straight on off the first
   * card. Keyboard callers must not use it — there is no gesture in flight, and
   * spending the allowance would cost the next one.
   */
  consumeGesture(): void {
    this.gestureSteps = this.MAX_STEPS_PER_GESTURE
  }

  /** Hide all cards — used when the title background is the active view. */
  hideAll(): void {
    // Cancel any pending initCardPositions that would re-show card 0
    if (this.initRafId !== null) {
      cancelAnimationFrame(this.initRafId)
      this.initRafId = null
    }
    const cardEls = this.containerEl.querySelectorAll<HTMLElement>('[data-card-index]')
    cardEls.forEach((el) => gsap.set(el, { autoAlpha: 0, zIndex: 1 }))
  }

  /**
   * Animate the active card out (outgoing only — no incoming card, no shadow).
   * Used when returning to the title slide.
   */
  dismissCurrent(onComplete?: () => void): void {
    const preset = this.resolvePreset(this.slides[this.state.activeIndex])
    const activeEl = this.containerEl.querySelector<HTMLElement>(
      `[data-card-index="${this.state.activeIndex}"]`
    )

    if (!preset || !activeEl) {
      this.hideAll()
      onComplete?.()
      return
    }

    this.setState({ isTransitioning: true, direction: 'backward' })

    const dur = preset.duration * this.speedMultiplier

    const tl = gsap.timeline({
      onComplete: () => {
        this.activeTl = null
        this.hideAll()
        this.setState({ isTransitioning: false, direction: null })
        onComplete?.()
      },
    })

    // Set the active card to its resting state before animating out
    gsap.set(activeEl, { ...preset.incoming.to, zIndex: 10 })

    if (preset.buildTimeline) {
      // Use a plain object as the dummy "incoming" — tweens animate it harmlessly
      const dummy: Record<string, unknown> = { ...preset.incoming.from }
      // Temporarily strip data-card-clip so the shadow overlay isn't created
      const clipEl = activeEl.querySelector('[data-card-clip]')
      if (clipEl) clipEl.removeAttribute('data-card-clip')
      preset.buildTimeline(tl, activeEl, dummy as unknown as HTMLElement, dur, 'backward')
      if (clipEl) clipEl.setAttribute('data-card-clip', '')
    } else {
      tl.to(activeEl, {
        ...preset.outgoing.to,
        duration: dur,
        ease: preset.outgoing.ease,
        zIndex: 10,
      }, 0)
    }

    this.activeTl = tl
  }

  /** Reveal and animate to the given index from a hidden state. */
  revealAt(index: number): void {
    const preset = this.resolvePreset(this.slides[index])
    if (!preset) {
      this.setState({ activeIndex: index })
      this.initCardPositions()
      return
    }

    const incomingEl = this.containerEl.querySelector<HTMLElement>(
      `[data-card-index="${index}"]`
    )
    if (!incomingEl) {
      this.setState({ activeIndex: index })
      this.initCardPositions()
      return
    }

    // Hide all other cards
    const cardEls = this.containerEl.querySelectorAll<HTMLElement>('[data-card-index]')
    cardEls.forEach((el) => {
      const idx = Number(el.getAttribute('data-card-index'))
      if (idx !== index) {
        gsap.set(el, { autoAlpha: 0, zIndex: 1 })
      }
    })

    // Set incoming card to its start state and animate it in
    gsap.set(incomingEl, { ...preset.incoming.from, zIndex: 10 })

    // Presses that land while the card is still sliding in queue from THIS
    // slide (next/prev read currentToIndex), and run once it has landed —
    // otherwise a "next" during a #slide-id reveal jumped to the first slide.
    this.currentToIndex = index
    this.pendingQueue = []
    this.setState({ activeIndex: index, isTransitioning: true, direction: 'forward' })

    const dur = preset.duration * this.speedMultiplier

    const tl = gsap.timeline({
      onComplete: () => {
        this.activeTl = null
        const queued = this.pendingQueue.at(-1)
        this.pendingQueue = []
        this.setState({ isTransitioning: false, direction: null })
        if (queued !== undefined && queued !== index) this.goTo(queued)
      },
    })

    if (preset.buildTimeline) {
      // Dummy outgoing — title is a background, there's no real outgoing card.
      // A real (detached) element is required because preset.buildTimeline calls
      // .querySelector('[data-card-clip]') on outgoing; a plain object throws.
      // An empty div returns null → the shadow-overlay branch is skipped.
      const dummy = document.createElement('div')
      gsap.set(dummy, { ...preset.incoming.to })
      preset.buildTimeline(tl, dummy, incomingEl, dur, 'forward')
    } else {
      tl.to(incomingEl, {
        ...preset.incoming.to,
        duration: dur,
        ease: preset.incoming.ease,
        zIndex: 10,
      }, 0)
    }

    this.activeTl = tl
  }

  // ─── Cleanup ───────────────────────────────────────────────────────────────

  destroy(): void {
    this.activeTl?.kill()
    this.gsapObserver?.kill()
    if (this.gestureQuietTimer !== null) clearTimeout(this.gestureQuietTimer)
    this.containerEl.removeEventListener('wheel', this.noteWheel)
    this.containerEl.removeEventListener('touchmove', this.noteGestureActivity)
    window.removeEventListener('keydown', this.handleKeyDown)
    this.observers = []
  }

  // ─── Internal ──────────────────────────────────────────────────────────────

  private setState(partial: Partial<DeckEngineState>): void {
    // Settling (transition finished, burst finalised) always clears the target.
    if (partial.isTransitioning === false && !('targetIndex' in partial)) partial = { ...partial, targetIndex: null }
    this.state = { ...this.state, ...partial }
    this.observers.forEach((cb) => cb(this.getState()))
  }

  private initCardPositions(): void {
    const cardEls = this.containerEl.querySelectorAll<HTMLElement>('[data-card-index]')
    const defaultPreset = this.options.transitionPresets[0]

    cardEls.forEach((el) => {
      const idx = Number(el.getAttribute('data-card-index'))
      const preset = this.resolvePreset(this.slides[idx]) ?? defaultPreset

      gsap.set(el, { clearProps: 'transform,filter,opacity,visibility,zIndex' })

      if (idx === this.state.activeIndex) {
        gsap.set(el, { ...preset.incoming.to, zIndex: 10 })
      } else if (idx > this.state.activeIndex) {
        gsap.set(el, { ...preset.incoming.from, zIndex: 1, autoAlpha: 0 })
      } else {
        gsap.set(el, { ...preset.outgoing.to, zIndex: 1, autoAlpha: 0 })
      }
    })
  }

  /**
   * Base transition — handles the first nav in a burst.
   * Animates both the outgoing card (slide leaving) and the first incoming card.
   * If rapid scrolls arrive while this runs, they fire as layerIn() calls rather
   * than killing this timeline.
   */
  private transition(
    toIndex: number,
    direction: 'forward' | 'backward'
  ): void {
    const preset = this.resolvePreset(this.slides[toIndex])
    if (!preset) return

    this.currentToIndex = toIndex

    this.setState({
      isTransitioning: true,
      targetIndex: toIndex,
      prevIndex: this.state.activeIndex,
      direction,
    })

    const cardEls = this.containerEl.querySelectorAll<HTMLElement>('[data-card-index]')
    const incomingEl = this.containerEl.querySelector<HTMLElement>(
      `[data-card-index="${toIndex}"]`
    )
    const outgoingEl = this.containerEl.querySelector<HTMLElement>(
      `[data-card-index="${this.state.activeIndex}"]`
    )

    if (!incomingEl || !outgoingEl) {
      this.setState({ activeIndex: toIndex, isTransitioning: false })
      return
    }

    const dur = preset.duration * this.speedMultiplier

    const resetBlur = () => {
      const outFe = document.getElementById('mblur-out-fe')
      const inFe  = document.getElementById('mblur-in-fe')
      if (outFe) gsap.set(outFe, { attr: { stdDeviation: '0 0' } })
      if (inFe)  gsap.set(inFe,  { attr: { stdDeviation: '0 0' } })
    }

    const tl = gsap.timeline({
      onComplete: () => {
        this.activeTl = null
        resetBlur()

        if (this.finalLayerTarget === null) {
          // No layers launched — hide the outgoing card and settle normally
          gsap.set(outgoingEl, { autoAlpha: 0, zIndex: 1 })
          this.setState({ activeIndex: toIndex, isTransitioning: false, direction: null })
        }
        // else: a layerIn burst is running; finalizeBurst() will settle state
        // when the last layer completes. Just let this card sit where it landed.
      },
    })

    // Snap cards to start positions
    gsap.set(outgoingEl, { ...preset.incoming.to, zIndex: 10 })
    gsap.set(incomingEl, { ...preset.incoming.from, zIndex: this.layerZ })

    if (preset.buildTimeline) {
      preset.buildTimeline(tl, outgoingEl, incomingEl, dur, direction)
    } else {
      tl.to(outgoingEl, {
        ...preset.outgoing.to,
        duration: dur,
        ease: preset.outgoing.ease,
        zIndex: 10,
      }, 0)

      tl.to(incomingEl, {
        ...preset.incoming.to,
        duration: dur,
        ease: preset.incoming.ease,
        zIndex: this.layerZ,
      }, 0)
    }

    // All other cards: hidden behind
    cardEls.forEach((el) => {
      const idx = Number(el.getAttribute('data-card-index'))
      if (idx === this.state.activeIndex || idx === toIndex) return
      gsap.set(el, { ...preset.outgoing.to, zIndex: 1, autoAlpha: 0 })
    })

    if (preset.motionBlur === 'svg-y') {
      this.applyMotionBlur(tl, outgoingEl, incomingEl, dur)
    }

    // ── Fire next layer 0.1 s after this one starts, not near the end ─────
    // This keeps consecutive layers closely staggered so a fast-scroll burst
    // shows many slides animating simultaneously rather than one at a time.
    tl.call(() => {
      const pending = this.pendingQueue.shift()
      if (pending === undefined) return
      this.layerIn(pending, pending > toIndex ? 'forward' : 'backward')
    }, [], this.LAYER_STAGGER_SEC)

    this.activeTl = tl
  }

  /**
   * Layer transition — fired for every nav after the first in a rapid burst.
   * Only animates the incoming card; the outgoing card is already handled by
   * the base transition() timeline which keeps running undisturbed.
   * Each layer gets a higher z-index so the newest arrival floats on top.
   * Sets up its own overlap so the next queued item chains correctly.
   */
  private layerIn(toIndex: number, direction: 'forward' | 'backward'): void {
    const preset = this.resolvePreset(this.slides[toIndex])
    if (!preset) return

    this.layerZ += 5
    const myZ = this.layerZ
    this.layerCount++
    this.finalLayerTarget = toIndex

    const incomingEl = this.containerEl.querySelector<HTMLElement>(
      `[data-card-index="${toIndex}"]`
    )
    if (!incomingEl) {
      this.layerCount--
      return
    }

    const dur = preset.duration * this.speedMultiplier

    gsap.set(incomingEl, { ...preset.incoming.from, zIndex: myZ, autoAlpha: 1 })

    const layerTl = gsap.timeline({
      onComplete: () => {
        this.layerCount--
        if (this.layerCount === 0 && toIndex === this.finalLayerTarget) {
          this.finalizeBurst(toIndex, preset)
        }
      },
    })

    if (preset.buildTimeline) {
      // Dummy "outgoing" target — buildTimeline animates its properties but
      // they have no DOM effect. The incoming card gets the full handcrafted
      // per-property bezier animation, identical to the base transition.
      //
      // This must be a real (detached) element, not a plain object: presets
      // call outgoing.querySelector('[data-card-clip]') to drive the shadow
      // overlay, which throws on a plain object and aborts the timeline build
      // mid-way. An empty div returns null, so that branch is skipped cleanly —
      // the same approach the other two dummy-outgoing call sites already use.
      const dummy = document.createElement('div')
      gsap.set(dummy, { ...preset.incoming.to })
      preset.buildTimeline(layerTl, dummy, incomingEl, dur, direction)
      // Override whatever z buildTimeline set on incomingEl so layers stack correctly
      layerTl.set(incomingEl, { zIndex: myZ }, 0)
    } else {
      layerTl.to(incomingEl, {
        ...preset.incoming.to,
        duration: dur,
        ease: preset.incoming.ease,
        zIndex: myZ,
      }, 0)
    }

    // 0.1 s after this layer starts, fire the next queued one
    layerTl.call(() => {
      const pending = this.pendingQueue.shift()
      if (pending === undefined) return
      this.layerIn(pending, pending > toIndex ? 'forward' : 'backward')
    }, [], this.LAYER_STAGGER_SEC)
  }

  /**
   * Called once the last layer in a burst has completed.
   * Hides intermediate cards, resets layer counters, and settles engine state.
   */
  private finalizeBurst(finalIndex: number, preset: TransitionPreset): void {
    const cardEls = this.containerEl.querySelectorAll<HTMLElement>('[data-card-index]')
    cardEls.forEach((el) => {
      const idx = Number(el.getAttribute('data-card-index'))
      if (idx === finalIndex) {
        gsap.set(el, { ...preset.incoming.to, zIndex: 10 })
      } else {
        gsap.set(el, { autoAlpha: 0, zIndex: 1 })
      }
    })

    this.layerZ = 20
    this.layerCount = 0
    this.finalLayerTarget = null
    this.setState({ activeIndex: finalIndex, isTransitioning: false, direction: null })
  }

  /**
   * Adds Y-axis directional motion blur to the transition via SVG feGaussianBlur.
   */
  private applyMotionBlur(
    tl: ReturnType<typeof gsap.timeline>,
    _outgoing: HTMLElement,
    _incoming: HTMLElement,
    dur: number,
  ): void {
    const outFe = document.getElementById('mblur-out-fe')
    const inFe  = document.getElementById('mblur-in-fe')
    if (!outFe || !inFe) return

    gsap.set([outFe, inFe], { attr: { stdDeviation: '0 0' } })

    const peakAt   = dur * 0.30
    const peakDur  = dur * 0.10
    const clearDur = dur * 0.60

    tl.to(outFe, { attr: { stdDeviation: '0 18' }, duration: peakAt,  ease: 'power2.in'  }, 0)
    tl.to(outFe, { attr: { stdDeviation: '0 18' }, duration: peakDur, ease: 'none'       }, peakAt)
    tl.to(outFe, { attr: { stdDeviation: '0 0'  }, duration: clearDur, ease: 'power3.out' }, peakAt + peakDur)

    tl.to(inFe,  { attr: { stdDeviation: '0 14' }, duration: peakAt,  ease: 'power2.in'  }, dur * 0.10)
    tl.to(inFe,  { attr: { stdDeviation: '0 0'  }, duration: clearDur, ease: 'power3.out' }, dur * 0.10 + peakAt)
  }

  private resolvePreset(slide: SlideRegistryEntry): TransitionPreset | undefined {
    const id = this.transitionOverride ?? slide.transitionPreset
    return this.options.transitionPresets.find((p) => p.id === id)
      ?? this.options.transitionPresets[0]
  }

  /**
   * Give the active slide first refusal on normal navigation. The event is
   * synchronous and cancellable, so a handled in-slide reveal never enters the
   * transition queue or leaves a timeline/listener behind.
   */
  private consumeInSlideNavigation(direction: 'next' | 'prev'): boolean {
    const activeEl = this.containerEl.querySelector<HTMLElement>(
      `[data-card-index="${this.state.activeIndex}"]`
    )
    if (!activeEl) return false
    const event = new CustomEvent('deck:in-slide-navigation', {
      bubbles: true,
      cancelable: true,
      detail: { direction },
    })
    activeEl.dispatchEvent(event)
    return event.defaultPrevented
  }

  private initObserver(): void {
    this.gsapObserver = Observer.create({
      target: this.containerEl,
      type: 'wheel,touch',
      wheelSpeed: -1,
      onDown: () => this.step('prev'),
      onUp: () => this.step('next'),
      // Ignore drift, but stay quick off the mark — the pacing in step() is
      // what governs the run, so this only has to clear the noise floor of a
      // hand resting on a trackpad.
      tolerance: 20,
      preventDefault: true,
    })

    // Passive, and separate from the Observer: this has to see every event,
    // including the sub-tolerance ones the Observer discards.
    this.containerEl.addEventListener('wheel', this.noteWheel, { passive: true })
    this.containerEl.addEventListener('touchmove', this.noteGestureActivity, { passive: true })

    window.addEventListener('keydown', this.handleKeyDown)
  }

  /** Push "the gesture is over" back to GESTURE_QUIET_MS from now. */
  private noteGestureActivity = (): void => {
    if (this.gestureQuietTimer !== null) clearTimeout(this.gestureQuietTimer)
    this.gestureQuietTimer = setTimeout(() => {
      this.gestureQuietTimer = null
      this.endGesture()
    }, this.GESTURE_QUIET_MS)
  }

  private endGesture(): void {
    this.gestureSteps = 0
    this.prevAbsDelta = 0
  }

  /**
   * Raw wheel listener. Refreshes the quiet backstop, and starts a new gesture
   * when the hand pushes again — a delta clearly bigger than the one before it,
   * which decaying momentum cannot produce.
   *
   * Deltas also rise during the opening push of a swipe, which resets the count
   * a few times before the peak. That is harmless: the count is still near zero
   * there, and the cap does its work on the long coasting tail that follows.
   */
  private noteWheel = (e: WheelEvent): void => {
    const abs = Math.abs(e.deltaY)
    if (abs > this.PUSH_FLOOR && abs > this.prevAbsDelta * this.PUSH_RATIO) {
      this.endGesture()
    }
    this.prevAbsDelta = abs
    this.noteGestureActivity()
  }

  /**
   * Wheel/touch navigation: paced, and capped per gesture. Steps still arrive
   * fast enough to stack as layers — that burst is the intended behaviour.
   * Keyboard and the slide menu bypass this entirely; a key press is one
   * unambiguous instruction and needs no governing.
   */
  private step(direction: 'next' | 'prev'): void {
    // Also refresh from here, not just from the raw listener. Under load the
    // Observer can still be emitting changes after the browser has stopped
    // delivering wheel events to us; without this the quiet timer expires
    // mid-flick and hands the rest of the same gesture a fresh allowance.
    this.noteGestureActivity()
    if (this.gestureSteps >= this.MAX_STEPS_PER_GESTURE) return
    const now = performance.now()
    if (now - this.lastStepAt < this.MIN_STEP_MS) return
    this.lastStepAt = now
    this.gestureSteps++
    if (direction === 'next') this.next()
    else this.prev()
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    switch (e.key) {
      case 'ArrowRight':
      case 'ArrowDown':
      case ' ':
      case 'PageDown': // presentation clickers (Logitech, Kensington, phone-as-clicker)
        e.preventDefault()
        this.next()
        break
      case 'ArrowLeft':
      case 'ArrowUp':
      case 'PageUp':
        e.preventDefault()
        this.prev()
        break
    }
  }
}
