# DESIGN.md — Complete Design System Reference

The **soft context** of the default Slideware look: what it is, how it should feel, the principles and soft values behind it, down to the values they become. Written for humans and AI alike, so an agent designs in the spirit of the system and not only to its numbers.

Its pair is the **hard context**: the tokens and components in `@thonbo/slideware`, seen and checked in Storybook. Together they are the design system. When a value here and the code disagree, the code is current; update this file.

---

## 1. Vision & Personality

### What this is

A cinematic slide deck app, first built for a talk on **AI & Design Systems**. The presentation itself is a working example of the thing it's about — a token-driven, AI-readable, theme-swappable design system.

### How it should feel

- **Theatrical** — Cards emerge from depth like physical objects. The stage has weight.
- **Precise** — Nothing decorative without purpose. Hierarchy comes from scale and whitespace, not ornament.
- **Spatial** — Dark receding background, elevated foreground cards, blur and shadow suggest real Z-depth.
- **Swappable** — Switching themes should feel like a costume change, not a paint job. Every surface, accent, and typeface can transform while the structure holds.

### Design principles

1. **Typography is the decoration.** The display typeface at 140px does the work that illustration would do elsewhere.
2. **Depth over flatness.** Perspective, translateZ, blur, brightness — the card stack exists in 3D space.
3. **Constraints create coherence.** Four text sizes. Two themes. One layout pattern per slide. Freedom within limits.
4. **Back-row legibility.** Nothing below 28px. Conference rooms are big. Test at 3 meters.

---

## 2. Color

### Foundation palette

Raw scale values. Never referenced directly in components — always go through the semantic layer.

| Token | Hex | Role |
|-------|-----|------|
| `--color-gray-50` | `#f9f9f9` | Lightest neutral |
| `--color-gray-100` | `#ebebeb` | Light neutral |
| `--color-gray-200` | `#d3d3d3` | Mid-light neutral |
| `--color-gray-400` | `#9b9b9b` | Mid neutral |
| `--color-gray-600` | `#5e5e5e` | Mid-dark neutral |
| `--color-gray-800` | `#2a2a2a` | Dark neutral |
| `--color-gray-900` | `#171717` | Near-black |
| `--color-gray-950` | `#0a0a0a` | Deepest black |
| `--color-accent-400` | `#a78bfa` | Violet light |
| `--color-accent-600` | `#7c3aed` | Violet primary |
| `--color-accent-700` | `#6329c4` | Violet deep |
| `--color-neutral-100` | `#f8f8f6` | Warm white (card bg) |
| `--color-neutral-200` | `#eeeded` | Warm light (raised) |
| `--color-neutral-300` | `#cdcdcc` | Warm mid (muted) |

### Semantic layer (what components use)

| Token | Default theme | Dark Orange theme | Intent |
|-------|--------------|-------------------|--------|
| `--color-surface` | `#ffffff` | `#1a1a1a` | Page / scene background |
| `--color-surface-raised` | warm gray | `#242424` | Card backgrounds, elevated panels |
| `--color-surface-muted` | warm mid | `#2e2e2e` | Recessed elements, dividers |
| `--color-text-primary` | `#111111` | `#f0ece8` | Main readable content |
| `--color-text-secondary` | `#444444` | `#b0a898` | Supporting text, labels |
| `--color-text-muted` | `#888888` | `#6b6560` | De-emphasized — metadata, timestamps |
| `--color-border` | `#e0e0e0` | `#333` | Visible dividers |
| `--color-border-subtle` | `#f0f0f0` | `#252525` | Structural guides, barely visible |
| `--color-emphasis` | `#7c3aed` (violet) | `#f07020` (orange) | Accent — highlights, active states, brand |
| `--color-emphasis-strong` | `#6329c4` | `#ff8c32` | Stronger accent — hover, pressed |
| `--color-bg-accent-tint` | `rgba(124,58,237,0.12)` | `rgba(240,112,32,0.10)` | Subtle glow on the stage background |

### Ghost & decorative colors

