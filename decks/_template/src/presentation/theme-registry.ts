import type { ThemeRegistryEntry } from '@engine/types'

/**
 * Theme registry.
 *
 * cssClass is applied to <html>. CSS custom properties defined under
 * that class in tokens.css override the semantic layer — no JS re-render needed.
 *
 * Theme precedence in the deck:
 *   global theme  >  slide themeOverride default
 *   unless slide has themeLocked: true, in which case its themeOverride wins always.
 */
export const themes: ThemeRegistryEntry[] = [
  {
    id: 'modernist',
    label: 'Modernist',
    cssClass: 'theme-modernist',
  },
  {
    id: 'default',
    label: 'Default',
    cssClass: 'theme-default',
  },
  {
    id: 'dark-orange',
    label: 'Dark Orange',
    cssClass: 'theme-dark-orange',
  },
]

export const DEFAULT_THEME_ID = 'default'
