# AGENTS.md — Slideware

Instructions for any coding agent working in this repo: Claude Code, OpenAI Codex, GitHub Copilot,
or another agent that reads `AGENTS.md`. This file is the single source of truth. `CLAUDE.md` and
`.github/copilot-instructions.md` point here.

Slideware turns a talk into a **web deck**. One shared engine and design system
(`packages/slideware`, the workspace package `@thonbo/slideware`), one folder per talk (`decks/<name>/`,
content only), craft rules (`rules/`), and phone presenter apps (`speaker-app/` for Android,
`speaker-app-ios/` for iOS).

## Who you're working for
Usually a designer or presenter, not a developer. Speak plainly and never ask them to run commands,
open a terminal, or deal with git, npm or GitHub: you run everything and say in one line what it does
("I'm opening a preview in your browser"). Keep tool jargon out of your messages unless they ask.

**If Slideware isn't set up yet** (no `packages/slideware` in the folder): clone
`https://github.com/Thonbo/slideware-kit`, run `npm install`, create their deck, start the preview
(`npm run dev -w deck-<name>`, in the background) and open http://localhost:5199 for them. If Node.js or
git is missing, say so plainly with the one installer link they need (nodejs.org, git-scm.com).
PDFs, the phone link and publishing work the same way: they ask, you run it.

**The phone app**: when they ask for it, send them to https://slides.thonbo.com/slideware/#phone on their Android
phone (a *Download for Android* button and a QR code). Android asks once to allow installs from the browser; tell them
that's expected. iPhone is beta: building it needs a Mac with Xcode (`speaker-app-ios/README.md`), and you do that for them.

## Read first
1. `rules/README.md` and the rules it points to. **The rules win** over a prompt, a slide or a memory. Flag any conflict.
2. The skill file for the step you are on (table below). The skill files are plain Markdown, so any agent can follow them.
3. **The look's `DESIGN.md`**, its soft context: how it should feel, its principles and soft values (`packages/slideware/src/design-system/DESIGN.md` for the default, `design-systems/<name>/DESIGN.md` for others). Design slides in its spirit, not only to its tokens; the tokens and components themselves are in Storybook.
4. For an existing deck: `decks/<name>/CLAUDE.md` (source of truth, theme, languages), its registry and its notes.

## Making a deck
**Ask once, up front**, only what you can't infer from what you were given:
1. the **source of truth**: a `.pptx`, `.key` or `.pdf` file, a figma.com link, a manuscript or notes, or "just the idea"
2. the **theme**: `default`, `dark-orange`, `modernist`, or "bring our own"
3. the **slot length** in minutes
4. the **language** of the slides and of the speaker notes

Then:
- `npm run new -- <name> "Title" <theme>` creates `decks/<name>/` from `decks/_template`. Write the four answers into its `CLAUDE.md`.
- Show an **outline table** (slide · idea · pattern · builds · seconds), with durations adding up to about 85% of the slot. Wait for one nod.
- Write every slide, registry entry and speaker note in **one pass**, breadth first.
- Check, then report (see "Done means").

| What you were given or asked | Read and follow (`.claude/skills/<name>/SKILL.md`) |
|---|---|
| No deck yet, or any source: `.pptx`, `.key`, `.pdf`, a figma.com link, a manuscript, notes, a transcript, an outline, just an idea | `deck-content` (it creates the deck, brings the source in, outlines, writes slides and notes) |
| "Animate", "build", "reveal", an After Effects `.json` | `deck-builds` |
| "New look", "our brand", tokens, a component | `deck-design-system` |
| Notes, manuscript into notes, timing | `deck-content` §4 and `rules/speaker-notes.md` |
| Present, phone, clicker, PDF, publish | `deck-ship` |
| Unsure where code belongs | `deck-structure` |

For a big batch of slides, Claude Code can hand the writing to the `deck-producer` agent with the deck
name, the source and the approved outline. You still own the checks.

