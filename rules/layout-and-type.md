# Layout and type

## The canvas
- Slides are designed at **1920x1080** and scaled to the card. The card can be wider or taller than 16:9; `useSlideArea()` gives its real size in slide units.
- **Images that touch an edge reach the card's real edge**, not the 1920x1080 frame. Size and place them with
  `useSlideArea()` (overhang `(area.w - 1920) / 2` and `(area.h - 1080) / 2`), crop with `object-fit: cover`,
  and stop two things from clipping them: no `overflow: hidden` on the slide's wrapper (the card clips at its
  real edge) and `maxWidth`/`maxHeight: 'none'` on the image (the global `img` rule caps it). Patterns:
  `decks/_template` slides 04 (full-bleed) and 06 (image + text). Check at 2000x860 and 800x700 in the full
  deck, not only `?preview=`. A framed image inside the slide needs none of this.
- Default slide padding is 120 px. The logo sits **40 px from the outer slide edge**, bottom-left, not from the padding box.
- Keep titles in design-area pixels. Never use `vw` or `clamp()` inside a slide.

## Icons: Lucide first
- Reach for **Lucide** first (`lucide-react`, already installed; browse names at lucide.dev/icons). Use something else when Lucide has nothing that fits, such as a brand logo or a specific product icon. Keep it in the same outlined style where you can.
- **Ghost icon** in the bottom-right corner: `<SlideIcon icon="telescope" />` (480 px, stroke 2, `--color-icon-ghost`). Its list of names is fixed; a new one is added in `packages/slideware/src/components/SlideIcon.tsx`, which is an engine change.
- **Inline icons**: `import { Cable } from 'lucide-react'`. Keep `strokeWidth={2}` (the outlined Lucide default), colour through `currentColor` or a colour token, and size them to the text they sit with, never under 28 px.
- The Foundation page in Storybook shows the ghost spec (`npm run storybook`).

## Type: four sizes, nothing below 28 px
| Token | px | Use |
|---|---|---|
| `--text-heading` | 140 | Hero titles |
| `--text-subheading` | 88 | Section headlines, headlines over a diagram |
| `--text-body` | 40 | Bullets, prose |
| `--text-label` | 28 | Labels, credits, tags. The back-row minimum. |

`--text-label-sm` (20 px) is for deck chrome only, never slide content.

Display face: condensed serif (Benton Modern Display Ex Cond, licensed; Barlow
Condensed is the free fallback) or the design system's display font. Body face:
a geometric sans (Montserrat or Poppins).

## Colour
- Never hard-code hex in a slide. Use semantic tokens: `--color-surface`, `--color-text-primary`, `--color-emphasis` and so on.
- Never reference foundation tokens (`--color-gray-800`) from a slide. A theme overrides the semantic layer only.
- One accent per slide. The accent marks the single thing to look at.

## Full-image slides
They must fill the card at **any** window shape. No bars, no white edges. There are two patterns:
1. **Photo slides**: keep the designed box and grow it in fill mode about a pivot, only as far as the card needs. Place the picture at `((1920 - area.w)/2, (1080 - area.h)/2)` with size `area.w x area.h` (see `decks/_template/src/slides/04-full-bleed-photo.tsx`).
2. **Whole-frame slides** (Figma exports, chapter fronts): scale the frame uniformly to fit, and fill the rest of the card with the slide's background colour.

Test every image slide at 16:9, 2000x860 and 800x700 with `?preview=<id>`.

## The cover and the stage
The cover is not a card. It sits directly on the **stage**, the field behind every card,
so the stage is effectively the deck's background.
- `--stage-background` must **contrast** with the card surface: a dark, saturated stage behind light cards, or a light stage behind dark cards.
- Cover text uses `--cover-text-primary` / `--cover-text-secondary` / `--cover-ghost`, set per theme as a pair with the stage.
- Never put a card-coloured panel behind the cover. If the cover can't be told apart from the first slide, the stage is wrong.

## Logo
Every slide renders `<Logo />` as the last child of its root `position: relative` div. Use the colour prop on dark slides. Use an inline SVG with `currentColor` and no clipPath ids, because duplicate ids break in the card stack.
