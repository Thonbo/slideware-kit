import Foundation
import WebKit

/**
 * decoder-harness <listen.html> <samples.f32> <rate> — the app's GGWaveBridge on macOS.
 * Feeds raw little-endian float32 mono audio to the bundled decoder page in ~85 ms
 * chunks, like the microphone tap does, and prints the code it hears (exit 0) or
 * "none" after the audio ends (exit 1). tools/test-ios-sound.mjs makes the audio.
 */
let args = CommandLine.arguments
let page = URL(fileURLWithPath: args[1])
let samples: [Float] = {
    let d = try! Data(contentsOf: URL(fileURLWithPath: args[2]))
    return d.withUnsafeBytes { Array($0.bindMemory(to: Float.self)) }
}()
let rate = Double(args[3])!

let bridge = GGWaveBridge()
bridge.pageURL = page
bridge.onStatus = { print("status \($0)") }
bridge.onCode = { print("CODE \($0)"); exit(0) }
bridge.start(sampleRate: rate)

var offset = 0
let chunk = 4096
Timer.scheduledTimer(withTimeInterval: Double(chunk) / rate / 4, repeats: true) { t in
    guard offset < samples.count else {
        t.invalidate()
        DispatchQueue.main.asyncAfter(deadline: .now() + 2) { print("none"); exit(1) }
        return
    }
    let end = min(offset + chunk, samples.count)
    samples[offset..<end].withUnsafeBufferPointer { bridge.feed($0) }
    offset = end
}
DispatchQueue.main.asyncAfter(deadline: .now() + 60) { print("timeout"); exit(2) }
RunLoop.main.run()
