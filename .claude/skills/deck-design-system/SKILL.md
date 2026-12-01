---
name: deck-design-system
description: Create or change a Slideware design system — Figma variables → W3C tokens → a CSS theme class in the @thonbo/slideware package → components verified in Storybook → used by decks. Use for "new look for this talk", "brand the deck for X", "sync tokens from Figma", "add a component", "Storybook".
---

# Design system workflow

**Figma → tokens → package theme → Storybook → slides.** A design system has two halves, and an agent needs both:
- **Soft context, `DESIGN.md`**: the look and feel, the soft values and the intent. What it is, how it should feel,
  the principles, then colour, type, spacing and motion with their roles. The default look's is
  `packages/slideware/src/design-system/DESIGN.md`; follow its structure.
- **Hard context, the package and Storybook**: the theme class in `tokens.css` and the components, seen and checked
  in Storybook (`npm run storybook`).

Components are verified in Storybook before any slide uses them.

## A new theme (brand look)
1. **Source.** Figma variables (Figma MCP `get_variable_defs`) or a brand guide. Save `design-systems/<name>/tokens.json` (W3C DTCG) and write its soft context, `design-systems/<name>/DESIGN.md`, in the same structure as the default's: vision and personality, how it should feel, principles, then colour, type, spacing and motion with roles, plus do and don't.
2. **Theme class.** Add one `html.theme-<id> { … }` block to `packages/slideware/src/styles/tokens.css`. It overrides the **semantic layer only**:
   - surfaces, text ×3, border ×2, emphasis ×2, accent tint
   - card background, border, shadow, radius
   - `--stage-background` and `--cover-text-*`. **The stage must contrast with the card surface.** The cover sits on the stage, and the stage frames every card. Use a dark stage behind light cards, or the reverse.
   - font families (`--font-display`, `--font-sans`, `--font-ghost*`)
3. **Fonts.** Free faces as woff2 in `public/fonts` with `@font-face` in `fonts.css`. Never commit licensed fonts; name the free fallback.
4. **Storybook.** Add the id to `THEMES` in `packages/slideware/.storybook/preview.tsx`, run `npm run storybook`, and switch
   to it with the paintbrush: every story (Foundation/Theme tokens, Slides, Components, UI) must hold up. This is the review
   the owner signs off, together with the DESIGN.md.
5. **Register** it in the deck's `theme-registry.ts` and set `DEFAULT_THEME_ID`.
6. **Check** cover + statement + big number + photo slides with `?preview=`, and contrast on the accent: an accent too light for text must not be used for text.

Type scale stays at four sizes ≥ 28 px unless the system says otherwise (`rules/layout-and-type.md`).

When the owner wants to *choose* a look: build three themes and show them side by side in Storybook and on the template deck's sample slides.

## A new component
1. Figma: `get_design_context` + `get_screenshot` for the component node.
2. Build it in `packages/slideware/src/components/` using tokens only, plus `<Name>.stories.tsx` with every variant.
3. `npm run storybook` → http://localhost:6006. Compare it 1:1 with the Figma screenshot.
4. **Only after the owner approves**, use it in slides and add an example to `decks/_template`.

## Rules
- No hex in components. Never use foundation tokens from components. Use Tailwind utilities mapped to tokens, or `var(--…)`.
- Themes override semantics only. Foundation is shared.
- A theme swap is a class on `<html>`, with no re-render and no transition.
