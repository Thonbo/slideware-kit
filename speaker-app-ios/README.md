# Slideware Speaker for iPhone

The iOS twin of the Android speaker app in `../speaker-app/`. SwiftUI, iOS 16 or later,
no dependencies.

- **Pairs by sound.** In the deck, press **Q**. The deck plays a short chirp. Hold the phone
  near the laptop and it pairs by itself, with no tapping.
- **Or scan the QR** with the small viewfinder on the connect screen (switch it on, point,
  done). You can also type the 6-character code.
- **Speaker screen:** notes, the next slide, the talk timer (play/pause and reset sit as
  small icons next to it), time on the slide, and the clock. It also has Blank, All slides,
  **Next / Back** and the **×** to leave.
- **Clicker:** the volume buttons (down = next, up = back), or any Bluetooth presenter
  remote or keyboard paired to the phone (PageDown/PageUp, arrows, space, B or . for blank).
  The **Keys** chip turns the volume buttons on and off.
- **Reliable on stage:** it uses the same link logic as the Android app, which was tested on
  a real phone. Every click has an id and is resent until the deck acks it. A click older than
  5 s is dropped, never played late. Four seconds without an ack opens a fresh socket. Eight
  seconds without deck state rejoins.

What it doesn't do (compared with Android):
- **Air pointer / laser.** Not ported yet.
- **Bluetooth clicker mode** (the phone posing as a keyboard). iOS doesn't let apps act as a
  Bluetooth keyboard, so there is no way to do it.
- **Volume buttons:** iOS has no API for them. The app uses the old workaround: it watches
  the system volume and sets it back to 50 % after each press. It works while the app is open
  and the screen is on. The proximity sensor turns the screen off in a pocket, the same as
  during a call, and the app stays open. App Review would likely reject this workaround, but
  installing from Xcode is fine. Your media volume reads 50 % while the speaker screen is up
  and goes back to what it was when you leave.
- **Locking the phone or switching apps** pauses the link (iOS suspends the app). When you
  come back, it reconnects at once.

## Install it on an iPhone with a free Apple ID

You need a Mac with **Xcode** (free in the Mac App Store, version 16 or later), a USB cable,
and any Apple ID. You don't need a paid developer account.

1. **Open the project.** Double-click `SlidewareSpeaker.xcodeproj`.
2. **Sign in.** Go to Xcode → Settings → Accounts → **+** → Apple ID.
3. **Choose your team.** Click the blue *SlidewareSpeaker* project in the left sidebar, then
   the *SlidewareSpeaker* target, then **Signing & Capabilities**. Under *Team*, pick
   *Your Name (Personal Team)*.
   If Xcode says the bundle identifier isn't available, change *Bundle Identifier* to
   something only you would use, such as `com.yourname.speaker`.
4. **Connect the iPhone** with the cable. Unlock it and tap **Trust** on the phone.
5. **Turn on Developer Mode** on the phone: Settings → Privacy & Security → Developer Mode →
   on. The phone restarts. (Developer Mode only shows up after the phone has been connected
   to Xcode once.)
6. **Run it.** In Xcode's toolbar, pick the iPhone as the run destination and press **▶ Run**.
7. **Trust the developer** the first time only. If the phone says "Untrusted Developer", go to
   Settings → General → VPN & Device Management → your Apple ID → **Trust**. Then open the
   app again.
8. **Allow the microphone** when asked, so sound pairing works. The camera is asked for the
   first time you switch the QR viewfinder on.

A free Apple ID's signature lasts **7 days**. After that the app won't open until you press
Run in Xcode again. A paid developer account (99 USD a year) makes it last a year.

## Try it

1. Open any deck (for example `npm run dev -w deck-ux-nordic`, or a published one).
2. Press **Q** on the laptop.
3. Open the app near the laptop: it hears the chirp and pairs. If the room is loud, scan the
   QR or type the code instead.

In the Simulator, sound pairing listens through the Mac's microphone, so a deck playing on
the same Mac can pair it. The Simulator has no camera, so the viewfinder says so.

## Backend (for forks)

Pairing rooms run on Supabase Realtime. The app decides which project to use in this order:

1. The backend saved from the last pairing link that carried one:
   `slideware://pair?c=CODE&u=<supabase url>&k=<publishable key>`. The deck's QR in the open
   template carries `u` and `k`, so one scan sets the app up, and later sound or typed
   pairing uses that same backend.
2. The build-time default in `SlidewareSpeaker/Config.swift` (empty by default; fill it in
   to bake in your own project).

Accepted link shapes, from the camera app, Safari or the built-in viewfinder:
`https://<pairLinkHost>/pair/?c=CODE`, `slideware://pair?c=CODE` and
`slideware://pair?c=CODE&u=…&k=…`.

Everything a fork changes is in `SlidewareSpeaker/Config.swift`, plus the bundle id in
`Config.xcconfig`.

## Tests (no phone needed)

The tests compile the app's own Swift sources for macOS (Command Line Tools are enough) and
run them against a real deck:

```bash
node scripts/build-site.mjs
```

```bash
node speaker-app-ios/tools/test-ios-relay.mjs ux-nordic
```

```bash
node speaker-app-ios/tools/test-ios-sound.mjs
```

- `test-ios-relay` covers `RelayClient.swift` through the hosted room: pairing, notes,
  next/prev, rapid clicks, goto, deck reload, a phone socket that dies silently, a deck that
  stops delivering, leaving, all three link shapes, and the saved backend.
- `test-ios-sound` encodes `SLW:<code>` with ggwave as the deck does (audible and
  near-ultrasound, with room noise added) and decodes it through the app's `GGWaveBridge` and
  `Resources/listen.html`.

The microphone tap, the camera, the volume buttons and the SwiftUI screens need Xcode and a
device or the Simulator.

## Files

| Path | What it is |
|---|---|
| `SlidewareSpeaker/Config.swift` | Backend default, pairing link host and scheme, and the link parser |
| `SlidewareSpeaker/RelayClient.swift` | The room link, a line-for-line port of `RelayClient.kt` |
| `SlidewareSpeaker/SoundDecoder.swift` | Microphone (`AVAudioEngine`, `.measurement` mode) → hidden `WKWebView` running ggwave |
| `SlidewareSpeaker/QRScanner.swift` | Compact viewfinder with AVFoundation QR detection, on-device |
| `SlidewareSpeaker/Clicker.swift` | Volume buttons, Bluetooth remote keys, haptics |
| `SlidewareSpeaker/Views/` | Connect and speaker screens, palette |
| `SlidewareSpeaker/Resources/` | `listen.html` + `ggwave.js`, byte-for-byte copies of the Android app's assets |
