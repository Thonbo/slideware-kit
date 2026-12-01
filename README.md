# Slideware

**Talks as web decks, built with Claude Code.** You bring the talk (a PowerPoint, a PDF, a Keynote file,
a Figma deck, or just notes) and Claude rebuilds it as a live web presentation, following the method and
rules in this repo.

What you get, in every deck:
- **Real slides, not screenshots.** Live text and diagrams that scale to any screen and stay sharp.
- **Cinematic card transitions**, plus **step-by-step builds** inside a slide (reveal, morph between states,
  or motion designed in After Effects and converted).
- **Presenter window** (S) with notes, the next slide and a timer. Also: slide map (M), blank (B),
  fullscreen (F), and any presenter remote.
- **Pointers.** A mouse laser (P) with a power dial (scroll), a pen (Shift+P), and a lightsaber that
  burns through the slide. Burn a whole page away with Shift+X.
- **A phone app as speaker view and clicker**, for Android (APK) and iOS (beta). Volume keys change slides,
  it pairs by QR code, a typed code, or a short sound, and hold-to-point turns your wrist into the laser
  or the saber.
- **A PDF of every deck**, builds included, and one static site with every talk at `/<talk>/`.

## Quick start
```bash
npm install
npm run new -- my-talk "My Talk" default     # themes: default, dark-orange, modernist
npm run dev -w deck-my-talk                  # http://localhost:5199
```
Then open Claude Code in this folder and talk to the **deck-master** agent (`@deck-master`, or just ask):
*"Turn `~/Downloads/talk.pptx` into a deck"*, *"Use my Figma deck: <link>"*, *"Make ten slides from these
notes"*, *"Build this diagram up one step at a time"*. It works out the source, creates the deck if there is
none, asks its questions once (source, theme, slot length, languages), shows an outline, then writes,
previews and reports. It never publishes without your yes. The `slideware` skill holds the same method
if you'd rather work without the agent.

The engine and design system are the workspace package `@thonbo/slideware` in `packages/slideware`.
You use them by cloning this repo: every deck imports them from the workspace. They are not published to npm.

Publish: `npm run build:site`, then deploy `site/public/` to any static host.
Phone: `docs/phone-link.md`.

## Using it with Claude Code, Codex or Copilot
Everything an agent needs is in `AGENTS.md`, one file for all three. The skill files in `.claude/skills/`
are plain Markdown that any agent can read.
- **Claude Code**: open the cloned repo and talk to `deck-master`. Or install the agent and skills as a plugin,
  then use them in a clone of this repo:
  ```
  /plugin marketplace add Thonbo/slideware-kit
  /plugin install slideware@slideware-kit
  ```
  Inside the repo you don't need the plugin. With it, the same agent also shows as `slideware:deck-master`.
- **OpenAI Codex**: open the repo. Codex reads `AGENTS.md` by itself. Start with "Make a deck from `talk.pptx`".
- **GitHub Copilot** (agent mode): open the repo in VS Code. Copilot reads `.github/copilot-instructions.md`,
  which points to `AGENTS.md`.

The engine and design system live in this repo, so every route starts with a clone.

## What to expect
- **Your source stays the source.** Copy is taken word for word, typos included. Claude lists the typos
  for you to fix at the source rather than quietly correcting them in code.
- **Imports are rebuilt, not pasted.** Each imported page becomes live slide code, with the original page
  as the visual reference. Pasting the page as an image is the fast path for "I need it tonight", not the default.
  - From **Figma**: frames are read one at a time; `BUILD - …` groups become one slide with steps.
  - From **PDF / PowerPoint / Keynote**: `scripts/import-slides.sh` renders every page and extracts its text.
    PowerPoint speaker notes come along too. Keynote needs a Mac, and PowerPoint needs LibreOffice.
- **You'll be asked once**, up front: the source, the theme, the slot length, and the language of the slides and of the
  notes. After that Claude shows an outline table, waits for your nod, then writes every slide in one pass.
- **Builds are first-class.** Next plays the slide's next step before moving on, from every input
  (keyboard, remote, presenter window, phone). Back from the next slide shows the slide fully built.

## What to consider
- **One idea per slide.** A heavy idea becomes one slide with builds, not three slides. Detail goes in the notes.
- **Big type.** Four sizes, nothing under 28 px, and colours only from the theme's tokens. It reads from the back row.
- **Window shapes.** Projectors and laptops differ. Every slide is checked at 16:9, ultra-wide and nearly square,
  and full-image slides crop to fill.
- **Time.** Every slide carries an estimated duration. Plan for about 85% of your slot.
- **The phone link needs a meeting point.** On the same network the phone and laptop talk directly
  (WebRTC, no server). Across networks they meet in a pairing room: your own free Supabase project
  (five minutes, `docs/phone-link.md`), or `npm run relay` on a shared Wi-Fi. Test with your real phone in the real room.
- **iOS is beta.** The iPhone app builds and pairs, but has had far less stage time than Android.
- **Fonts and images.** Licensed fonts are never committed; you add them to your own deck. Generated images
  go through whichever image tool you use, named in the deck's `CLAUDE.md`.
- **Confidential talks.** Use your host's password protection, or don't publish. Never put a password in the repo.

## Repo map
| Path | What it is |
|---|---|
| `packages/slideware/` | The engine and design system, shared by every deck (Storybook: `npm run storybook`) |
| `decks/_template/` | What `npm run new` copies: brand, cover and example patterns |
| `rules/` | The craft rules every deck follows. Start at `rules/README.md` |
| `.claude/skills/` | `slideware` (start here) · `deck-new` · `deck-import` · `deck-content-fast` · `deck-builds` · `deck-speaker-notes` · `deck-design-system` · `deck-structure` · `deck-ship` |
| `.claude/agents/` | `deck-master` (start here: any source → finished deck) · `deck-producer` (batches of slides) |
| `speaker-app/` · `speaker-app-ios/` | The phone apps (Android in Kotlin, iOS in SwiftUI) |
| `relay/` | The local same-Wi-Fi relay |
| `scripts/` | New deck, import, After Effects → GSAP, site build, PDFs, covers |
| `docs/` | `phone-link.md` (setup and protocol) and `lessons.md` (why the rules exist) |

## Keys
→ / Space / PageDown next · ← / PageUp back · S presenter · M map · B or . blank ·
P (or L) mouse laser, scroll or Shift+↑↓ for power · Shift+P pen (E clears) · Shift+X burn the page ·
F fullscreen · Q pair a phone. URL: `?preview=<slide-id>` · `?relay=host:port`.

MIT licence. Bundled fonts are SIL OFL 1.1 (`decks/_template/public/fonts/OFL.txt`); see `THIRD_PARTY.md`.
