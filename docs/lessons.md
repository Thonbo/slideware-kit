# Lessons

Why the rules in `rules/` exist. Each one comes from something that went wrong, or right, while
shipping real talks with this engine.

## Content
- **Verbatim copy, typos and all.** When code "fixes" the source, the next sync from the source
  silently undoes the fix, or the two drift. Fix at the source; the code follows.
- **Every source frame gets a slot.** Dropping a frame "because it has no code yet" lost slides
  between rehearsal and the talk. Add an entry, even as an image, and replace it later.
- **Don't trust the numbers printed on Figma frames.** They go stale. The `chapters` auto-layout
  order is the order.
- **Light slides, deep notes.** Dense slides got read aloud; big-type slides with cue-bullet notes
  got talked through.

## Layout
- **Full-image slides must fill the card at any window shape.** A slide that only filled its own
  16:9 box left bars on wide projectors and tall laptop windows. Size from `useSlideArea()`.
- **Test three shapes** (16:9, 2000x860, 800x700). Every layout bug found in rehearsal showed up in
  one of them.
- **CSS resets eat list markers.** Set `list-style` explicitly in list components.

## Import
- **Live rebuilds beat exports.** An exported vector diagram was 2.7 MB; rebuilt live it was a few KB,
  scaled cleanly and stayed searchable.
- **Figma SVG export lies about some effects**: dashed strokes become zig-zag shapes and progressive
  blurs flatten. Rebuild those as live SVG/CSS.
- **Big Figma replies break the plugin.** Fetch metadata first, then one node at a time.

## Motion
- **Builds before slides, through one hook.** Ad-hoc key handlers meant the clicker, the presenter
  window and the phone each behaved differently. `useInSlideNavigation` made them one path.
- **Consume input while a build animates.** Mashing Next mid-morph used to skip states.
- **Animate transform and opacity only**; no static `will-change` on cards — it pinned every card's
  texture in GPU memory and made a long deck stutter.
- **After Effects curves survive conversion** when each keyframe pair becomes one tween with the exact
  bezier. Hand-tuned curves never matched; regenerate instead of editing.

## Phone link
- **The deck is the only writer of state.** When phones could write, phone and projector disagreed.
- **One-way deafness is the real failure.** A deck could keep sending to the room while no longer
  hearing it: the phone showed notes but clicks went nowhere. Fixes: the deck echoes a probe to itself
  every second and rejoins after 3 s of silence; the phone resends each command until acked and
  rejoins after 4 s without an ack; clicks older than 5 s are dropped, never played late.
- **Scope pairing state per deck.** Decks served from one origin share storage; a tab that moved
  from one deck to another re-joined the first deck's room.
- **Test with a real phone and real sound.** A simulated phone passed tests the real one failed.
- **Audible chirp by default.** The near-ultrasound chirp is invisible to most adults and painful to
  some — and projectors and PA systems filter it out anyway.
- **One audio encoder per page.** The codec allows four instances and never frees them; creating one
  per click killed pairing after four tries.
- **On Android, record the mic natively.** The WebView's own microphone stream is band-limited to about
  8 kHz, which silently kills the high chirp.

## Shipping
- **Hosting caches files as immutable.** A changed image needs a new filename, not an overwrite.
- **A deploy replaces the whole site**, so build and deploy every deck together.
- **Scan the build before deploying** for source maps, `.env` files, keys and local paths.
- **Screenshots of a hidden or busy browser pane can be half-rendered.** Measure the DOM before
  believing a layout bug from one image.
