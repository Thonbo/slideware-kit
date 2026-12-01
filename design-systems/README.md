# Design systems

A design system has two halves. The **soft context** is a `DESIGN.md`: the look and feel, the soft values and the
intent, written for humans and AI. The **hard context** is the `@thonbo/slideware` package, seen in **Storybook**
(`npm run storybook`, or live at https://slides.thonbo.com/slideware/storybook/). Each look ships as a theme class in
`packages/slideware/src/styles/tokens.css`.
Pick one per deck by setting `DEFAULT_THEME_ID` in `src/presentation/theme-registry.ts`.

| Theme id | Look |
|---|---|
| `default` | White cards, violet accent `#7c3aed`, condensed serif display + Montserrat, violet stage |
| `dark-orange` | Dark cards, orange accent, Barlow Condensed + Poppins |
| `modernist` | Off-white ground, charcoal ink, one signal orange, flat zero-radius geometry, Archivo |

The default look's soft context: `packages/slideware/src/design-system/DESIGN.md`. Use its structure for a new one.

## Adding a system

1. Make a folder here, `design-systems/<name>/`, with a `DESIGN.md` (the soft context, in the default's structure) and the W3C `tokens.json` the theme is made from.
2. Write **one** `html.theme-<id> { … }` block in `tokens.css` that overrides the **semantic layer only**: surfaces, text, border, emphasis, card, stage background and font families. Foundation tokens stay shared.
3. Add it to Storybook's theme list (`packages/slideware/.storybook/preview.tsx`) and check every story in it.
4. Add it to the deck's `src/presentation/theme-registry.ts` (and `decks/_template` if every new deck should offer it).
5. The `deck-design-system` skill walks through it, including pulling tokens from Figma.

## Fonts

Free faces ship with the template: Montserrat, Poppins, Barlow Condensed.
Licensed faces are never committed. Drop the woff2 files into a deck's `public/fonts`
and add `@font-face` rules in its `src/deck.css`.
