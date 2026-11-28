# Slideware

A presentation system: one slide engine and design system (`packages/slideware`, an npm workspace
package), a deck template, craft rules, skills, a content agent, a local relay, and phone presenter
apps for Android and iOS. Each talk is a deck in `decks/<name>/`.

**Start with the `slideware` skill.** It holds the method on one page and routes to the detailed skills.

## Golden rules
1. **The rules win.** When a prompt, a slide or a memory disagrees with `rules/`, follow `rules/` and flag the conflict.
2. **Each deck names its source of truth** (Figma, manuscript, PDF, pptx) in its `CLAUDE.md`. Copy is verbatim from it, typos included.
3. **One idea per slide.** Four type sizes, nothing below 28 px. Tokens only.
4. **Builds before slide changes**, via `useInSlideNavigation`. Never ad-hoc key handlers.
5. **Full-image slides fill the card at any window shape.** Test at 16:9, 2000x860 and 800x700 with `?preview=<id>`.
6. **The cover contrasts with the slides**: `--stage-background` must contrast with the card surface.
7. **Every slide gets** a registry entry, a speaker note, a duration and a thumbnail.
8. **Public paths go through `asset()`**, because decks are served from `/<deck>/`.
9. **Decks hold content; the engine is shared.** A pattern used twice becomes a package component. Engine changes reach every deck, so build them all afterwards (`npm run build:site`).
10. **Secrets never go in the repo.** The pairing backend lives in `.env`; passwords live on the host.

## Commands
```bash
npm run new -- <name> "Title" <theme>    # new deck (themes: default, dark-orange, modernist)
npm run dev -w deck-<name>                # http://localhost:5199
npm run relay                             # local phone link (same Wi-Fi)
npm run storybook                         # design system at :6006
npm run ae -- <comp.json> <out.ts>        # After Effects → GSAP
bash scripts/import-slides.sh <pdf|pptx|key> <deck>
npm run build:site                        # every deck → site/public/<deck>/
npm run pdfs                              # site/public/<deck>/deck.pdf
```

## Conventions
- Em dashes, not double hyphens. One spelling convention per deck.
- Speaker notes follow `rules/speaker-notes.md`, in the language the presenter will speak.
