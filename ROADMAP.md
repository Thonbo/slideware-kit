# Roadmap

Ideas that are **not built yet**. Each is sized against the
current engine so the next session can pick one up cold.

## Transitions
The engine already takes pluggable presets (`packages/slideware/src/engine/transition-presets.ts`), chosen per slide in the registry. New ones:
- **3D camera move**: slides laid out in one 3D space, and the "camera" (the stage transform) flies between them, Prezi-style but restrained. Needs a scene layout (x/y/z/rotation per slide) and a stage-level transform instead of per-card tweens. This is the biggest one.
- **Coverflow**: neighbours visible at an angle on either side. Fits the current card model (positions prev/next/background).
- **AE-authored presets**: any Bodymovin comp through `npm run ae`, wrapped as a preset (see the `deck-builds` skill §4).

## Edit mode
- A toggle (key `E` is taken by the pen, so maybe `⌘E` or `?edit`) that shows per-slide controls: transition preset picker, theme override, parked toggle, and duration.
- It writes back to `slide-registry.ts` through a Vite dev-server plugin.

## Content editor
- Inline editing of slide text in the browser, like Claude Slides: click a headline, type, and it saves to source.
- The spec-driven slides (`SpecSlide` + a data object) are the easiest first target, because text lives in data, not JSX.
- The longer route is a JSON slide schema that renders through pattern components, which makes every slide editable and makes AI generation trivial.

## Package
- Publish `@thonbo/slideware` to npm so decks can live outside this repo.
- Storybook stories for every primitive, and a hosted Storybook.

## Phone link
- ~~**Pairing code over the internet.**~~ **Done 18 Nov 2026**: Q in any deck, Supabase Realtime room, QR App Link. Was: The deck shows a 6-digit code and a QR code. The phone scans it, and both join a room on a hosted relay. It works on venue Wi-Fi, 4G, anything, with no laptop relay.
- ~~**Bluetooth clicker.**~~ **Built**: "No network?" link on the connect screen, `BluetoothClicker.kt`; sends PageDown/PageUp/B. Was: The Android app registers as a Bluetooth HID keyboard (`BluetoothHidDevice`, API 28+) and pairs with the Mac. It sends PageDown/PageUp/`.`, which works fully offline with any deck (Keynote too). It carries no notes.
- **Bluetooth full link.** The deck in Chrome connects to the phone over Web Bluetooth, with the phone acting as a GATT server. It carries notes and state with no network, but is Chrome/Edge only and needs chunked messages.
- **Phone in the browser.** `/notes` on the phone's browser over the same relay, so no app install is needed, but there's no volume-key clicker.

## Speaker app
- Slide thumbnails on the phone (needs the relay to serve `/thumbs`, or the app to load them from the deck's dev server).
- Vibration cue at chapter changes and when a slide runs over its estimated time.
- Wear OS tile as a wrist clicker.