| Token | Default | Dark Orange | Use |
|-------|---------|-------------|-----|
| `--color-ghost` | `rgba(0,0,0,0.07)` | `rgba(255,255,255,0.06)` | Large background numbers |
| `--color-icon-ghost` | neutral-200 `#eeeded` | `#2a2420` | Background Lucide icons (480px, outlined, 40px stroke) |

### Card tokens

| Token | Default | Dark Orange |
|-------|---------|-------------|
| `--card-background` | `#ffffff` | `#141414` |
| `--card-border` | `#e0e0e0` | `#333` |
| `--card-shadow` | `0 24px 80px rgba(0,0,0,0.6)` | `0 24px 80px rgba(240,112,32,0.08)` |
| `--card-radius` | `32px` (`--radius-xl`) | `32px` |

### Stage background

Three-layer radial gradient on `<html>`:

1. **Vignette** — `radial-gradient(ellipse, transparent 40%, rgba(0,0,0,0.6) 100%)` — darkens edges
2. **Accent tint** — `radial-gradient(ellipse, var(--color-bg-accent-tint) 0%, transparent 60%)` — theme-colored center glow
3. **Base** — `radial-gradient(ellipse, #4a4a4a 0%, #2a2a2a 40%, #0a0a0a 100%)` — neutral dark gradient

The accent tint layer makes the stage subtly reflect the active theme's identity color.

---

## 3. Typography

### Design philosophy

Four sizes. Nothing else. Conference slides need extreme hierarchy — the jump between label and heading is deliberate. Everything is legible from the back of a 200-seat room.

### Type scale

| Token | Size | Line height | Tailwind | Use |
|-------|------|-------------|----------|-----|
| `--text-label` | 28px | 1.45 | `text-label` / `text-sm` | Annotations, credits, small tags |
| `--text-label-sm` | 20px | 1.45 | — | Small label tags, compact annotations |
| `--text-body` | 40px | 1.45 | `text-body` / `text-base` | Bullets, prose, supporting content |
| `--text-subheading` | 88px | 1.05 | `text-subheading` / `text-xl` | Sub-headlines, section markers |
| `--text-heading` | 140px | 0.9 | `text-heading` / `text-4xl` | Main titles, hero text |

### Font families

| Token | Default theme | Dark Orange theme | Role |
|-------|--------------|-------------------|------|
| `--font-display` | Benton Modern Display Ex Condensed | Barlow Condensed | Headlines, hero text |
| `--font-sans` | Montserrat | Poppins | Body text, labels, UI |
| `--font-mono` | JetBrains Mono | JetBrains Mono | Code, slide IDs, metadata |
| `--font-ghost` | Benton Modern Display (italic 900) | Barlow Condensed (normal 900) | Decorative background numbers |

### Font weights

| Token | Value | Use |
|-------|-------|-----|
| `--font-regular` | 400 | Body text, prose |
| `--font-medium` | 500 | Display headings, subtle emphasis |
| `--font-semibold` | 600 | Section labels, navigation |
| `--font-bold` | 700 | Labels, accent text, top tags |

### Letter spacing

| Token | Value | Use |
|-------|-------|-----|
| `--tracking-tight` | -0.02em | Headings — tighter for display type |
| `--tracking-normal` | 0 | Body text |
| `--tracking-wide` | 0.04em | — |
| Label override | 3.36px | All uppercase labels (calculated, not a token) |

### Line heights

| Token | Value | Use |
|-------|-------|-----|
| `--leading-display` | 0.9 | Headings — extremely tight for impact |
| `--leading-tight` | 1.05 | Sub-headings |
| `--leading-normal` | 1.45 | Body text, labels, prose |

### Self-hosted fonts

All fonts are WOFF2 in `/public/fonts/`, loaded with `font-display: swap`. No CDN dependencies. The presentation works fully offline.

