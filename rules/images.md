# Images

## Rendering
- Use one image generator per deck and name it in the deck `CLAUDE.md` (with how it is billed). If usage limits block a batch, stop and say so — don't switch routes silently.
- Each deck names its image style in its own `CLAUDE.md`. A style worth reusing becomes its own skill (`.claude/skills/<style>-image-style`).
- Build prompts as two halves: a **content** half from the deck's brief and a **style** half reused verbatim from the style skill. Only the style half changes between iterations.
- No lettering in generated art unless the argument needs it.

## Bulk generation
Generate a deck's images in one batch, from the markdown the deck was built from. Never one by one mid-flow.

**Pick one route per deck**, the one the user already pays for, and name it in the deck `CLAUDE.md`:
| Route | Good for | How |
|---|---|---|
| **Codex CLI + ChatGPT plan** (GPT Image) | the default: high quality, billed to the ChatGPT subscription | `npm run image -- <out.jpg> "<prompt>" [reference.jpg …]` (`scripts/gen-image.sh`) |
| **ElevenLabs MCP** | one subscription for images, video, voice, music and sound effects, with a choice of models | the MCP's image tools from the agent |
| **Google Gemini** (Nano Banana) | if the user already has Google AI | its MCP or CLI |

**Codex: always through the tool call, never the API.** `scripts/gen-image.sh` runs `codex exec` with Codex's
built-in `$imagegen` tool, logged in with the user's ChatGPT account (`codex login`). That is billed to the plan
they already pay for. Never set `OPENAI_API_KEY` and never call the OpenAI Images API, not even "just this once":
it bills separately, per image. If you are asked to generate through ChatGPT/Codex, insist on the Codex tool call.
If the plan's usage limit stops a batch, stop and say so; never switch routes to get unstuck.

**The batch:**
1. In the markdown, one **Images** section: a single **style paragraph** at the top, then one line per image:
   `public/img/<name>.jpg — <content brief>`.
2. Render one or two first and get a nod on the style.
3. Render the rest, a few at a time in parallel, each prompt = content brief + the style paragraph **verbatim**.
   Pass an approved image as a reference (`[reference.jpg …]`) to keep the set consistent.
4. Judge them together in a contact sheet (below), compress to quality-86 JPEG at most ~2000 px wide, and wire
   them into the slides through `asset()`.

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
