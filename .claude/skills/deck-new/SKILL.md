---
name: deck-new
description: Start a new talk in Slideware — create decks/<name> from the template, pick the design system, fill in the deck CLAUDE.md (source of truth, image style, notes language). Use when the user says "new deck", "new talk", "start a presentation for X", or names a talk that has no folder in decks/.
---

# New deck

1. **Name it** in kebab-case. It becomes the URL path: `/<name>/`.
2. **Ask once, only for what you cannot infer.** The answers are the source of truth (Figma URL / manuscript / PDF / pptx / "from scratch"), the design system (`default` violet, `dark-orange`, `modernist`, or new), the slot length, and the language.
3. Run:
   ```bash
   bash scripts/new-deck.sh <name> "Deck title" <theme>
   ```
4. Fill in `decks/<name>/CLAUDE.md`: the source of truth with file key and node, the image style, the notes language, and the date of the talk.
5. Set `src/brand.ts`: title, event, wordmark. If the brand has an SVG logo, replace `<Logo/>`'s body with it (currentColor, no clipPath ids).
6. Delete the four example slides from the registry once real content exists. Keep the files as a pattern reference until then.
7. **Optional: a fixed agent for the deck**, `.claude/agents/deck-<name>.md`, modelled on `deck-producer.md`: source of truth, language, theme, quirks, boundaries (only this deck, no publish, no commit, no engine), "done means", report. Worth it for a deck you will keep coming back to.
8. Start the dev server (`.claude/launch.json` → add an entry for the deck on its own port if the template is running) and show the cover.
9. If the material already exists, hand off to the `deck-import` skill. If it is raw notes, use `deck-content-fast` (or hand the batch to the `deck-producer` agent).

A new design system first? Use `deck-design-system`, then come back to step 3.