| Family | Weights loaded | Source |
|--------|---------------|--------|
| BentonModDispExCond | 400 | Regular |
| BentonModDisp | 900 italic | Ultra Italic (ghost numbers) |
| Montserrat | 400, 400i, 500, 500i, 600, 700 | Full range for body |
| Barlow Condensed | 700, 900 | Bold + Black for dark theme display |
| Poppins | 400, 500, 600, 700 | Dark theme body |
| JetBrains Mono | (system) | Monospace |

---

## 4. Spacing & Layout

### Space scale

| Token | Value | Use |
|-------|-------|-----|
| `--space-1` | 4px | Micro gaps, icon padding |
| `--space-2` | 8px | Button gaps, tight groups |
| `--space-3` | 12px | Menu item padding, small gaps |
| `--space-4` | 16px | Standard padding, component gaps |
| `--space-6` | 24px | Section gaps, header-to-body spacing |
| `--space-8` | 32px | Large component gaps |
| `--space-12` | 48px | Navigation bar offset from edge |
| `--space-16` | 64px | Major section padding |
| `--space-24` | 96px | Hero-level whitespace |

### Border radius

| Token | Value | Use |
|-------|-------|-----|
| `--radius-sm` | 6px | Small elements, tags |
| `--radius-md` | 12px | Buttons, inputs |
| `--radius-lg` | 20px | Panels, modals |
| `--radius-xl` | 32px | Cards — the main slide radius |

### Slide canvas

- Design resolution: **1920 x 1080** (16:9)
- Content is authored at this fixed size and `scale()`-fitted to the viewport via `ResizeObserver`
- Cards have `inset: 24px` from the stage edges (24px breathing room all sides)
- Standard slide padding: `120px 240px` (vertical / horizontal)

### Component dimensions (from Figma)

| Component | Width | Notes |
|-----------|-------|-------|
| SlideItem | 1076px | Fixed width, left-aligned |
| Ghost frame | 798 x 969px | Positioned at `left: -424, top: -362` (bleeds off-card) |
| Ghost inner ellipse | 445 x 572px | Rotated 16.35deg |
| Ghost outer ellipse | 743 x 954px | Rotated 16.35deg |
| SlideIcon | 480 x 480px | Bottom-right, `right: 32px, bottom: 32px` |
| NavButton | 40 x 40px | Circular, pill radius |
| Statement gap | 65px | Between label and text (inline) |
| Header gap | 24px (`--space-6`) | Between label and heading |
| SlideItem gap | 25px | Between Header and Statement |

---

## 5. Elevation & Depth

### Shadows

| Token | Value | Use |
|-------|-------|-----|
| `--shadow-card` | `0 4px 32px rgba(0,0,0,0.4)` | Resting card state |
| `--shadow-active` | `0 24px 80px rgba(0,0,0,0.6)` | Active/top card |

### Blur

| Token | Value | Use |
|-------|-------|-----|
| `--blur-sm` | 4px | Subtle depth hint |
| `--blur-md` | 8px | Transition state — cards entering/leaving |
| `--blur-lg` | 16px | Maximum — menu backdrop, deep background |

### 3D stage

- `perspective: 1200px` on the stage container
- `perspectiveOrigin: 50% 50%` (centered)
- Cards animate through real Z-depth (`translateZ`) — not faked with scale
- Brightness darkens as cards recede: `brightness(0.5)` at full depth

---

## 6. Motion

### Duration tokens

| Token | Value | Use |
|-------|-------|-----|
| `--duration-fast` | 150ms | Hover, focus, micro-interactions |
| `--duration-normal` | 300ms | Panel open/close, toggle state changes |
| `--duration-deck` | 650ms | Reference baseline (GSAP timelines use preset durations) |
| `--duration-slow` | 900ms | Ambient, scenic background effects |

### Easing

| Token | Curve | Feel |
|-------|-------|------|
| `--ease-out` | `cubic-bezier(0.16, 1, 0.3, 1)` | Power3 out — fast start, gentle settle. Entrances. |
| `--ease-inOut` | `cubic-bezier(0.45, 0, 0.55, 1)` | Smooth symmetric — repositioning, departures. |

### Transition presets

Two cinematic presets derived from After Effects keyframe data (Lottie JSON):

