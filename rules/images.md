# Images

## Rendering
- Use one image generator per deck and name it in the deck `CLAUDE.md` (with how it is billed). If usage limits block a batch, stop and say so — don't switch routes silently.
- Each deck names its image style in its own `CLAUDE.md`. A style worth reusing becomes its own skill (`.claude/skills/<style>-image-style`).
- Build prompts as two halves: a **content** half from the deck's brief and a **style** half reused verbatim from the style skill. Only the style half changes between iterations.
- No lettering in generated art unless the argument needs it.

## Iterating
- For a small change, composite rather than re-render. The model redraws the whole canvas.
- Chain at most three model edits, then regenerate from the reference. Four deep lost about 40% of fine detail.
- Judge a new image in a **contact sheet** with its siblings, never alone:
  `magick montage public/img/*.jpg -label '%f' -tile 4x3 -geometry 460x320+8+8 /tmp/sheet.png`
- Measure the paper white in a corner (`magick out.png -format '%[fx:int(p{6,6}.r*255)]' info:`), not by eye.

## Files
- Photos: JPEG at quality 86 under `public/img/`. Pass alt text to the `<img>`.
- Hosting caches files as immutable. A changed image needs a **new filename** (`-v2`), not an overwrite.
- Build text-and-box slides as live code. Keep SVG exports only for large vector diagrams; one exported diagram was 2.7 MB against a few KB rebuilt live.
- When a slide uses an SVG export, prefix every `id` with the slide number, strip the backdrop rect and corner radius, and move embedded `data:` images out to files.
