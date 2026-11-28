import type React from 'react'

// ─── Primitives ──────────────────────────────────────────────────────────────

export type SlideType = 'mdx' | 'tsx'
export type ThemeId = string
export type TransitionPresetId = string

/**
 * Where a card sits in the z-stacked scene at any given moment.
 * The engine drives GSAP transitions between these positions.
 */
export type StackPosition =
  | 'active'       // foreground — full scale, full contrast
  | 'prev'         // just behind active, offset back
  | 'next'         // queued in front, waiting to enter
  | 'background'   // deep in the stack — scaled down, blurred, dimmed
  | 'hidden'       // off-stage entirely

// ─── Slide Registry ──────────────────────────────────────────────────────────

export interface PreloadConfig {
  /** Asset paths to prefetch (images, video, etc.) */
  assets: string[]
  /**
   * eager    = fetch immediately when app loads
   * adjacent = fetch when slide is 1 away from active
   */
  strategy: 'eager' | 'adjacent'
}

export interface SlidePerformanceConfig {
  /** Rough asset weight bucket — used by the performance overlay */
  weight: 'light' | 'medium' | 'heavy'
  /** Whether a reduced-motion/reduced-asset fallback exists */
  hasSafeMode: boolean
}

export interface PresenterMetadata {
  /** Estimated speaking time in seconds */
  estimatedDuration?: number
  /** Talking cues shown in presenter overlay */
  cues?: string[]
}

export interface SlideRegistryEntry {
  id: string
  /**
   * Human-readable slide name, from data-label in Deck v2.dc.html. Carries no
   * slide number — the id encodes position and the menu shows the index in its
   * own column, so repeating it in the name is noise. Section fronts keep their
   * *section* number ("02 · A-side"), which is part of the name, not the count.
   */
  label: string
  /** Small preview picture of the slide, shown in the M slide map. Not the slide itself. */
  thumbnail?: string
  order: number
  type: SlideType
  /**
   * Lazy import for both MDX and TSX slides.
   * MDX: () => import('../slides/01-intro.mdx')
   * TSX: () => import('../slides/03-demo')
   */
  component: () => Promise<{ default: React.ComponentType }>
  /**
   * If set, this slide renders with this theme by default.
   * Absent = inherits global theme.
   */
  themeOverride?: ThemeId
  /**
   * If true, global theme swaps do NOT affect this slide.
   * themeOverride becomes the permanent theme for this slide.
   */
  themeLocked?: boolean
  transitionPreset: TransitionPresetId
  preload: PreloadConfig
  performance: SlidePerformanceConfig
  notes?: string
  presenter?: PresenterMetadata
  /**
   * Parked slides stay in the registry but are left out of the deck: not shown,
   * not counted, not in the slide map or the presenter view. Delete the flag to
   * bring one back.
   */
  parked?: boolean
  /** Ordered Figma child frames represented as builds within this one deck card. */
  buildGroup?: string
  buildSteps?: { id: string; name: string; legacySlideId: string }[]
  /** A legacy entry retained for source/notes, now presented inside this build owner. */
  buildOwner?: string
  chapter?: string
}

// ─── Transition Presets ───────────────────────────────────────────────────────

/** GSAP tween vars — kept loose to allow any GSAP property */
export type GSAPVars = Record<string, number | string | boolean | undefined>

/**
 * Minimal GSAP timeline surface exposed to buildTimeline.
 * Avoids importing the full GSAP types into the engine type file.
 */
export interface GSAPTimeline {
  to(targets: Element | object, vars: object, position?: string | number): this
  set(targets: Element | object, vars: object, position?: string | number): this
}

export interface TransitionPreset {
  id: TransitionPresetId
  label: string
  /** Total transition duration in seconds */
  duration: number
  /**
   * Y-axis motion blur via SVG feGaussianBlur.
   * 'svg-y' = directional blur on the card wrapper (no conflict with card's own filter).
   * Omit or false = no motion blur overlay.
   */
  motionBlur?: 'svg-y' | false
  /** The card entering the active foreground position */
  incoming: {
    from: GSAPVars
    to: GSAPVars
    ease: string
  }
  /** The card leaving the active position, falling back */
  outgoing: {
    to: GSAPVars
    ease: string
  }
  /** Cards already in background — repositioned to make room */
  background: {
    to: GSAPVars
    ease: string
    stagger?: number
  }
  /**
   * Optional full timeline builder for presets that need per-property easing,
   * multi-segment keyframes, or staggered timing between properties.
   *
   * When present the engine skips the generic from→to tweens and hands
   * the timeline directly to the preset. The builder must add all tweens
   * at position 0. `dur` is already speed-multiplier-adjusted.
   *
   * `incoming.from`, `incoming.to`, and `outgoing.to` are still required —
   * the engine uses them for initCardPositions and gsap.set() setup.
   */
  buildTimeline?: (
    tl: GSAPTimeline,
    outgoing: HTMLElement,
    incoming: HTMLElement,
    dur: number,
    direction: 'forward' | 'backward'
  ) => void
}

// ─── Theme Registry ───────────────────────────────────────────────────────────

export interface ThemeRegistryEntry {
  id: ThemeId
  label: string
  /**
   * CSS class applied to <html>.
   * Switching theme = document.documentElement.className = cssClass
   * CSS variables defined under this class do the rest — no re-render.
   */
  cssClass: string
}

// ─── Engine State ─────────────────────────────────────────────────────────────

/**
 * Runtime state owned by DeckController — not React.
 * React subscribes via onStateChange() and re-renders only when needed.
 */
export interface DeckEngineState {
  activeIndex: number
  prevIndex: number | null
  direction: 'forward' | 'backward' | null
  isTransitioning: boolean
  /**
   * Where the deck is heading while a transition (or a queue of rapid clicks)
   * is running; null when settled. The presenter link publishes this instead of
   * activeIndex, so the phone and notes window show the next slide's notes the
   * moment the click lands, not when the card animation finishes.
   */
  targetIndex: number | null
  globalTheme: ThemeId
  safeMode: boolean
}

export interface DeckOptions {
  initialTheme: ThemeId
  themes: ThemeRegistryEntry[]
  transitionPresets: TransitionPreset[]
  safeMode?: boolean
}
