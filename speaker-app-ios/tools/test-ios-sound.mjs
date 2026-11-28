#!/usr/bin/env node
/**
 * test-ios-sound — the iOS app's sound-pairing decoder without a microphone.
 *
 * Encodes `SLW:<CODE>` with ggwave exactly as the deck does (pair-sound.ts:
 * AUDIBLE_FAST and ULTRASOUND_FAST, volume 25, 10 ms fades), pads it with
 * quiet noise like a room, and feeds it through the app's own GGWaveBridge and
 * Resources/listen.html (tools/decoder-harness, compiled for macOS WebKit).
 * The microphone tap itself (AVAudioEngine) is only testable on a device.
 *
 *   node speaker-app-ios/tools/test-ios-sound.mjs
 */
import { execFileSync, spawnSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { tmpdir } from 'node:os'

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const require = createRequire(join(APP, '..', 'package.json'))
const factory = require('ggwave')
const gg = await factory()
const RATE = 48000

const bin = join(tmpdir(), 'slideware-decoder-harness')
console.log('▸ compiling GGWaveBridge for macOS…')
execFileSync('swiftc', ['-swift-version', '5', '-O', join(APP, 'SlidewareSpeaker/SoundDecoder.swift'),
  join(APP, 'tools/decoder-harness/main.swift'), '-o', bin], { stdio: 'inherit' })

function chirp(code, protocol) {
  const p = gg.getDefaultParameters(); p.sampleRateInp = RATE; p.sampleRateOut = RATE
  const inst = gg.init(p)
  const raw = gg.encode(inst, 'SLW:' + code, protocol, 25)
  const pcm = new Float32Array(new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4))
  const fade = Math.min(Math.floor(RATE * 0.01), pcm.length >> 2)
  for (let i = 0; i < fade; i++) { const g = i / fade; pcm[i] *= g; pcm[pcm.length - 1 - i] *= g }
  // 1 s of room noise either side, the chirp at 40 % (a laptop across the table).
  const pad = RATE, out = new Float32Array(pad * 2 + pcm.length)
  for (let i = 0; i < out.length; i++) out[i] = (Math.random() * 2 - 1) * 0.01
  for (let i = 0; i < pcm.length; i++) out[pad + i] += pcm[i] * 0.4
  return out
}

let failures = 0
for (const [name, proto] of [['audible', gg.ProtocolId.GGWAVE_PROTOCOL_AUDIBLE_FAST], ['silent (near-ultrasound)', gg.ProtocolId.GGWAVE_PROTOCOL_ULTRASOUND_FAST]]) {
  const code = 'K7QM2P'
  const file = join(tmpdir(), `slw-${proto}.f32`)
  const s = chirp(code, proto)
  writeFileSync(file, Buffer.from(s.buffer))
  const r = spawnSync(bin, [join(APP, 'SlidewareSpeaker/Resources/listen.html'), file, String(RATE)], { encoding: 'utf8', timeout: 70000 })
  const got = (r.stdout.match(/CODE (\w+)/) || [])[1]
  if (got === code) console.log(`  ✓ ${name}: decoded ${got} (${(s.length / RATE).toFixed(1)} s of audio)`)
  else { failures++; console.log(`  ✗ ${name}: ${r.stdout.trim().split('\n').pop() || r.stderr}`) }
}
console.log(failures ? `\n${failures} failed` : '\nall passed')
process.exit(failures ? 1 : 0)
