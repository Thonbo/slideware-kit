---
name: slideware
description: Start here for any Slideware work — building a new talk as a web deck, turning a PowerPoint, PDF, Keynote or Figma deck into one, adding slides, in-slide animations (builds), speaker notes, themes, presenting with the phone speaker app and clicker, or publishing. Gives the whole method in one page and routes to the detailed deck-* skills. Triggers on "make a deck", "new talk", "slides for", "turn this into a presentation", "slideware", "build the deck".
---

# Slideware — the method on one page

Slideware turns a talk into a **web deck**: real text and live diagrams (not screenshots), cinematic
card transitions, step-by-step builds, a presenter window, a pen, a slide map, a PDF, and a phone app
that shows your notes and works as a clicker. One engine, many decks.

## The shape of the repo
- `packages/slideware/` — **the engine and design system, shared by every deck.** Never fork it into a deck.
- `decks/<name>/` — **one talk, content only**: slides, registry, notes, brand, deck-only CSS. Made from `decks/_template`.
- `rules/` — the craft rules. **Read `rules/README.md` before writing a slide. The rules win** over a prompt, a slide or a memory; flag the conflict.
- `speaker-app/` (Android) and `speaker-app-ios/` — the phone presenter apps.

## The workflow, in order
1. **New deck** → `deck-new`. Ask once, only for what you can't infer: the **source of truth**, the theme, the slot length, the language of the slides and of the notes. Record them in the deck's `CLAUDE.md`.
2. **Bring the content in.** Existing slides (Figma, PDF, pptx, Keynote) → `deck-import`. Raw notes, manuscript or outline → `deck-content-fast`. Either way: an outline table first, one nod, then every slide in one pass.
3. **Motion** → `deck-builds`. Builds come before slide changes and go through `useInSlideNavigation`, so keyboard, remote, presenter window and phone all drive them. Never add key listeners.
4. **Notes** → `deck-speaker-notes`. Bold title, 2–3 cue bullets, an optional line to say, a time.
5. **A new look or component** → `deck-design-system` (tokens → theme class → Storybook → slides).
6. **Rehearse and publish** → `deck-ship`.
7. **Unsure where code belongs** → `deck-structure`.

## What matters most (learned the hard way)
- **Copy is verbatim from the source of truth**, typos included. List source quirks in the hand-off; never fix them only in code. Flag anything you wrote yourself.
- **One idea per slide.** A heavy idea is one slide with builds, not three slides. Headlines state the point, not the topic. Depth goes in the notes.
- **Four type sizes, nothing below 28 px, tokens only** (no hex in slides).
- **Icons: Lucide first** (`lucide-react`): `SlideIcon` for the ghost corner icon, direct imports inline. Something else only when Lucide has nothing that fits. See `rules/layout-and-type.md`.
- **Every slide gets** a registry entry, a chapter, a duration, a speaker note and a thumbnail. Durations sum to about 85% of the slot.
- **Three window shapes**: check `?preview=<id>` at 16:9, 2000x860 and 800x700. Full-image slides crop and fill the card; nothing spills.
- **The cover sits on the stage**, so the stage background must contrast with the card surface.
- **Public paths go through `asset()`**, because decks are served from `/<deck>/`.
- **Rebuild live, don't paste images.** Imported pages are a visual reference; real text scales, is searchable and weighs kilobytes. Image slides are the fast path for tonight, not the default.
- **Builds are reversible** and mash-proof: Back from the next slide shows the built state; hammering Next never skips a step.
- **Breadth first.** Every slide to "good" before polishing any one.
- **A pattern used twice becomes a package component** (with an example in `decks/_template`), not a copy in a second deck.
- **Engine changes reach every deck at once.** Build every deck afterwards.
- **Test the phone link on a real phone with real sound.**

## Done means
`npm run build` passes in the deck · every new slide previewed at three shapes, console clean · thumbnails shot ·
hand-off lists: source typos, guessed quotes in the notes, images still to render, total time against the slot.
