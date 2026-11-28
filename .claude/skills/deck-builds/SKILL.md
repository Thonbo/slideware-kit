---
name: deck-builds
description: Step-by-step in-slide animations and motion for Slideware — useInSlideNavigation builds, object-morph builds between states, Figma BUILD groups, and After Effects keyframes converted to GSAP. Use for "animate this slide", "reveal one at a time", "build", "morph", "click to show", "bring in the AE animation", "transition", or a .json/.lottie export from After Effects.
---

# Builds and motion

Rules: `rules/builds-and-motion.md`. In short: builds before slides, reversible, one at a time, clean up.

## 1. Simple step build (most slides)
```tsx
const [step, setStep] = useState(0)
useInSlideNavigation({
  next: () => (step >= MAX ? false : (setStep(s => s + 1), true)),
  prev: () => (step <= 0 ? false : (setStep(s => s - 1), true)),
})
```
Render from `step`. Animate with CSS transitions on transform and opacity (see `decks/_template/src/slides/03-builds.tsx`).
Clicker, keyboard, wheel, the presenter window and the phone all go through this. Never add key listeners.

## 2. Timeline build (GSAP)
Use this when a step is a choreographed sequence:
- Build one paused `gsap.timeline()` with a `addLabel('s1')`, `'s2'`, … per step.
- next → `tl.tweenTo('sN')`; prev → `tl.tweenTo('sN-1')`. While `tl.isActive()`, return `true` and do nothing.
- Kill the timeline on unmount. When `isActive` goes false (`useSlideContext()`), jump to the step's end state.

## 3. Morph build (states of one picture)
Use this when Figma has a `BUILD - name` group with `01 - …`, `02 - …` frames:
- One registry entry with `buildSteps`. Each Figma child is a state.
- Give every element a stable semantic key across states (bubble, label, connector, actor).
- Tween matching keys for 850 ms ease-in-out. Use ease-out for entrances and linear for fades. Headlines crossfade; connectors come in last.
- Implement with Motion's `layoutId` per key (or GSAP Flip): render the state for `step`, and let the library tween matching keys.

## 4. After Effects → GSAP
Signature motion can be designed in After Effects and converted.
1. In AE, pre-comp each moving thing so it is one transform stack. Keyframe position, rotation/orientation, scale, opacity and blur.
2. Export with **Bodymovin** (Standard, no assets) to `motion/ae-sources/<name>/<Comp>.json`.
3. Convert:
   ```bash
   npm run ae -- "motion/ae-sources/<name>/Comp 1.json" packages/slideware/src/engine/motion/<name>.ts --name <name>
   ```
   Each keyframe pair becomes one tween with the exact bezier (out-tangent of start, in-tangent of end, as a `CustomEase`), placed at its AE time.
4. Use it:
   - **As a card transition:** in `transition-presets.ts`, add a preset whose `buildTimeline(tl, outgoing, incoming, dur, dir)` calls `build(tl, { '<layer A>': outgoing, '<layer B>': incoming })`. Then pick that preset per slide in the registry.
   - **In a slide:** call `build(tl, { layer: ref.current })` inside a timeline build (pattern 2).
5. Tune by eye in the generated `TUNE` (z scale, time scale). AE camera perspective ≠ CSS `perspective: 1200px`. Never hand-edit the curves; regenerate.

`card-push` and `card-stack` were derived this way from `motion/ae-sources/anim 1` and `anim 2`. The constants in `transition-presets.ts` document the frame ratios.

## 5. New transition styles
Presets are pluggable: `{ id, duration, incoming, outgoing, background, buildTimeline? }`. A 3D camera move, coverflow and the like belong here (see `ROADMAP.md`). Add the preset, then select it per slide with `transitionPreset`.

## Checklist
- [ ] Next/Prev work from keyboard, clicker (PageDown/PageUp) and the phone
- [ ] Back from the next slide shows the built state
- [ ] Mashing Next mid-animation never skips a step or breaks state
- [ ] Reduced motion: steps cut instead of move
- [ ] Notes list what each click reveals
