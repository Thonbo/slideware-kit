import { createContext, useContext, useEffect, useRef } from 'react'

/** Size of the card in slide units (the 1920x1080 design size scaled to fit): wider or taller than 1920x1080 when the window is not 16:9 */
export interface SlideArea { w: number; h: number }

export const SlideContext = createContext<{ isActive: boolean; area: SlideArea }>({ isActive: false, area: { w: 1920, h: 1080 } })
export const useSlideContext = () => useContext(SlideContext)
export const useSlideArea = () => useContext(SlideContext).area

/**
 * A synchronous, cancellable request sent by DeckController before it starts a
 * card transition. A slide can consume it to reveal its next (or previous)
 * internal state instead. Keeping this at the deck boundary means keyboard,
 * clicker, wheel, presenter controls, and the on-screen arrows all behave the
 * same way.
 */
export const IN_SLIDE_NAVIGATION_EVENT = 'deck:in-slide-navigation'

export type InSlideDirection = 'next' | 'prev'

export interface InSlideNavigation {
  /**
   * Return true when this press belongs to an internal build. Return false only
   * once the slide is fully built, so the controller can navigate onward.
   */
  next?: () => boolean
  /**
   * Return true when there is a previous internal build to restore. Return
   * false at the first build, so the controller can navigate backward.
   */
  prev?: () => boolean
}

/**
 * Opt a slide into standard presentation builds. Normal Next/Previous input
 * (keyboard, clicker, wheel, presenter controls and on-screen controls) is
 * offered to the active slide before the deck transitions. Direct jumps from
 * the slide map and number field intentionally bypass builds.
 */
export function useInSlideNavigation({ next, prev }: InSlideNavigation): void {
  const { isActive } = useSlideContext()
  const handlers = useRef({ next, prev })
  handlers.current = { next, prev }

  useEffect(() => {
    const handleNavigation = (event: Event) => {
      if (!isActive || !(event instanceof CustomEvent)) return
      const direction = event.detail?.direction as InSlideDirection | undefined
      const handled = direction === 'next'
        ? handlers.current.next?.()
        : direction === 'prev'
          ? handlers.current.prev?.()
          : false
      if (handled) event.preventDefault()
    }

    window.addEventListener(IN_SLIDE_NAVIGATION_EVENT, handleNavigation)
    return () => window.removeEventListener(IN_SLIDE_NAVIGATION_EVENT, handleNavigation)
  }, [isActive])
}
