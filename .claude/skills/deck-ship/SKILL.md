---
name: deck-ship
description: Present and publish a Slideware deck — rehearsal checklist, presenter window, the phone speaker app and clicker (Android or iOS), offline build, and deploying every deck as one static site. Use for "deploy", "publish", "put it online", "get ready to present", "connect my phone", "clicker".
---

# Ship

Checklist: `rules/ship.md`.

## Present
```bash
cd decks/<name> && npm run dev     # or: npm run build && npm run preview  (offline-safe)
```
**F** fullscreen on the projector, **S** presenter window on the laptop (notes, next slide, timer).
A presenter remote paired to the laptop works with no setup: it sends PageDown/PageUp/`.`.

## Phone: speaker view + clicker
The phone app (`speaker-app/` Android, `speaker-app-ios/` iOS) shows notes, the next slide, the timer
and the clock. Volume down is next, volume up is back. Setup of the backend: `docs/phone-link.md`.

1. In the deck press **Q**. A card shows a QR code, a 6-character code, and plays a short chirp.
2. **First time on a phone:** scan the QR with the camera. The QR also carries your backend, which the app
   remembers. **After that:** just open the app near the laptop. It listens on its connect screen and pairs
   when it hears the chirp. Or type the code.
3. The card closes itself when the phone connects.

Sound settings on the card: **Audible** (default, most reliable), **Ultrasonic** (opt-in, ~15–19.5 kHz; some
people hear it as a painful whine, and projector/PA systems usually filter it), **Off** (QR or code only — use it
when the laptop's sound goes to a room PA). The codec is ggwave (MIT), encoding `SLW:<CODE>`.

**No internet at the venue:** `npm run relay` on the laptop (same Wi-Fi), open the deck with
`?relay=localhost:8787`, and in the app choose the local relay and enter the address it prints.
`PIN=4821 npm run relay` on shared Wi-Fi. On Android there is also a Bluetooth-keyboard clicker mode (no notes).

### How the link stays robust (don't regress this)
- The deck is the **only writer** of state. The phone sends commands; deck and projector cannot disagree.
- Deck: joins its room with `self: true` and probes itself every 1 s. No echo for 3 s → it cannot hear the room → rejoin.
- Phone: every command has an id and is resent until the deck **acks** it. A click older than 5 s is dropped,
  never played late. No ack for 4 s → rejoin. The deck dedupes the last 50 ids.
- Each deck keys its pairing state by its base path, so switching decks in one browser never re-joins the old room.
- Test the link on a **real phone with real sound**, not only a simulated client.

## Publish: one static site, one folder per deck
```bash
npm run build:site        # every deck in decks/ (except _template) → site/public/<deck>/ + an index
node scripts/serve-site.mjs 8091   # check it locally, with the SPA routes
```
Deploy `site/public/` to any static host (Netlify, Cloudflare Pages, GitHub Pages, S3…). The generated
`_redirects` gives `/<deck>/notes` and `/<deck>/export` (Netlify / Cloudflare syntax; on other hosts add
an SPA fallback to `/<deck>/index.html`).

- Every deck is built with `DECK_BASE=/<deck>/`, so every public path in a slide goes through `asset()`.
- `deck.json` (optional, in the deck folder): `slug`, `title`, `event`, `unlisted`, and `"variants": [{ "slug", "mode" }]`
  to publish several cuts of one source (read `import.meta.env.MODE` in code).
- A deploy replaces the whole site, so always build and deploy everything together.
- Before deploying: no source maps, `.env` files, keys or local `/Users/` paths in `site/public`.
- Confidential decks go behind your host's password protection (or stay unpublished). The password never goes in the repo.
- PDF hand-out: `node scripts/render-pdfs.mjs` renders each built deck, builds included, to `<deck>/deck.pdf`.

## Every deck has the full feature set
Clicker keys (→ ← Space PageDown PageUp, `.`/B blank), presenter window (S), mouse laser (P or L; scroll or Shift+↑↓ for power),
pen (Shift+P, E clears), page burn (Shift+X), slide map (M), fullscreen (F), wake lock, `?preview=<id>`, builds, and the phone link (Q). New decks get all of it from the engine.