#### Card Stack (`card-stack`)
- Duration: 1.167s (35 frames at 30fps)
- Outgoing: Sinks down 4.2%, pushes back to Z -191px, tilts backward -8.2deg, blurs + darkens
- Incoming: Sweeps up from 97.6% below, through Z +204px, rotationX 11deg, blur clears
- Each property has its own custom bezier curve from the AE source
- Feel: Heavy, theatrical, like physical cards being dealt

#### Card Push (`card-push`)
- Duration: 1.0s (30 frames at 30fps)
- Outgoing: Sinks slightly, pushes to Z -250px, tilts forward then snaps back, exits downward
- Incoming: Crashes in from below, settles with a soft bounce via custom easing
- Feel: Energetic, forward momentum, like pages being pushed

#### Shared behaviors
- Background cards: Scale to 0.92, fade out, blur, with 0.04s stagger between layers
- Speed multiplier: Default 1.4x (slightly faster than source animation)
- Burst scroll: Layers stagger at 0.1s apart for rapid navigation

### Motion rules

- Animate only `transform`, `opacity`, and `filter` — never layout properties
- `filter: blur()` max is `--blur-lg` (16px)
- Y-axis motion blur via SVG `feGaussianBlur` filters (`#mblur-out`, `#mblur-in`), animated by GSAP
- Theme swap is instant — no transition on the swap itself
- Reduced motion: CSS `@media (prefers-reduced-motion)` disables all animation
- Safe mode: `data-safe-mode` attribute kills animation + filters via CSS override

---

## 7. Themes

### Architecture

Themes work by swapping a CSS class on `<html>`. Only the semantic layer changes — foundation tokens (raw colors, spacing, motion) are shared. This means theme-switching is instant, CSS-only, no React re-render.

### Default theme (`theme-default`)

- **Surface:** Light — white cards on a dark stage
- **Accent:** Violet (`#7c3aed`)
- **Display type:** Benton Modern Display Ex Condensed — elegant, editorial serif
- **Body type:** Montserrat — clean geometric sans
- **Ghost style:** Italic 900 (BentonModDisp) — decorative, calligraphic
- **Personality:** Refined, typographic, editorial

### Dark Orange theme (`theme-dark-orange`)

- **Surface:** Dark — near-black cards (`#141414`) on a dark stage
- **Accent:** Burnt orange (`#f07020`)
- **Display type:** Barlow Condensed — industrial, bold condensed sans
- **Body type:** Poppins — rounded, friendly geometric sans
- **Ghost style:** Normal 900 (Barlow Condensed) — blunt, heavy
- **Card shadow:** Orange-tinted (`rgba(240,112,32,0.08)`) — subtle warm glow
- **Personality:** Bold, warm, industrial

### Theme switching

- Mechanism: `document.documentElement.className = 'theme-{id}'`
- Managed by: `DeckController.setTheme()` — applies class + updates engine state
- UI: "Next Theme" pill button in the nav bar cycles through registered themes
- Per-slide overrides: Slides can declare `themeOverride` and `themeLocked` in the registry

### Adding a new theme

A valid theme must provide **all** semantic tokens listed in the semantic layer table above. Font families can also be overridden. Add the theme to:
1. `tokens.css` — `html.theme-{id} { ... }` block with all semantic tokens
2. `theme-registry.ts` — entry in the `themes` array
3. (Optional) `fonts.css` — if the theme uses different typefaces

---

## 8. Components

### Compositional pattern

Slides are composed from a small set of primitives. The hierarchy is:

```
SlideCard (shell — owns the DOM node GSAP animates)
  SlideBackground (flat color fill)
  [Scaled content layer — 1920x1080, fitted to viewport]
    SlideItem (main content block, 1076px wide)
      Ghost? (optional — large background number + ellipses)
      Header (label + heading)
      Statement (inline label + body text)
    SlideIcon (large ghosted Lucide icon, bottom-right)
```

### Header

