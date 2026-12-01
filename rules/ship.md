# Before presenting / deploying

## Every change
- [ ] `npm run build` passes (it typechecks)
- [ ] Every new slide has a registry entry, a speaker note, an estimated duration and a thumbnail
- [ ] Image slides checked at 16:9, 2000x860 and 800x700 via `?preview=<id>`
- [ ] Builds step forward and back cleanly, and Back from the next slide lands on the built state

## Thumbnails
`public/thumbs/<slide-id>.jpg`, 640x360 screenshots of the live slide via `?preview=<id>` (the registry's `thumb()` reads them).
Regenerate them when slides change. Never re-shoot parked slides, because their `?preview` is an error page.

## Before the talk
- [ ] Run through on the actual laptop, fullscreen (F), presenter window (S) on the laptop screen
- [ ] Phone: paired (Q), clicker (volume keys) tested both directions
- [ ] Wake lock: the deck holds it. Still set the laptop not to sleep.
- [ ] Offline: `npm run build && npm run preview` works with Wi-Fi off. Fonts are self-hosted.

## Public deploy
- One site, one folder per deck: `npm run build:site` → `site/public/<deck>/`. Deploy that folder to any static host. Details are in the `deck-ship` skill.
- Before deploying, check `site/public` holds no source maps, `.env` files, keys or local `/Users/` paths.
- Client or confidential decks: put them behind your host's password protection, or don't publish them. Never put a password in the repo.
