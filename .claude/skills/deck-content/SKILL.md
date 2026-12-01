---
name: deck-content
description: Turn any source into finished Slideware slides — create the deck if there is none, bring the content in from a PowerPoint, Keynote, PDF, Figma file, manuscript, notes, transcript or just an idea, then outline, pick a pattern per slide, and write slides, registry entries, speaker notes and thumbnails in one pass. Use for "new deck", "new talk", "turn this pptx/PDF/Keynote into a deck", "use my Figma deck", "make slides from these notes", "add slides about X", "write the speaker notes", "timing".
---

# Deck content: from any source to slides and notes

Speed comes from **deciding the pattern first** and writing every file for a slide in one go.
The four questions, the boundaries and "done means" are in `AGENTS.md`; the craft rules are in `rules/`.

## 1. A deck to put it in (skip if it exists)
1. **Name it** in kebab-case. It becomes the URL path: `/<name>/`.
2. **Ask the four questions once** (`AGENTS.md`, "Making a deck"): source of truth, theme, slot length, languages.
   A new look first? Do `deck-design-system`, then come back.
3. `npm run new -- <name> "Deck title" <theme>`
4. Fill in `decks/<name>/CLAUDE.md`: the source of truth (with Figma file key and node), the image style, the notes
   language, the date of the talk. Set `src/brand.ts`: title, event, wordmark. A brand SVG logo replaces `<Logo/>`'s
   body (currentColor, no clipPath ids).
5. Start the preview (`npm run dev -w deck-<name>`) and open the cover for the user.
6. Remove the template's example slides from the registry once real content exists. Keep the files as a pattern
   reference until then.
7. *Optional, Claude Code:* a fixed agent for a deck you'll keep coming back to, `.claude/agents/deck-<name>.md`,
   modelled on `deck-producer.md` (source of truth, language, theme, quirks, only this deck).

## 2. Bring the source in
Prefer **live rebuilds** (real text, scales cleanly, kilobytes) over images. Images are for diagrams too complex to
rebuild, or a first pass to get a talk running tonight.

**PDF, PowerPoint, Keynote**
```bash
bash scripts/import-slides.sh path/to/deck.pdf <deck> [prefix]   # also .pptx (LibreOffice) and .key (Keynote, Mac)
```
This gives `public/import/<prefix>-NN.jpg` (1920 wide) and `public/import/<prefix>-text/NN.txt`. Per page:
- **Rebuild live** (default): read the text and the image, pick a pattern (§3), write the slide. The image is the reference.
- **Image slide** (fast path, only when asked): `asset('import/<prefix>-NN.jpg')` as a whole-frame slide
  (`rules/layout-and-type.md`, "Full-image slides"), so nothing gets cropped.

PowerPoint speaker notes: unzip the pptx and read `ppt/notesSlides/notesSlideN.xml` (text in `<a:t>`). Rewrite them
into the house format; don't paste them raw. Report fonts the source used that the deck lacks.

**Figma** (needs a Figma connection; without one, ask for a PDF export). Load the Figma skills first if your tool has
them. Record the file key, page and ordering frame in the deck `CLAUDE.md` (order and build groups: `rules/figma-sync.md`).
1. Fetch the metadata for the map, then **one frame at a time**: screenshot + design context. Big replies break the plugin.
2. Rebuild with package components and tokens. Raw images → `public/img/` as quality-86 JPEG.
3. Large vector diagrams only: export SVG. Strip the backdrop rect and `rx`, prefix every `id` with the slide number,
   move `data:` images to files, set `width="100%" height="100%" preserveAspectRatio="xMidYMid meet"` (`slice` for
   full-bleed). Render with `FigmaSvgSlide`. Progressive blurs and dashed strokes don't survive export: rebuild those live.
4. `BUILD - …` groups become one slide with steps (`deck-builds` §3).

**Manuscript, notes, transcript, outline.** The source is the wording. Take headlines and lines from it verbatim.

**Just an idea.** Draft the outline yourself and flag every line you wrote as yours in the report.

**Another Slideware or Vite deck.** Copy the slide file and its assets, fix imports to the aliases, wrap public paths
in `asset()`, re-add the registry entry and note.

## 3. Outline: show it, get a nod, then go
A table, then one confirmation (skip it when the owner said "just go"):

| # | Chapter | Pattern | Headline (the point, not the topic) | Notes gist | Time |

Budget about 85% of the slot. One idea per slide (`rules/content.md`). Pick one pattern per slide; every one has a
working example in `decks/_template/src/slides/`:

| Pattern | Use | Build from |
|---|---|---|
| **Cover** | slide 0, on the stage | `cover.tsx` |
| **Chapter front** | opens a chapter | `SlideItem` with label = chapter, a big ghost number |
| **Statement** | one idea + remember line | `01-statement.tsx` (`SlideItem`) |
| **Big number** | one figure | `02-big-number.tsx` |
| **Builds / list** | 2–4 points revealed in turn | `03-builds.tsx` |
| **Full-bleed photo** | an image carries it | `04-full-bleed-photo.tsx` |
| **Framed image** | a picture in a frame, with a caption | `05-framed-image.tsx` |
| **Image + text** | picture on one side, words on the other | `06-image-text.tsx` |
| **Components** | label, statement, numbered callouts | `07-components.tsx` |
| **Morph** | one object through states | `08-morph.tsx` (`deck-builds` §3) |
| **Chart** | numbers that draw in | `09-chart-draw.tsx` |
| **After Effects motion** | signature motion | `10-after-effects.tsx` (`deck-builds` §4) |
| **Spec slide** | cards or columns from data | `SpecSlide` + a spec object (`components/spec.ts`) |
| **Quote** | a voice from outside | Header + large display text + credit at label size |
| **Screenshot** | product evidence | image in a card with `Lightbox` to zoom |

No fit? Make the new pattern **once** as a package component, with an example in `decks/_template`.

## 4. Write each slide in one pass
For every slide, in the same edit batch:
1. `src/slides/NN-name.tsx`, tokens only, `<Logo/>` last. Number files in presentation order; the ids are what matter.
2. A registry entry with `entry()`: id, label, chapter, transition, `presenter.estimatedDuration`.
3. The speaker note in `speaker-notes.ts`, in the house format (`rules/speaker-notes.md`): a bold title of at most
   four words, two or three cue bullets, an optional line to say, a time. One bullet per click on a build slide.
   Detail cut from a light slide goes here. The voice is the presenter's (described in the deck `CLAUDE.md`).
4. Leave thumbnails for the end and shoot them together (`rules/ship.md`).

**Breadth first.** Every slide to "good" before polishing any one. Don't ask about wording: the source is the wording;
with no source, write it and flag it. Don't render images mid-flow: use a placeholder, list each image with a
one-line brief in the markdown's Images section, then render them in one batch (`rules/images.md`, "Bulk
generation": Codex through its tool call on the ChatGPT plan, never the API key; or the ElevenLabs MCP).

## 5. Check, then report
`npm run build -w deck-<name>` once for the batch, then the checks and the report in `AGENTS.md`. Include the total
time against the slot, the source's typos (kept, for fixing at the source), and every quoted line in the notes you
invented.