- **Label:** 28px Montserrat Bold, accent color, uppercase, 3.36px letter-spacing
- **Heading:** 140px BentonModDispExCond, weight 500, leading 0.9, tracking -0.02em, primary text color
- **Gap:** 24px between label and heading

### Statement

- **Label:** 28px Montserrat Bold, emphasis color, uppercase, 3.36px letter-spacing
- **Text:** 40px Montserrat Regular, leading 1.45, primary text color
- **Layout:** Inline flex, 65px gap between label and text

### Ghost

- Absolutely positioned behind content (z-index 0)
- Number: 450px font size, ghost font family, leading 0.9, letter-spacing -9px, ghost color
- Two concentric ellipses: inner (445x572) and middle (743x954), both rotated 16.35deg
- Ellipse strokes: `--color-neutral-200` (inner, 1.5px) and `--color-neutral-300` (middle, 1px)
- Outer accent ellipse removed (too noisy)

### SlideIcon (Ghost Icon)

- **Library:** Lucide React — outlined style only
- **Size:** 480 x 480px
- **Stroke:** 40px rendered (SVG `strokeWidth: 2` at 24→480 scale, centered outline)
- **Color:** `--color-icon-ghost` → `neutral-200` (`#eeeded`) in Default theme, `#2a2420` in Dark Orange
- **Opacity:** 0.4
- **Position:** absolute, bottom-right corner (`right: 32px`, `bottom: 32px`)
- **Z-order:** Bottom of the display stack — behind all slide content
- **Purpose:** Subtle decorative background texture — one per slide, anchored in the corner
- **Icons used:** `Cable`, `Forklift`, `Telescope`, `Expand` from `lucide-react`

### NavButton

- Circular: 40x40px, full pill radius
- Default: accent-600 background, white icon
- Hover: white background, accent-600 icon (color inversion)
- Disabled: gray-400 background, 0.4 opacity, not-allowed cursor
- Icon size: 24px, strokeWidth 2
- Icons: `ChevronsLeft`, `ChevronLeft`, `ChevronRight`, `ChevronsRight`, `Maximize`, `Minimize`

### LabelTag

- Accent-colored pill label for annotating slides
- **Big (default):** 28px Montserrat Bold, uppercase, 3.36px letter-spacing, accent-700 bg, `radius-lg` (20px), padding `space-3` / `space-4`
- **Small:** 20px Montserrat Bold, uppercase, 2.4px letter-spacing, accent-800 bg, full-round (`radius-xl`), padding `space-2` / `space-4`
- Text color: white
- Figma text style: "Label" (big), "Label sm" (small)

### ThemeButton

- Pill shape: accent-600 background, white text + chevron icon
- Hover: white background, accent-600 text (inversion)
- Font: 16px Montserrat Medium
- Padding: 8px 16px 8px 20px

### Navigation chrome

- Fixed bottom-center, `--space-12` from bottom edge
- Layout: `[first] [prev] — counter — [next] [last] | [theme] [fullscreen]`
- Counter: Montserrat Bold, 28px, gray-600, 3.36px letter-spacing, uppercase
- Divider: 1px wide, 24px tall, gray-400 at 0.3 opacity

### Slide menu

- Fixed left sidebar, 280px wide
- Background: `rgba(10,10,10,0.96)` with `backdrop-filter: blur(12px)`
- Toggle: `M` key, close: `Escape` or click backdrop
- Slide entries: monospace index (11px, muted) + slide name (14px, mono)
- Active slide: emphasis-colored left border (3px), raised background

### Fullscreen

- Button in the nav bar using Lucide `Maximize`/`Minimize` icons
- Uses the browser Fullscreen API on `document.documentElement`

---

## 9. Iconography

- **Library:** `lucide-react` — exclusively. No other icon packages.
- **Ghost icons (slides):** 480x480px, outlined style, strokeWidth 2 (renders as 40px centered stroke at 24→480 scale), color `neutral-200` via `--color-icon-ghost`, opacity 0.4 — decorative background texture, anchored bottom-right with 32px margin
- **Nav icons:** 24px, strokeWidth 2, white/accent — functional
- **Asset sourcing:** All icons come from Lucide or from Figma payload (localhost sources used directly). No placeholder icons.

