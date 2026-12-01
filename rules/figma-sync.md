# Figma as source of truth

When a deck is designed in Figma:

- The deck's `CLAUDE.md` names the file key, the page and the ordering frame.
- **Ordering:** a `chapters` auto-layout frame. Its direct children are chapters; each chapter's direct slide frames are the deck order. Ignore the numbers printed above frames, which go stale.
- **Every leaf frame counts.** Never drop a frame because it has no code yet. Create an entry for it, even a vector export.
- **Builds:** a nested `BUILD - …` group is one slide; its `01 - …`, `02 - …` children are steps.
- **Copy is verbatim**, typos included. Report them in the hand-off.
- **Routine per new frame:** screenshot it, get its design context and layer tree, download the raw images, build it as a live component, add the registry entry, the order slot, the speaker note and the thumbnail, preview it at three window shapes, typecheck, build. The `deck-content` skill has the step-by-step.
- Big Figma replies break things. Fetch metadata first, then one node at a time.
- Figma SVG export flattens progressive blurs and turns dashed outlines into zig-zags. Rebuild those live.
