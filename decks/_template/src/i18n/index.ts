import { DA } from './da'

/**
 * Language layer.
 *
 *   (no query)   -> English  (default)
 *   ?lang=da     -> Danish
 *
 * English is both the default and the single source of truth: the slide markup
 * is generated from Deck v2.dc.html, and the Figma file holds the same English
 * copy, so the two can be diffed against each other directly. Danish is a
 * lookup table applied at render time (see ../../i18n/da.json), never a second
 * set of slides — one HTML source, one Figma file, one translation map.
 *
 * Translation happens on TEXT NODES after the markup is in the DOM, not by
 * string-replacing the markup. That matters: matching whole text nodes makes a
 * short string like "Play" or "Progress" impossible to accidentally substitute
 * inside a longer sentence, and it reaches <text> inside the SVG charts too.
 */
export type Lang = 'da' | 'en'

export const LANG: Lang =
  (typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('lang') === 'da')
    ? 'da'
    : 'en'

/** Translate every text node beneath `root` in place. No-op for English. */
export function localise(root: HTMLElement, lang: Lang = LANG): number {
  if (lang !== 'da') return 0

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  const nodes: Text[] = []
  while (walker.nextNode()) nodes.push(walker.currentNode as Text)

  let hits = 0
  for (const node of nodes) {
    const raw = node.nodeValue ?? ''
    const key = raw.trim()
    if (!key) continue
    const translated = DA[key]
    if (translated === undefined) continue
    // Preserve the node's surrounding whitespace — the deck's markup is
    // indented, and collapsing it would change inline spacing.
    node.nodeValue = raw.replace(key, translated)
    hits++
  }
  return hits
}

/** Strings that live outside slide markup. */
export const CHROME = {
  title: { en: 'Slideware deck', da: 'Slideware deck' },
} as const