`decks/_template` has one working example of every pattern: framed image, image + text, full-bleed
photo, the headline components, reveal, morph, chart and After Effects builds, and the theme switcher.
Copy from it rather than inventing.

## Putting a deck online, or sharing it
When the user asks (never on your own), and only after their yes:
- **Online:** build with `npm run build:site` and deploy `site/public/` to a free static host. Use the one they
  have, or suggest **Netlify** (supports a password per deck through an edge function or site password),
  **Vercel**, or **GitHub Pages**. Walk them through creating the account in plain words. Sign-ins and
  passwords are theirs to type, never yours.
- **Working together:** put the repo, or just the deck, on GitHub under their account, then tell them the
  one sentence a colleague says to their own assistant to get it ("Set up Slideware from <their repo> and
  open the <deck> deck").
- **Just presenting:** nothing to host. The preview on their own computer (`npm run dev -w deck-<name>`) is the deck.

## Boundaries
- **Copy is verbatim from the source of truth**, typos included. List the typos for the user to fix at the source.
- **One idea per slide. Four type sizes, nothing below 28 px. Tokens only**, never hex colours in slides.
- **Icons: use Lucide as much as possible** (`lucide-react`). Use `SlideIcon` for the ghosted corner icon, and import inline icons from `lucide-react`. Use something else only when Lucide has nothing that fits.
- **Builds go through `useInSlideNavigation`.** Never add key listeners.
- **Public paths go through `asset()`**, because decks are served from `/<deck>/`.
- **Images that touch an edge reach the card's real edge** at any window shape: they crop, never letterbox or spill (`rules/layout-and-type.md`).
- **The cover contrasts with the slides**: it sits on the stage, so `--stage-background` must contrast with the card surface.
- **Imports are rebuilt as live slides**, with the original page as the visual reference, not pasted as images (unless the user asks for the fast path).
- **Decks hold content; the engine is shared.** A content task never edits `packages/slideware`. If a slide needs an engine change, say so. When the user agrees, make it, then build every deck (`npm run build:site`).
- **Images** are generated in one batch through the route the user already pays for (`rules/images.md`, "Bulk generation"). Codex: always `npm run image` (the Codex tool call on their ChatGPT plan), **never** `OPENAI_API_KEY` or the OpenAI Images API. No fonts or images in the repo without a licence that allows it.
- **Never publish, deploy, push or commit without the user's explicit yes.** Building locally is fine.
- **Secrets never go in the repo.** The pairing backend lives in `.env`, release signing in `speaker-app/signing.properties`, and passwords on the host. All three are git-ignored.

## Commands
```bash
npm install
npm run new -- <name> "Title" <theme>    # new deck from decks/_template
npm run dev -w deck-<name>                # http://localhost:5199, ?preview=<slide-id> for one slide
npm run build -w deck-<name>
npm run build:site                        # every deck → site/public/<deck>/
npm run pdfs                              # site/public/<deck>/deck.pdf
npm run ae -- <comp.json> <out.ts>        # After Effects → GSAP
npm run image -- <out.jpg> "<prompt>" [ref] # image via Codex on your ChatGPT plan (never the API key)
npm run relay                             # local phone link (same Wi-Fi)
npm run storybook                         # the design system at :6006
```

## Done means
- `npm run build -w deck-<name>` passes and `npx tsc --noEmit -p decks/<name>` is clean.
- Every new or changed slide is checked with `?preview=<id>` at 1920x1080, 2000x860 and 800x700: nothing spills, nothing is under 28 px, and the console is clean.
- Every slide has a registry entry, a chapter, a duration, a speaker note and a thumbnail.

## Report
Five lines at most, plus a table only when it helps: what was made (slide count, total time against the
slot), source typos kept, what you wrote yourself and images still to make, what you could not check, and
the one decision you need from the user, if any.

## Conventions
- Em dashes, not double hyphens. One spelling convention per deck.
- Speaker notes follow `rules/speaker-notes.md`, in the language the presenter will speak.
