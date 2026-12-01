---
name: deck-content-fast
description: Turn raw material (a manuscript, notes, a brain-dump, a transcript, an outline) into finished Slideware slides fast — outline, pick a pattern per slide, write slides, registry, notes and thumbnails in one pass. Use for "make slides from this", "turn this into a deck", "add slides about X", "I need 10 slides on Y by tomorrow".
---

# Fast content

Speed comes from **deciding the pattern first** and writing every file for a slide in one go.

## 1. Outline (show it, get a nod, then go)
From the material, produce a table and stop for one confirmation. Skip this step when the owner said "just go".

| # | Chapter | Pattern | Headline (the point, not the topic) | Notes gist | Time |

Budget about 85% of the slot. One idea per slide (`rules/content.md`).

## 2. Patterns (pick one per slide)
| Pattern | Use | Build from |
|---|---|---|
| **Cover** | slide 0, on the stage | `slides/cover.tsx` |
| **Chapter front** | opens a chapter | `SlideItem` with label = chapter, a big ghost number |
| **Statement** | one idea + remember line | `SlideItem` (label, heading, statementLabel, statementText) |
| **Big number** | one figure | `02-big-number.tsx` |
| **Builds / list** | 2–4 points revealed in turn | `03-builds.tsx` + `useInSlideNavigation` |
| **Full-bleed photo** | an image carries it | `04-full-bleed-photo.tsx` (fills any window shape) |
| **Framed image** | a picture in a frame, with a caption | `05-framed-image.tsx` |
| **Image + text** | picture on one side, words on the other | `06-image-text.tsx` |
| **Components** | label, statement, numbered callouts | `07-components.tsx` |
| **Morph** | one object through states | `08-morph.tsx` (`deck-builds` §3) |
| **Chart** | numbers that draw in | `09-chart-draw.tsx` |
| **After Effects motion** | signature motion | `10-after-effects.tsx` (`deck-builds` §4) |
| **Spec slide** | cards/columns from data | `SpecSlide` + a spec object (see `components/spec.ts`) |
| **Diagram** | a process or system | live SVG, step-by-step builds (`deck-builds`) |
| **Quote** | a voice from outside | Header + large display text + credit at label size |
| **Screenshot** | product evidence | image in a card with `Lightbox` to zoom |

All of these are in `decks/_template/src/slides/`. Can't find a fit? Make a new pattern **once** as a package component, and add an example to `decks/_template`.

## 3. Write each slide in one pass
For every slide, in the same edit batch:
1. `src/slides/NN-name.tsx`, using tokens only and `<Logo/>` last.
2. A registry entry: id, label, chapter, transition, `presenter.estimatedDuration`.
3. The note in `speaker-notes.ts` (format in `rules/speaker-notes.md`).
4. Leave the thumbnail for the end. Shoot them all together.

Use `entry()` in the registry. Number files in presentation order. Renumbering is fine; the ids are what matter.

## 4. Check in batch
- `npm run build` once for the whole batch.
- `?preview=<id>` each new slide. Image slides at 16:9, 2000x860 and 800x700.
- Shoot thumbnails into `public/thumbs/<slide-id>.jpg` (see `rules/ship.md`).
- Hand-off: list typos found in the source, the quoted lines you guessed in the notes, and the total time against the slot.

## Speed rules
- Don't ask about wording. The source is the wording. If there is no source, write it and flag it.
- Don't render images mid-flow. Use a solid placeholder plus a TODO in the hand-off, then batch renders through the deck's image tool.
- Never hand-tune one slide while others are unwritten. Breadth first, polish second.