---

## 10. Responsive behavior

This is a presentation app — not a responsive website. The viewport is treated as a fixed stage.

- Slides are authored at **1920 x 1080** (fixed)
- A `ResizeObserver` calculates `Math.min(containerW / 1920, containerH / 1080)` and applies `transform: scale()`
- Content never reflows — it only scales uniformly
- The nav chrome uses fixed positioning and adapts via the browser's own viewport

---

## 11. Accessibility

- `aria-hidden` on inactive slide cards
- Keyboard navigation: Arrow keys, Space (next), Home/End (first/last)
- Reduced motion: `@media (prefers-reduced-motion)` zeroes all animation
- Safe mode: manual override via `data-safe-mode` — kills animation + filters
- Semantic HTML: `<nav>` for controls, `<button>` for interactive elements
- All buttons have `title` attributes

---

## 12. Performance

### Slide weights

Every slide declares a `performance.weight` in the registry:

| Weight | Meaning |
|--------|---------|
| `light` | Text-only, minimal DOM |
| `medium` | Images or moderate DOM complexity |
| `heavy` | Video, complex animation — must have `hasSafeMode: true` |

### Animation performance

- Only `transform`, `opacity`, and `filter` are animated (GPU-composited)
- No layout-thrashing properties (`width`, `height`, `padding`) in timelines
- GSAP manages all animations — no CSS transitions on animated elements
- Slides lazy-loaded via `React.lazy()` with `<Suspense>` fallback

### Offline capability

The presentation works fully offline:
- All fonts self-hosted as WOFF2 in `/public/fonts/`
- No CDN dependencies at runtime
- No external API calls
- Assets stored in `public/`

---

## 13. Token Architecture

### Three-tier sync model

```
Tier 1: W3C DTCG JSON     →  src/design-system/tokens/*.json    (source of truth)
Tier 2: CSS custom props   →  src/styles/tokens.css              (runtime, two-layer)
Tier 3: Tailwind utilities →  src/styles/tailwind.css            (@theme block)
```

### How tokens flow

1. **DTCG JSON** defines the canonical values in machine-readable format
2. **tokens.css** maps them into CSS custom properties — foundation layer (raw) + semantic layer (themed)
3. **tailwind.css** `@theme` block maps CSS properties to Tailwind utility classes
4. **Components** use either Tailwind classes (`bg-surface`, `text-text-primary`) or CSS vars (`var(--color-emphasis)`)

### Rules

- Components reference **semantic tokens only** — never foundation values
- Foundation tokens are shared across all themes and never change
- A theme override swaps the semantic layer — foundation stays constant
- All values flow from tokens — no hardcoded hex colors, no inline magic numbers for design decisions
- When Tailwind doesn't cover a case, use `var(--token-name)` directly

---

## 14. Figma Source

Record your own Figma file key and slides page node in the deck `CLAUDE.md` (see `rules/figma-sync.md`).

---

## 15. File map

| Path | Purpose |
|------|---------|
| `src/design-system/tokens/default.tokens.json` | W3C DTCG source of truth |
| `src/design-system/tokens/alt-brand.tokens.json` | Alt theme overrides (legacy) |
| `src/design-system/DESIGN.md` | This file |
| `src/styles/tokens.css` | Two-layer CSS custom properties |
| `src/styles/tailwind.css` | Tailwind v4 theme mapping |
| `src/styles/base.css` | Reset, root layout, stage background |
| `src/styles/fonts.css` | Self-hosted WOFF2 font-face declarations |
| `src/components/` | UI components (Header, Statement, Ghost, NavButton, etc.) |
| `src/slides/` | Individual slide content files |
| `src/engine/deck-controller.ts` | GSAP animation engine |
| `src/presentation/theme-registry.ts` | Theme definitions |
| `src/presentation/transition-presets.ts` | Card Stack + Card Push animations |
| `src/presentation/slide-registry.ts` | Slide order, metadata, presenter notes |
