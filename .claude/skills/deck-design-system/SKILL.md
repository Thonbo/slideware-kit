---
name: deck-design-system
description: Create or change a Slideware design system — Figma variables → W3C tokens → a CSS theme class in the @thonbo/slideware package → components verified in Storybook → used by decks. Use for "new look for this talk", "brand the deck for X", "sync tokens from Figma", "add a component", "Storybook".
---

# Design system workflow

**Figma → tokens → package theme → Storybook → slides.** Components are verified in Storybook before any slide uses them.

## A new theme (brand look)
1. **Source.** Figma variables (Figma MCP `get_variable_defs`) or a brand guide. Save `design-systems/<name>/tokens.json` (W3C DTCG) and a `DESIGN.md`: feel, palette with roles, type pair, motion, do/don't.
2. **Theme class.** Add one `html.theme-<id> { … }` block to `packages/slideware/src/styles/tokens.css`. It overrides the **semantic layer only**:
   - surfaces, text ×3, border ×2, emphasis ×2, accent tint
   - card background, border, shadow, radius
   - `--stage-background` and `--cover-text-*`. **The stage must contrast with the card surface.** The cover sits on the stage, and the stage frames every card. Use a dark stage behind light cards, or the reverse.
   - font families (`--font-display`, `--font-sans`, `--font-ghost*`)
3. **Fonts.** Free faces as woff2 in `public/fonts` with `@font-face` in `fonts.css`. Never commit licensed fonts; name the free fallback.
4. **Register** it in the deck's `theme-registry.ts` and set `DEFAULT_THEME_ID`.
5. **Check** cover + statement + big number + photo slides with `?preview=`, and contrast on the accent: an accent too light for text must not be used for text.

Type scale stays at four sizes ≥ 28 px unless the system says otherwise (`rules/layout-and-type.md`).

When the owner wants to *choose* a look: offer three complete systems on one page (palette, type pair, scale, sample slides).

## A new component
1. Figma: `get_design_context` + `get_screenshot` for the component node.
2. Build it in `packages/slideware/src/components/` using tokens only, plus `<Name>.stories.tsx` with every variant.
3. `npm run storybook` → http://localhost:6006. Compare it 1:1 with the Figma screenshot.
4. **Only after the owner approves**, use it in slides and add an example to `decks/_template`.

## Rules
- No hex in components. Never use foundation tokens from components. Use Tailwind utilities mapped to tokens, or `var(--…)`.
- Themes override semantics only. Foundation is shared.
- A theme swap is a class on `<html>`, with no re-render and no transition.
