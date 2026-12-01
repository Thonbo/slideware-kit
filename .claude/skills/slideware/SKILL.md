---
name: slideware
description: Start here for any Slideware work — building a new talk as a web deck, turning a PowerPoint, PDF, Keynote or Figma deck into one, adding slides, in-slide animations (builds), speaker notes, themes, presenting with the phone speaker app and clicker, or publishing. Routes to the detailed deck-* skills. Triggers on "make a deck", "new talk", "slides for", "turn this into a presentation", "slideware", "build the deck".
---

# Slideware

Slideware turns a talk into a **web deck**: live text and diagrams, card transitions, step-by-step builds,
a presenter window, a phone clicker and a PDF. One shared engine (`packages/slideware`), one folder per talk
(`decks/<name>/`, content only).

**The whole method is in `AGENTS.md` at the repo root.** Read it first: who you're working for, the four
questions to ask once, the outline → nod → one pass flow, which skill to read for each step, the boundaries,
the commands, "done means" and the report. Then read `rules/README.md`. The rules win.

The rest of the lessons, in one line each:
- **Breadth first.** Every slide to "good" before polishing any one.
- **A pattern used twice becomes a package component**, with an example in `decks/_template`, not a copy in a second deck.
- **Builds are reversible and mash-proof**: Back from the next slide shows the built state; hammering Next never skips a step.
- **Test the phone link on a real phone with real sound.**
