---
name: deck-import
description: Bring existing slides into a Slideware deck — from Figma frames (live rebuild or SVG export), from a PDF, or from PowerPoint/Keynote. Use for "import these slides", "use my Figma deck", "here is the pptx", "convert this PDF", a figma.com URL, or a .pdf/.pptx/.key file.
---

# Import

Prefer **live rebuilds** (real text, scales cleanly, small) over images. Images are for diagrams too complex to rebuild, or a first pass to get a talk running tonight.

## From Figma
Load the Figma skills first (`figma:figma-use` before any `use_figma`, `figma:figma-design-to-code` before `get_design_context`). Then:
1. Record the file key, page and ordering frame in the deck `CLAUDE.md`. Order is the `chapters` auto-layout (`rules/figma-sync.md`).
2. `get_metadata` for the map. Then, **one frame at a time**: `get_screenshot` + `get_design_context`. Big replies break the plugin.
3. Pick the pattern (`deck-content-fast`). Rebuild with package components and tokens. Copy is verbatim.
4. Raw images: `download_assets` → `public/img/` as quality-86 JPEG.
5. Large vector diagrams only: export SVG. Strip the `#929292` backdrop rect and `rx`, prefix every `id` with the slide number, move `data:` images to files, and set `width="100%" height="100%" preserveAspectRatio="xMidYMid meet"` (`slice` for full-bleed). Render with `FigmaSvgSlide`.
6. `BUILD - …` groups become one slide with steps (`deck-builds` §3).
7. Registry entry + note + thumbnail. Preview at three shapes.

Known Figma export losses: progressive blurs flatten, and dashed strokes zig-zag. Rebuild those live.

## From PDF / PowerPoint / Keynote
```bash
bash scripts/import-slides.sh path/to/deck.pdf <deck> [prefix]   # also .pptx (LibreOffice) and .key (Keynote)
```
This gives `public/import/<prefix>-NN.jpg` (1920 wide) and `public/import/<prefix>-text/NN.txt`.

Then per page, choose one:
- **Rebuild live** (default): read the text file and the image, pick a pattern, and write the slide. The image is the visual reference.
- **Image slide** (fast path): a full-bleed slide with `asset('import/<prefix>-NN.jpg')`, using the whole-frame pattern (scale to fit, fill the rest with the page's background colour) so nothing gets cropped.

PowerPoint speaker notes: unzip the pptx and read `ppt/notesSlides/notesSlideN.xml` (text in `<a:t>`). Rewrite them into the house format; don't paste them raw.

Report: pages imported, which were rebuilt and which are images, and fonts the source used that the deck lacks.

## From another Slideware/Vite deck
Copy the slide file and its assets. Fix imports to the aliases. Wrap public paths in `asset()`. Re-add the registry entry and note.
