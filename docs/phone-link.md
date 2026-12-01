# Phone link

The phone app (Android: `speaker-app/`, iOS: `speaker-app-ios/`) shows your notes, the next slide,
the talk timer and the clock, and works as a clicker: volume down is next, volume up is back.

The deck runs in a browser, and a browser can't accept incoming connections, so the deck and the
phone first need a place to meet. After that they try to talk directly.

| | Direct link (WebRTC) | Pairing room (Supabase Realtime) | Local relay |
|---|---|---|---|
| Network | laptop and phone can reach each other (same Wi-Fi, a phone hotspot) | anything: venue Wi-Fi, 4G, different networks | laptop and phone on the same Wi-Fi |
| Setup | none | none with the shared default server, or your own free Supabase project in `.env` | `npm run relay` |
| Pairing | built through the room in the background; with no internet, hold the phone's answer QR up to the laptop's webcam | **Q** in the deck: QR, typed code, or sound | type the address the relay prints |
| Fails when | the network isolates devices (common at venues): the room carries on | no internet at all | the Wi-Fi isolates devices |

The phone joins both the room and the direct link when it can, and the deck drops duplicates, so a
dropped path never drops the talk. The app shows the speaker view only once it hears the deck both ways.
The air pointer (laser and saber) runs over the direct link only, because it sends 60 updates a second.

**The shared default server** is a small public room run by the author, free to use, with rate limits.
For a talk that matters, or a team, bring your own Supabase project (below): it takes five minutes.

## Set up the internet room (5 minutes)
1. Create a free project at supabase.com. You need nothing in it: no tables, no auth. Realtime
   broadcast is on by default.
2. Project settings → API: copy the **Project URL** and the **publishable** key.
3. In the repo root: `cp .env.example .env` and fill in `VITE_PAIR_SUPABASE_URL` and
   `VITE_PAIR_SUPABASE_KEY`. Rebuild the deck.

The publishable key is public by design: it ships in every Supabase web app, and it only lets
clients join broadcast channels. The 6-character pairing code is the key to a room (~887 million
codes, a new one per talk); the worst a guesser could do is change your slides.

## Pair the phone
1. Press **Q** in the deck.
2. **First time:** scan the QR with the phone's camera. It opens the app and carries your backend
   (the URL and publishable key), which the app remembers.
3. **Every time after that:** open the app near the laptop. It listens on its connect screen and pairs
   when it hears the deck's chirp. Or type the code.

The chirp is Audible by default. Switch the card to **Off** when the laptop's sound goes to a PA.

## Install the app
- **Android:** download the APK from the repo's Releases and allow installs from your browser. Or build
  it yourself: `cd speaker-app && ./gradlew assembleDebug`. To bake in a default backend, copy
  `pairing.properties.example` to `pairing.properties` before building.
- **iOS:** build from `speaker-app-ios/` with Xcode (see its README). A free Apple ID can install it on your
  own iPhone for 7 days at a time.

## No network at all
`npm run relay` needs no internet, only a shared Wi-Fi (a phone hotspot works). On Android there is
also a Bluetooth clicker mode: the phone acts as a Bluetooth keyboard (PageDown/PageUp/B). It has no notes,
but it drives any deck, including Keynote and PowerPoint.

## Protocol (for porting)
Phoenix-channel v1 over the Supabase Realtime WebSocket: topic `realtime:slideware-pair-<CODE>`,
event `msg`. Messages are `state`, `meta` (the slide list and notes), `command` (next, prev, goto,
blank, timer), `hello`, `ping`, `ack` and `probe`. The reliability layer is in `docs/lessons.md`
("Phone link"), and the code is in `packages/slideware/src/engine/pair-room.ts`,
`presenter-sync.ts` and `speaker-app/.../RelayClient.kt`.
