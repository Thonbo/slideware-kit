/**
 * brand.ts — the one place a deck says who it is for.
 *
 * Everything that used to be hard-coded to a single talk (window title, logo
 * wordmark, notes-window title) reads from here. `scripts/new-deck.sh` fills
 * it in; edit by hand afterwards.
 */
export const BRAND = {
  /** Browser tab + notes-window title. */
  title: 'Untitled deck',
  /** Shown on the cover label line and in the presenter view. */
  event: 'Event name',
  /** Wordmark drawn bottom-left on every slide. Swap <Logo/> for an SVG if the brand has one. */
  wordmark: 'Brand',
  /** Accent used for the full-stop in the wordmark. Falls back to the theme emphasis colour. */
  wordmarkAccent: 'var(--color-emphasis)',
  /** Language of the speaker notes. The deck chrome is English. */
  /** Show the "Next Theme" button in the control bar. Off by default; on here because the template demos live theme switching. */
  themeSwitcher: true,
  notesLang: 'en' as 'en' | 'da',
} as const
