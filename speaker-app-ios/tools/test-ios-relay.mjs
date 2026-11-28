#!/usr/bin/env node
/**
 * test-ios-relay [slug] — the iOS app's phone link against a real deck.
 *
 * Compiles the app's own RelayClient.swift (+ Config, Model) for macOS as
 * tools/relay-harness, opens the built deck from site/public in headless Chrome,
 * presses Q, hands the pairing code to the harness, and checks what happens on
 * stage: pairing, notes, clicks, rapid clicks (no doubles), goto, a deck reload,
 * a phone socket that dies silently, and a deck that stops delivering.
 *
 *   node scripts/build-site.mjs && node speaker-app-ios/tools/test-ios-relay.mjs ux-nordic
 *
 * Needs macOS with Swift (Command Line Tools are enough) and Chrome.
 */
import { chromium } from 'playwright-core'
import { spawn, execFileSync } from 'node:child_process'
import { createInterface } from 'node:readline'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { tmpdir } from 'node:os'

const HERE = dirname(fileURLToPath(import.meta.url))
const APP = resolve(HERE, '..')
const ROOT = resolve(APP, '..')
const PORT = 8098
const slug = process.argv[2] ?? 'ux-nordic'
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function until(what, fn, ms = 20000) {
  const t0 = Date.now()
  while (Date.now() - t0 < ms) { if (await fn()) return Date.now() - t0; await sleep(200) }
  throw new Error(`timed out: ${what}`)
}

// ─── Build the harness from the app's sources ────────────────────────────────
const bin = process.env.HARNESS ?? join(tmpdir(), 'slideware-relay-harness')
if (!process.env.HARNESS) {
  console.log('▸ compiling RelayClient.swift for macOS…')
  execFileSync('swiftc', ['-swift-version', '5', '-O',
    ...['Config', 'Model', 'RelayClient'].map(f => join(APP, 'SlidewareSpeaker', f + '.swift')),
    join(APP, 'tools/relay-harness/main.swift'), '-o', bin], { stdio: 'inherit' })
}

// ─── The phone ───────────────────────────────────────────────────────────────
const phone = { status: null, index: null, meta: null, states: 0, logs: [], links: [], errors: [] }
const proc = spawn(bin, [], { stdio: ['pipe', 'pipe', 'inherit'] })
createInterface({ input: proc.stdout }).on('line', line => {
  let m; try { m = JSON.parse(line) } catch { return }
  if (m.ev === 'status') phone.status = m.status
  if (m.ev === 'state') { phone.index = m.index; phone.states++ }
  if (m.ev === 'meta') phone.meta = m
  if (m.ev === 'link') phone.links.push(m)
  if (m.ev === 'error') phone.errors.push(m.msg)
  if (m.ev === 'log') { phone.logs.push(m.msg); if (process.env.TRACE) console.log('      ·', m.msg) }
})
const say = s => proc.stdin.write(s + '\n')

// ─── The deck ────────────────────────────────────────────────────────────────
const server = spawn('node', [join(ROOT, 'scripts/serve-site.mjs'), String(PORT)], { stdio: 'ignore' })
await sleep(600)
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 } })
// Remember the page's sockets, so a test can make the deck deaf (it stops delivering).
await ctx.addInitScript(() => {
  const W = window.WebSocket
  window.__sockets = []
  window.__deaf = new Set()
  window.WebSocket = class extends W {
    constructor(...a) {
      super(...a); window.__sockets.push(this)
      this.addEventListener('message', e => { try { const m = JSON.parse(e.data); const q = m.payload?.payload; if (q?.kind === 'command') console.log(`[deck in] ${Date.now() % 100000} ${q.id} ${JSON.stringify(q.command)}`) } catch {} })
      const send = this.send.bind(this)
      this.send = d => { if (window.__deaf.has(this) && String(d).includes('"broadcast"')) return; return send(d) }
    }
  }
})
const page = await ctx.newPage()
if (process.env.DECKTRACE) page.on('console', m => { if (m.text().startsWith('[deck')) console.log('      ' + m.text()) })
const deckIndex = () => page.evaluate(() => {
  const k = Object.keys(localStorage).find(k => k.endsWith(':state'))
  try { return JSON.parse(localStorage[k]).displayIndex } catch { return null }
})
const pairCode = () => page.evaluate(() => {
  const k = Object.keys(sessionStorage).find(k => k.endsWith(':pair'))
  return k ? sessionStorage[k] : null
})

let failures = 0
async function step(name, fn) {
  const t0 = Date.now()
  try { const note = await fn(); console.log(`  ✓ ${name} (${((Date.now() - t0) / 1000).toFixed(1)} s)${note ? ' — ' + note : ''}`) }
  catch (e) { failures++; console.log(`  ✗ ${name}: ${e.message}`); console.log(phone.logs.slice(-15).map(l => '      ' + l).join('\n')) }
}
const synced = () => until('phone shows the deck slide', async () => phone.index === (await deckIndex()))

