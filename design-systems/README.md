# Design systems

Each look ships as a theme class in `packages/slideware/src/styles/tokens.css`.
Pick one per deck by setting `DEFAULT_THEME_ID` in `src/presentation/theme-registry.ts`.

| Theme id | Look |
|---|---|
| `default` | White cards, violet accent `#7c3aed`, condensed serif display + Montserrat, violet stage |
| `dark-orange` | Dark cards, orange accent, Barlow Condensed + Poppins |
| `modernist` | Off-white ground, charcoal ink, one signal orange, flat zero-radius geometry, Archivo |

Full rules for the default look: `packages/slideware/src/design-system/DESIGN.md`.

## Adding a system

1. Make a folder here, `design-systems/<name>/`, with a `DESIGN.md` (feel, palette, type, motion) and a W3C `tokens.json`.
2. Write **one** `html.theme-<id> { … }` block in `tokens.css` that overrides the **semantic layer only**: surfaces, text, border, emphasis, card, stage background and font families. Foundation tokens stay shared.
3. Add it to the deck's `src/presentation/theme-registry.ts` (and `decks/_template` if every new deck should offer it).
4. The `deck-design-system` skill walks through it, including pulling tokens from Figma.

## Fonts

Free faces ship with the template: Montserrat, Poppins, Barlow Condensed.
Licensed faces are never committed. Drop the woff2 files into a deck's `public/fonts`
and add `@font-face` rules in its `src/deck.css`.
