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
The phone app (`speaker-app/` Android, `speaker-app-ios/` iOS, beta) shows notes, the next slide, the timer and
the clock. Volume down is next, volume up is back. Hold **Point** to aim the laser.

Press **Q** in the deck and scan the code with the phone. On the same network they connect directly; across
networks they need a pairing room (a free Supabase project in `.env`) or `npm run relay` on a shared Wi-Fi.
Setup, the sound chirp, offline use and the protocol: **`docs/phone-link.md`**. Why the link is built the way it
is (acks, resends, self-probes): `docs/lessons.md`, "Phone link". Don't regress those.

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
- PDF hand-out: `npm run pdfs` renders each built deck, builds included, to `<deck>/deck.pdf`.

## Every deck has the full feature set
Clicker keys, presenter window, mouse laser, pen, page burn, slide map, fullscreen, wake lock, `?preview=<id>`,
builds and the phone link all come from the engine. The key list is in `deck-structure` ("Keys").
