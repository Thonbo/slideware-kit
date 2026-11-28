import { useEffect, useRef } from 'react'
import { localise } from '@deck/i18n'

/**
 * Slide — the only thing the shell adds around deck markup.
 *
 * The deck authored each slide as <section class="slide …"> inside a
 * <deck-stage> that carried the type scale. Here that scale lives on
 * .deck-root, so every slide is wrapped once and the section is otherwise
 * identical to Deck v2.dc.html.
 *
 * The markup is set on the <section> ITSELF, not on a child wrapper. That
 * matters: the deck leans on direct-child selectors — `.half-bleed > .slide-title`
 * sets the copy column offset, `.slide > .slide-title` carries a -1cap top
 * trim — and any intermediate element silently breaks them. `display: contents`
 * does not help, because it removes the box from layout but leaves the element
 * in the DOM tree where selectors still see it.
 *
 * Danish is applied after the markup is in the DOM (see ../i18n). The markup
 * itself stays English so there is one HTML source of truth to maintain.
 */
export function Slide({ variant, markup }: { variant: string; markup: string }) {
  const ref = useRef<HTMLElement>(null)

  useEffect(() => {
    if (ref.current) localise(ref.current)
  }, [markup])

  return (
    <div className="deck-root">
      <section
        ref={ref}
        className={`slide ${variant}`}
        dangerouslySetInnerHTML={{ __html: markup }}
      />
    </div>
  )
}
