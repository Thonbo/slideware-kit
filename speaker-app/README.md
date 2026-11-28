# Slideware Speaker (Android)

The phone half of the presenter link: current slide, notes in house format, next
slide, talk timer, time-on-slide against the estimate, wall clock, blank, jump
list — and a **clicker**.

## Clicker
- **Volume down = next, volume up = back.** This works with the screen on and the app open. Key repeats are ignored, so holding a key is one click.
- Big Next button under the thumb, a narrow Back button.
- A Bluetooth presenter remote or keyboard paired to the **phone** works too (PageDown/PageUp, arrows, space, B / . to blank).
- A remote paired to the **laptop** needs no app: the deck takes PageDown/PageUp/`.` directly.
- Each click gives a short haptic tick.

## Bluetooth clicker (no network)
For a venue where Wi-Fi and mobile data both fail. On the connect screen tap **No network? Use the phone as a
Bluetooth clicker**. The phone registers as a Bluetooth keyboard (Android HID Device, API 28+) and sends
**Page Down / Page Up / B**, so it drives any deck — Slideware, Keynote, PowerPoint, Google Slides. No notes.
- Pair once: tap **Make this phone visible**, then on the Mac go to System Settings → Bluetooth, find the phone
  under Nearby Devices and click Connect. After that the phone reconnects to the remembered computer by itself.
- Volume keys and pocket mode work the same as with the relay. The app remembers clicker mode across launches;
  the ✕ goes back to the pairing code.

## Pocket mode
While paired, the app runs a small **Presenting** service, shown as a notification with the current slide and
Back / Next buttons:
- the connection stays alive with the screen off (wake lock + Wi-Fi lock);
- **the volume keys keep working with the screen off**: down = next, up = back (a media session with remote volume);
- in a pocket the **proximity sensor turns the screen off**, as during a phone call, so stray taps can't change slides.
  It turns back on when you take the phone out.
- Bluetooth headset or remote "next/previous track" buttons work too.

The service stops as soon as you disconnect. Android asks once to allow its notification.

## Connect
**Pairing code (default, any network):** in the deck press **Q** (or the phone button). Scan the QR with the
camera, and the app opens already paired. Or type the 6-character code in the app. Deck and phone meet in a
hosted realtime channel, so venue Wi-Fi, 4G, anything works, with no laptop relay.

**By sound:** tap **Listen for the sound** (it asks for the microphone once), then press **♪ Play sound** (or
**Silent**, near-ultrasound) on the deck's pairing card. The chirp carries the code, and the app pairs when it hears it.
The decoder is `assets/listen.html` + `assets/ggwave.js`, the same codec the deck encodes with. Nothing is
recorded or sent anywhere; the microphone is released as soon as the code is heard or you cancel.

**Local relay (fallback):** on the laptop run `npm run relay`. In the app, tap "Same Wi-Fi? Use the local relay
instead" and enter the address it prints (and the PIN, if you started it with `PIN=…`).

The deck is the only writer of state; the phone sends commands, so the phone and the projector cannot
disagree. The timer is derived from timestamps and corrected for the laptop/phone clock difference.

## Build / install
Pinned to AGP 7.4.2 / Gradle 8.0.1 / Kotlin 1.8.10 / JDK 11 (what this Mac has).
```bash
cd speaker-app
./gradlew assembleDebug
~/Library/Android/sdk/platform-tools/adb install -r app/build/outputs/apk/debug/app-debug.apk
```
Or open the folder in Android Studio. Moving to AGP 8 needs JDK 17 (Studio's bundled JBR is fine).
The release build uses the debug key for sideloading. Set up a real key before any Play upload.

## Testing
- Pairing deep link: `adb shell am start -a android.intent.action.VIEW -d "slideware://pair?c=CODE&u=https://<ref>.supabase.co&k=<key>"`
- App Link status: `adb shell pm get-app-links com.thonbo.slideware.speaker` (only if you set PAIR_LINK_HOST)
- Local relay from the emulator: the laptop is `10.0.2.2`, so connect to `10.0.2.2:8787`.
