---
name: deck-speaker-notes
description: Write or rewrite Slideware speaker notes in the house format and the presenter's voice and language — short, skimmable, a bold title, two or three bullets, an optional line to say, a time. Use for "write the notes", "speaker notes", "manuscript into notes", "timing".
---

# Speaker notes

Format and rules: `rules/speaker-notes.md`. File: `src/presentation/speaker-notes.ts`.

1. Read the slide and its source (manuscript paragraph, Figma frame, cut detail).
2. Write it this way:
   - `**Title**`, at most 4 words
   - Two or three `•` bullets, each a few words with no full stops. These are cues, not sentences.
   - Optionally, one quoted line to say out loud.
   - A time, matching `presenter.estimatedDuration`.
3. For a build slide, put one bullet per click, in order.
4. Detail cut from a light slide goes here as bullets.
5. Total the times against the slot and report the difference.

The voice is the presenter's (describe it in the deck `CLAUDE.md`): by default direct, a bit dry, no consultant-speak. Mark every quoted line you invented as a guess in the hand-off.