try {
  console.log(`▸ ${slug}`)
  await page.goto(`http://localhost:${PORT}/${slug}/`, { waitUntil: 'networkidle' })
  await sleep(1200)
  await page.keyboard.press('q')
  let code
  await step('deck shows a pairing code', async () => { await until('code', async () => (code = await pairCode())); return code })
  say('forget-backend')
  say(`pair ${code}`)

  await step('phone pairs and gets state + notes', async () => {
    await until('connected', () => phone.status === 'connected')
    await until('meta', () => phone.meta)
    await synced()
    return `${phone.meta.slides} slides, "${phone.meta.title}"`
  })

  await step('next / prev from the phone move the deck', async () => {
    const at = await deckIndex()
    say('next'); await until('deck +1', async () => (await deckIndex()) === at + 1); await synced()
    say('prev'); await until('deck back', async () => (await deckIndex()) === at); await synced()
  })

  await step('five rapid clicks land exactly five times', async () => {
    say('goto 0'); await until('at 0', async () => (await deckIndex()) === 0)
    // The deck engine snaps back to a goto target if clicks follow it within ~1 s
    // (seen with every phone, Android included), so let the goto settle first.
    await sleep(1500)
    for (let i = 0; i < 5; i++) { say('next'); await sleep(60) }
    await until('at 5', async () => (await deckIndex()) === 5)
    await sleep(2500) // any resend would land by now
    const i = await deckIndex(); if (i !== 5) throw new Error(`deck at ${i}`)
    await synced()
  })

  await step('goto from the slide list', async () => {
    say('goto 2'); await until('at 2', async () => (await deckIndex()) === 2); await synced()
  })

  await step('deck reloads: phone keeps working', async () => {
    await page.reload({ waitUntil: 'networkidle' })
    await until('code survives reload', async () => (await pairCode()) === code)
    await synced()
    say('next'); await until('at 3', async () => (await deckIndex()) === 3); await synced()
  })

  await step('phone socket dies silently: phone rejoins, clicks land again', async () => {
    const before = phone.logs.length
    say('kill')
    await sleep(300)
    // Sent into the dead socket: resent after the rejoin if that is inside CLICK_TTL
    // (5 s), dropped otherwise, never played late. Either is correct.
    say('next')
    await until('phone notices and rejoins', () => phone.logs.slice(before).some(l => /not acknowledged|rejoin/.test(l)), 12000)
    await until('joined again', () => phone.status === 'connected' && phone.logs.slice(before).some(l => /^joined/.test(l)), 12000)
    await sleep(1500)
    const late = await deckIndex()
    say('next'); await until('next lands', async () => (await deckIndex()) === late + 1, 8000); await synced()
    return late === 4 ? 'the click from the dead socket was resent and landed' : 'the click from the dead socket expired (older than 5 s), as designed'
  })

  await step('deck stops delivering: the link recovers, clicks land', async () => {
    await page.evaluate(() => window.__sockets.forEach(s => window.__deaf.add(s)))
    const before = phone.logs.length
    await sleep(9000) // longer than ACK_MS and the deck's own self-echo probe
    await page.evaluate(() => window.__deaf.clear())
    const who = phone.logs.slice(before).some(l => /not acknowledged|rejoin/.test(l)) ? 'phone rejoined' : 'deck rejoined on its own'
    await until('connected', () => phone.status === 'connected', 20000)
    const at = await deckIndex()
    say('prev'); await until('prev lands', async () => (await deckIndex()) === at - 1, 12000); await synced()
    return who
  })

  await step('leave: phone drops the room', async () => {
    say('leave'); await until('idle', () => phone.status === 'idle')
  })

  // The pairing links the QR viewfinder and the URL scheme hand to the same handler.
  const roomSrc = (await import('node:fs')).readFileSync(join(ROOT, 'packages/slideware/src/engine/pair-room.ts'), 'utf8')
  const U = roomSrc.match(/PAIR_SUPABASE_URL\s*=\s*'([^']*)'/)?.[1] || undefined
  const K = roomSrc.match(/PAIR_SUPABASE_KEY\s*=\s*'([^']*)'/)?.[1] || undefined
  const backendUrl = U ?? process.env.SUPABASE_URL, backendKey = K ?? process.env.SUPABASE_KEY

  await step('links: all three shapes parse, others are refused', async () => {
    const before = phone.links.length
    say(`link https://slides.example.com/pair/?c=${code.toLowerCase()}`); await sleep(150); say('leave')
    say(`link slideware://pair?c=${code}`); await sleep(150); say('leave')
    say('link https://example.com/pair/?c=ABCDEF')
    say('link slideware://pair?c=AB')
    await until('four answers', () => phone.links.length - before >= 4, 3000)
    const got = phone.links.slice(before).map(l => l.code || '-').join(' ')
    if (got !== `${code} ${code} - -`) throw new Error(got)
    await until('idle', () => phone.status === 'idle')
  })

  await step('link with a broken backend is saved, and typed pairing then uses it', async () => {
    say(`link slideware://pair?c=${code}&u=https://nope.invalid&k=x`)
    await until('cannot connect', () => phone.logs.some(l => /failure/.test(l)), 15000)
    say('leave'); await until('idle', () => phone.status === 'idle')
    phone.logs.length = 0
    say(`pair ${code}`)
    await until('typed pair also goes to the saved (broken) backend', () => phone.logs.some(l => /failure/.test(l)), 15000)
    say('leave'); await until('idle', () => phone.status === 'idle')
  })

  await step('link with the real backend in u & k pairs, and it sticks', async () => {
    if (!backendUrl) return 'skipped: no backend values'
    say(`link slideware://pair?c=${code}&u=${encodeURIComponent(backendUrl)}&k=${encodeURIComponent(backendKey)}`)
    await until('connected', () => phone.status === 'connected', 20000); await synced()
    const at = await deckIndex(); say('next'); await until('next lands', async () => (await deckIndex()) === at + 1); await synced()
    say('leave'); await until('idle', () => phone.status === 'idle')
    say(`pair ${code}`); await until('typed pair works on the saved backend', () => phone.status === 'connected', 20000)
    say('leave'); say('forget-backend')
  })
} finally {
  say('quit')
  await browser.close()
  server.kill()
  console.log(failures ? `\n${failures} failed` : '\nall passed')
  process.exit(failures ? 1 : 0)
}
