# Content rules

## Source of truth
- Every deck names its source in its `CLAUDE.md`: a Figma file and node, a manuscript, a PDF, or a .pptx. That source decides what each slide says.
- Copy is taken **verbatim**. Typos stay as drawn. List them in the hand-off and let the author fix them at the source, never in code only.
- When the source and the code disagree, update the code. Never "improve" the source silently.

## Density
- **One idea per slide.** If a slide needs two headlines, it is two slides, or one slide with builds.
- Headlines say the point, not the topic. "Developers already use AI" beats "AI adoption".
- At most three bullets on a slide. Detail goes in the speaker notes.
- One remember-line (the `Statement`) per slide at most.
- The deck is light and big-type; the notes carry the depth. Big type on the slide, depth in the notes.

## Language
- Pick one spelling convention per deck (British by default) and keep it. Em dashes (—), never `--`.
- A second language goes through `src/i18n/<lang>.ts` (exact text-node lookup), never a second set of slides.
- Speaker notes are in the language the presenter will speak (set in the deck `CLAUDE.md`).

## Structure of a talk
- Cover, then chapters. Each chapter opens with a chapter-front slide.
- A slide's `chapter` in the registry drives the M slide map.
- Every slide has an estimated duration. The sum should be about 85% of the slot, which leaves room for questions.

## Things that were tried and rejected
- A coloured pill behind the slide counter. Keep it plain text, or white text with a soft shadow on dark slides.
- Cream-and-terracotta and near-black-with-acid-green palettes, unless asked.
- Lettering inside generated artwork, unless the argument depends on it.
