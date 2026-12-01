# Slideware
<!-- For AI assistants: the setup and working steps are in AGENTS.md. Do every step for the user; never ask them to run commands. -->

**Your talk as a live web presentation, made by your AI assistant.**

Bring a PowerPoint, a Keynote file, a PDF, a Figma deck, your notes, or just an idea. Your AI assistant
(Claude Code, Codex or GitHub Copilot) turns it into slides that look sharp on any screen, move, and
come with a presenter view and a phone clicker.

![Slideware template deck playing through its slides](docs/img/demo.gif)

**[▶ Try the live demo](https://slides.thonbo.com/slideware-template/)** · **[Start page](https://slides.thonbo.com/slideware/)** · **[Design system](https://slides.thonbo.com/slideware/storybook/)** · **[Phone app](https://slides.thonbo.com/slideware/#phone)**

## Start here
1. Open your AI assistant: **Claude Code**, **Codex** or **GitHub Copilot**.
2. Say one sentence: what you have, and that you want Slideware.

| What you have | What to say |
|---|---|
| A PowerPoint | *"Set up Slideware from github.com/Thonbo/slideware-kit and turn `my-talk.pptx` into a deck."* |
| A Keynote file | *"Set up Slideware from github.com/Thonbo/slideware-kit and turn `my-talk.key` into a deck."* |
| A PDF | *"Set up Slideware from github.com/Thonbo/slideware-kit and turn `my-talk.pdf` into a deck."* |
| A Figma deck | *"Set up Slideware from github.com/Thonbo/slideware-kit and rebuild my Figma deck: `<link>`."* |
| Notes or a manuscript | *"Set up Slideware from github.com/Thonbo/slideware-kit and make a 20-minute talk from these notes."* |
| Just an idea | *"Set up Slideware from github.com/Thonbo/slideware-kit and help me make a talk about `<topic>`."* |

Your assistant sets everything up, asks you four questions once (your source, the look, how long you
have, and the language), shows you an outline, and then makes the slides. It opens a preview for you
and never publishes anything without your yes.

## How I make a deck from scratch
*Philip, who made Slideware.*

1. **Walk and talk.** I charge my phone and earbuds and go for a walk by the harbour or in the forest.
   I open ChatGPT in voice mode and braindump the talk out loud. I bounce ideas, ask it to put structure
   around my thoughts, and tell it to roast them.
2. **Write it down.** After an hour or so of fresh air I'm back at my desk, and I ask ChatGPT to turn the
   whole conversation into a Markdown file.
3. **Hand it over.** I open the deck-master agent, which knows the Slideware method, the template and my
   design system. I give it the Markdown file, and it builds the deck.
4. **Show it.** Present it from your own computer, or ask the agent to put it online. Netlify, Vercel and
   GitHub Pages are all free, and Netlify can password-protect a deck.
5. **Work on it together.** Ask the agent to put the presentation on GitHub. Others can then get it from
   there with their own assistant, and the agent knows how.

## What you get

| | | | |
|---|---|---|---|
| ![Statement](decks/_template/public/thumbs/01-statement.jpg)<br>**Statement** | ![Big number](decks/_template/public/thumbs/02-big-number.jpg)<br>**Big number** | ![Framed image](decks/_template/public/thumbs/05-framed-image.jpg)<br>**Framed image** | ![Image and text](decks/_template/public/thumbs/06-image-text.jpg)<br>**Image + text** |
| ![Components](decks/_template/public/thumbs/07-components.jpg)<br>**Headlines and labels** | ![Full-bleed photo](decks/_template/public/thumbs/04-full-bleed-photo.jpg)<br>**Full-bleed photo** | ![Builds](decks/_template/public/thumbs/03-builds.jpg)<br>**Step-by-step reveal** | ![Morph](decks/_template/public/thumbs/08-morph.jpg)<br>**Morph between states** |
| ![Chart](decks/_template/public/thumbs/09-chart-draw.jpg)<br>**Chart that draws in** | ![After Effects](decks/_template/public/thumbs/10-after-effects.jpg)<br>**After Effects motion** | ![Design system](decks/_template/public/thumbs/11-own-design-system.jpg)<br>**Your own look** | ![Closing](decks/_template/public/thumbs/12-closing.jpg)<br>**Closing** |

- **A design system you can see.** Colours, type, spacing and every component in **[Storybook](https://slides.thonbo.com/slideware/storybook/)**. Switch the theme and everything follows; your brand becomes one more theme.
- **Real slides, not screenshots.** Live text and diagrams that stay sharp on any screen.
- **Motion.** Cinematic transitions between slides, and step-by-step animation inside a slide.
- **A presenter view** with your notes, the next slide and a timer.
- **Pointers.** A laser, a pen, and a lightsaber that burns through the slide.
- **A phone app** that shows your notes and works as a clicker (volume keys change slides). Android now, iPhone in beta.
- **A PDF** of every deck, and a web link you can share.

## On stage

| Key | Does |
|---|---|
| → or Space | Next (plays the next animation step first) |
| ← | Back |
| S | Presenter view with notes and timer |
| M | Map of all slides |
| B | Blank the screen |
| P | Laser pointer (scroll for more power) |
| Shift+P | Pen (E clears) |
| Shift+X | Burn the page |
| F | Full screen |
| Q | Connect your phone |

**The phone app.** On your Android phone, open **[slides.thonbo.com/slideware](https://slides.thonbo.com/slideware/#phone)**
and tap *Download for Android* (or download the **[app file](https://github.com/Thonbo/slideware-kit/releases/latest/download/slideware-speaker.apk)** directly). Android asks once to allow
installs from your browser, because the app isn't in the Play Store. Then press **Q** in the deck and scan the code. Hold *Point* in the app and turn your
wrist to aim the laser.

**iPhone:** the app is in beta and not in the App Store yet. Ask your assistant to *"install the phone app on my iPhone"*;
it needs a Mac with Xcode, and it will walk you through it.

## Good to know
- **Your words stay yours.** Text is copied word for word, typos included; your assistant lists them so you can fix them in your original.
- **One idea per slide, big type.** Nothing smaller than you can read from the back row. A heavy idea becomes one slide that builds up, not three slides.
- **Every screen shape.** Each slide is checked on a normal screen, an ultra-wide one and a nearly square one.
- **Timing.** Every slide has an estimated duration. Plan for about 85% of your slot.
- **Phone and laptop on different networks** (venue Wi-Fi, 4G) need a free meeting point. Ask your assistant to *"set up phone pairing for any network"* and it will walk you through it. On the same network they connect directly.
- **Private talks.** Ask your assistant to keep a deck password-protected, or don't publish it.

---

## For developers
The engine and design system are the workspace package `@thonbo/slideware` in `packages/slideware`
(not published to npm). Each talk is a deck in `decks/<name>/`, made from `decks/_template`.
Agent instructions for every tool live in **`AGENTS.md`**; `CLAUDE.md` and `.github/copilot-instructions.md`
point to it, and `.claude/skills/` holds the method as plain Markdown.

```bash
npm install
npm run new -- my-talk "My Talk" default     # themes: default, dark-orange, modernist
npm run dev -w deck-my-talk                  # http://localhost:5199, ?preview=<slide-id>
npm run build:site                           # every deck → site/public/<deck>/ (any static host)
npm run pdfs                                 # site/public/<deck>/deck.pdf
npm run relay                                # local phone link on a shared Wi-Fi
npm run image -- <out.jpg> "<prompt>"          # image via Codex on your ChatGPT plan (never the API key)
npm run storybook                            # the design system at :6006
```

**Claude Code plugin** (the deck-master agent and skills, for use in a clone of this repo):
```
/plugin marketplace add Thonbo/slideware-kit
/plugin install slideware@slideware-kit
```

| Path | What it is |
|---|---|
| `packages/slideware/` | The engine and design system (Storybook: `npm run storybook`) |
| `decks/_template/` | The starter deck: one example of every pattern |
| `rules/` | The craft rules every deck follows. Start at `rules/README.md` |
| `.claude/skills/` · `.claude/agents/` | The method (`slideware` first, then `deck-*`) · `deck-master`, `deck-producer` |
| `speaker-app/` · `speaker-app-ios/` | The phone apps (Android in Kotlin, iOS in SwiftUI) |
| `relay/` · `docs/phone-link.md` | The local relay · phone link setup and protocol |
| `scripts/` | New deck, import, After Effects → GSAP, site build, PDFs, covers |

Phone pairing across networks uses a Supabase Realtime project of your own (`.env`, see `docs/phone-link.md`).
Release APKs are signed from `speaker-app/signing.properties` (git-ignored, see the `.example`).

MIT licence. Bundled fonts are SIL OFL 1.1 (`decks/_template/public/fonts/OFL.txt`); see `THIRD_PARTY.md`.
