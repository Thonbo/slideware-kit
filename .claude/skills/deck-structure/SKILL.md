---
name: deck-structure
description: Map of the Slideware app — what lives in the @thonbo/slideware package vs a deck, the alias contract, registry, routes, keys, presenter sync and relay. Read before changing engine code, adding a feature that crosses decks, or when unsure where a file belongs. Triggers on "where does X live", "engine change", "add a feature to all decks", "how does the presenter view work".
---

# Slideware structure

## Two halves

```
packages/slideware/          @thonbo/slideware — shared by every deck (npm workspace)
  vite.ts                    slidewareConfig(): aliases, base path, plugins
  src/engine/                deck-controller (GSAP card stack), types, transition-presets,
                             presenter-sync (BroadcastChannel + relay WebSocket), asset(), boot()
  src/components/            DeckStage, SlideCard, PresenterView, DrawOverlay (pen), Lightbox,
                             SlidePreview, ExportView, SlideContext (builds + area), and the
                             design-system primitives: SlideItem, Header, Statement, InfoBox,
                             LabelTag, Ghost, Logo, SlideIcon, GradientPanel, SpecSlide, HtmlSlide
  src/styles/                tokens.css (foundation + every theme), tailwind.css, base.css, fonts.css
  src/design-system/         DESIGN.md + tokens json

decks/<name>/                one talk — content only
  src/brand.ts               title, event, wordmark, notes language
  src/slides/                cover.tsx + NN-name.tsx
  src/presentation/          slide-registry.ts, speaker-notes.ts, theme-registry.ts
  src/i18n/                  optional Danish lookup
  public/                    img/, thumbs/, import/, fonts the deck alone needs
  CLAUDE.md                  source of truth, design system, image style, deck rules
```

## Alias contract
The package imports deck content only through aliases, which are resolved per deck by `slidewareConfig`:
`@slides/cover`, `@presentation/{slide-registry,speaker-notes,theme-registry}`, `@deck/brand`, `@deck/i18n`.
A deck must provide all of them. The package must never import a relative path out of itself.

Engine aliases: `@engine/*`, `@components/*`, `@styles/*`, `@design-system/*`.

## Deck options (no engine fork needed)
| Need | How |
|---|---|
| Client logo, different header, icon set, stage background | `src/overrides/<Name>.tsx` replaces `@components/<Name>` for this deck only |
| Deck-only fonts (e.g. licensed Benton), tokens, stylesheet | `src/deck.css`, loaded after the package styles. `@import` goes first. |
| Strict 16:9 card (baseline-grid layouts) | `cardFit: 'fixed'` in `brand.ts` (default `'fill'`, the card fills any window shape) |
| Live "Next Theme" button | `themeSwitcher: true` in `brand.ts`, cycling the deck's theme registry |
| Cover thumbnail in the M map | `export const coverThumbnail` in `slide-registry.ts` |
| Several cuts of one deck | `deck.json` `"variants"` (each a slug + Vite `--mode`). Read `import.meta.env.MODE` in code. |
| Extra Vite plugins (meta tags, …) | `slidewareConfig(dir, { plugins: [...] })` in the deck's `vite.config.ts` |

## Where a change goes
| Change | Place |
|---|---|
| New slide, notes, order | deck |
| A reusable slide pattern (e.g. "quote with photo") | package `components/`, plus an example in `decks/_template` |
| A new transition preset | `engine/transition-presets.ts`, plus a registry id |
| A theme | `styles/tokens.css` + `design-systems/<name>/` + the deck's theme-registry |
| Key bindings, presenter, pen, relay protocol | `components/DeckStage.tsx`, `engine/presenter-sync.ts` |

Engine changes reach every deck at once. Build `decks/_template` **and** each live deck before calling it done (`npm run build:site`).

## Routes (relative to base)
`/` deck · `/notes` presenter window · `/export` capture view · `?preview=<id>` one slide · `?lang=da` · `?relay=host:port` phone link.
Decks are served from `/<deck>/`, so every public path must go through `asset('img/x.jpg')`.

## Keys
→ ↓ Space PageDown next · ← ↑ PageUp back · S presenter · M map · B or . blank · P (or L) mouse laser, scroll or Shift+↑↓ for power · Shift+P pen (E clears) · Shift+X burn the page · F fullscreen · Esc.

## Presenter link
The deck window is the **only writer** of state (`DeckState`: displayIndex, total, blanked, timer). Every other screen sends `Command`s (next, prev, goto, blank, timer).
Transports: BroadcastChannel (same machine), localStorage fallback, and the relay WebSocket (phone). `meta` messages carry the slide list and notes to screens that cannot import the registry.

## Gotchas
- Tailwind scans the package through `@source ".."` in `tailwind.css`. Without it, package utility classes silently disappear.
- `useSlideArea()` is the real card size in slide units. Use it for anything full-bleed.
- GSAP transitions do not run while the browser pane is hidden. Screenshots of a hidden pane can be half-rendered.
