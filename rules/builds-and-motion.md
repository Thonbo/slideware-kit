# Builds and motion

## Builds before slides
Normal forward input plays the next in-slide build first. Only when the slide is
fully built does the deck move on, as in Keynote, PowerPoint and Google Slides.
This covers the keyboard, the clicker, the wheel, the presenter window and the phone app.
The slide map and number jumps bypass builds on purpose.

Use `useInSlideNavigation` from `@components/SlideContext`. Never add your own key listener.

1. **Reversible.** Next advances one state; Previous restores one state.
2. **One at a time.** While a build animates, consume the input (return `true`) and do nothing.
3. **Explicit initial state.** Returning by Back keeps the completed state; a direct jump does not replay steps.
4. **Clean up** frames, timers and listeners on unmount and on deactivation.
5. **Live DOM/SVG**, not a screenshot of another slide.

A Figma group named `BUILD - …` with children `01 - …`, `02 - …` is one deck slide
with steps (`buildSteps` in the registry), not several slides.

For object-based builds, give every moving part a stable semantic key so matching parts
tween between states: 850 ms ease-in-out for moves, ease-out for entrances, linear
fades for opacity. Headlines crossfade. Connectors appear after the assembly settles.

## Transitions
- Card transitions come from `presentation/transition-presets.ts` (`card-push`, `card-stack`, …). Pick per slide in the registry. Do not invent one per slide.
- Baseline duration is `--duration-deck` (650 ms). Fast 150, normal 300, slow 900.

## Performance (from a performance audit of a shipped deck)
- Animate `transform` and `opacity` only. `filter: blur()` is allowed on background cards, at most 16 px.
- Never animate `width`, `height`, `padding` or `top/left`.
- No static `will-change` on cards: it pins every card's texture in VRAM. GSAP's `force3D` handles promotion during a tween.
- Video and long-running animation must pause when `isActive` is false (`useSlideContext()`).
- Create `React.lazy` once per slide (`useMemo`), never in render.

## Reduced motion
Respect `prefers-reduced-motion`. Builds still step, but they cut instead of move. Rotating elements stop.
