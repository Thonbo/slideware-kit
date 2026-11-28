# In-slide navigation: builds before slide changes

This deck follows the same presentation model used by PowerPoint, Keynote and Google Slides: a normal forward input first plays the next in-slide build. Only when the current slide has no build left does the deck move to the next slide.

## What counts as a normal input

- Next / Previous buttons in the deck
- keyboard: Right, Down and Space for forward; Left and Up for back
- wheel and touch navigation
- presenter view and presentation clicker controls, because they call the same deck controller methods

The slide map and slide-number jump deliberately remain direct navigation. They are used to find a particular slide, not to replay a sequence of builds.

## Adding a build to a slide

Use `useInSlideNavigation` from `@components/SlideContext`.

```tsx
const [step, setStep] = useState(0)

useInSlideNavigation({
  next: () => {
    if (step >= 2) return false
    setStep(value => value + 1)
    return true
  },
  prev: () => {
    if (step <= 0) return false
    setStep(value => value - 1)
    return true
  },
})
```

Return `true` whenever the slide owns the input, including while an internal animation is running. Return `false` only at the end (or start) of the sequence. The controller then performs its ordinary card transition.

## Rules that keep the deck predictable

1. Keep builds reversible: Next advances one state; Previous restores one state.
2. Never start a second build while the first is animating. Consume that input instead.
3. Clean up animation frames, timers and listeners when a slide unmounts.
4. Keep the visible content in live DOM/SVG whenever practical; an in-slide build must not depend on a screenshot of a different slide.
5. Give every slide an explicit initial state. Returning to it through normal back navigation keeps its completed state, as in a standard live presentation; a direct jump intentionally does not replay intermediate steps.

The current Product Bottlenecks slide is the reference implementation: the first Next morphs the peak into the dip, Previous morphs it back, and only a subsequent Next leaves the slide.

## Figma ordering and build groups

When syncing the deck, every visible direct slide frame inside a chapter is an intentional deck slide — including Start and chapter-introduction frames. Do not omit a frame because it lacks a matching code component yet. A nested auto-layout named `BUILD - …` is one deck entry. Its child frames use `01 - …`, `02 - …`, etc., in that order. The earlier `BUILD — …` spelling is also understood. Preserve every child as a build; do not discard it as a duplicate slide.

`buildSteps` in the slide registry records each Figma state and its legacy slide ID. Legacy source entries remain available with `buildOwner`; only their owner is counted in navigation and the map. The team structure group has two states, the agentic model seven, and Product Bottlenecks retains its two-state curve morph.

For object-based motion, use stable semantic keys from the exported scene data: bubbles, their labels/icons, actors, callouts, and connectors. `BuildSlide` tweens matching parts for 850 ms with ease-in-out, uses ease-out for entrances, and linear opacity fades. Headlines crossfade; connectors appear after the assembly has begun to settle. The centre cycle arrow rotates only on visible states containing it. Reduced-motion settings disable movement and rotation. Pending navigation locks are cleared on deactivation/unmount; Motion owns and disposes element animations.
