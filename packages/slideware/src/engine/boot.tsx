import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { MDXProvider } from '@mdx-js/react'
import '@styles/fonts.css'
import '@styles/tokens.css'
import '@styles/base.css'
import '@styles/tailwind.css'
// Deck-level CSS last: its own @font-face rules (e.g. licensed fonts) and any extra styling.
import '@deck/deck.css'
import { LANG, CHROME } from '@deck/i18n'
import { BRAND } from '@deck/brand'
import { themes, DEFAULT_THEME_ID } from '@presentation/theme-registry'
import { DeckStage } from '@components/DeckStage'
import { IconSprite } from '@components/IconSprite'
import { ExportView } from '@components/ExportView'
import { PresenterView } from '@components/PresenterView'
import { SlidePreview } from '@components/SlidePreview'
import { PRESENTER_ROUTE } from './presenter-sync'
import { route } from './asset'

/**
 * boot — the whole deck app. A deck's main.tsx is one line: `boot()`.
 *
 * Four entry points off one bundle, all relative to the deploy base:
 *   /            the deck
 *   /notes       presenter window (S)
 *   /export      Figma capture view
 *   ?preview=id  one slide, scaled to the window
 * /notes and /export are client-routed and need a 200-redirect when hosted.
 */
export function boot(): void {
  document.documentElement.lang = LANG
  // Every route gets the deck's theme — preview, notes and export too, not just
  // the deck view (DeckController re-applies it there on its own).
  const theme = themes.find(t => t.id === DEFAULT_THEME_ID)
  if (theme) document.documentElement.className = theme.cssClass
  document.title = BRAND.title || CHROME.title[LANG]

  const root = document.getElementById('root')
  if (!root) throw new Error('#root element not found')

  const path = route()
  const previewId = new URLSearchParams(window.location.search).get('preview')

  const view =
    path === '/export' ? <ExportView /> :
    path === PRESENTER_ROUTE ? <PresenterView /> :
    previewId ? <SlidePreview slideId={previewId} /> :
    (
      <MDXProvider>
        <IconSprite />
        <DeckStage />
      </MDXProvider>
    )

  createRoot(root).render(<StrictMode>{view}</StrictMode>)
}
