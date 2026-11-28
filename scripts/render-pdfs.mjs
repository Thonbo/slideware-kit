#!/usr/bin/env node
/**
 * render-pdfs [slug ...] — a PDF of every deck in site/public, fully built.
 *
 * Run after build-site. Each deck gets site/public/<slug>/deck.pdf,
 * inside its own folder.
 *
 *   Slideware decks  /<slug>/export lists the slides; each one opens alone at 1920x1080
 *                    with ?preview=<id>, every build is played to the end (the same
 *                    in-slide navigation event the deck sends), then it is captured.
 *   Archived decks   no source: the live deck is stepped with → and the last frame
 *                    before each slide change is kept (its final built state).
 *
 * Renders are cached in .cache/pdf by a hash of the deck's built html, js and css, so
 * an unchanged deck is not rendered again.
 * Uses the installed Google Chrome (headless).
 */
import { chromium } from 'playwright-core'
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const PUB = join(ROOT, 'site/public')
const CACHE = join(ROOT, '.cache/pdf')
const PORT = 8097
const BASE = `http://localhost:${PORT}`
const W = 1920, H = 1080
const only = process.argv.slice(2)
const sleep = ms => new Promise(r => setTimeout(r, ms))
mkdirSync(CACHE, { recursive: true })

const slugs = readdirSync(PUB).filter(s => !s.startsWith('_') && !s.startsWith('.') && s !== 'pair' && existsSync(join(PUB, s, 'index.html')))
  .filter(s => !only.length || only.includes(s))

const server = spawn('node', [join(ROOT, 'scripts/serve-site.mjs'), String(PORT)], { stdio: 'ignore' })
await sleep(600)
const browser = await chromium.launch({ channel: 'chrome', headless: true })
let failed = false

try {
  for (const slug of slugs) {
    const out = join(PUB, slug, 'deck.pdf')
    const hash = deckHash(join(PUB, slug))
    const cached = join(CACHE, `${slug}-${hash}.pdf`)
    if (existsSync(cached)) { copyFileSync(cached, out); console.log(`· ${slug}: PDF unchanged (cached)`); continue }

    const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, reducedMotion: 'no-preference' })
    const page = await ctx.newPage()
    const t0 = Date.now()
    let shots
    try {
      // A Slideware deck answers /export with its slide index; an archived deck does not.
      await page.goto(`${BASE}/${slug}/export`, { waitUntil: 'networkidle' })
      await sleep(400)
      const ids = await page.$$eval('a[href^="?slide="]', as => as.map(a => a.querySelectorAll('span')[1]?.textContent?.trim()).filter(Boolean))
      shots = ids.length ? await renderSlideware(page, slug, ids) : await renderStepped(page, slug)
    } catch (e) {
      console.error(`✗ ${slug}: ${e.message}`); failed = true; await ctx.close(); continue
    }
    await ctx.close()
    if (process.env.PDF_DUMP) { // PDF_DUMP=<dir>: also write the frames as JPEGs, for checking
      mkdirSync(join(process.env.PDF_DUMP, slug), { recursive: true })
      shots.forEach((b, i) => writeFileSync(join(process.env.PDF_DUMP, slug, `${String(i + 1).padStart(2, '0')}.jpg`), b))
    }
    const pdf = await toPdf(shots)
    writeFileSync(cached, pdf)
    copyFileSync(cached, out)
    for (const f of readdirSync(CACHE)) if (f.startsWith(`${slug}-`) && join(CACHE, f) !== cached) rmSync(join(CACHE, f))
    console.log(`✓ ${slug}: ${shots.length} pages, ${(pdf.length / 1e6).toFixed(1)} MB, ${Math.round((Date.now() - t0) / 1000)} s`)
  }
} finally {
  await browser.close()
  server.kill()
}
if (failed) process.exit(1)

// The deck as built: index.html plus every script and stylesheet (archived decks are
// patched after their build, so index.html alone would miss a change). Not deck.pdf.
function deckHash(dir) {
  const h = createHash('sha1').update('v2')
  const walk = d => {
    for (const e of readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const p = join(d, e.name)
      if (e.isDirectory()) walk(p)
      else if (/\.(html|js|css)$/.test(e.name)) h.update(e.name).update(readFileSync(p))
    }
  }
  walk(dir)
  return h.digest('hex').slice(0, 12)
}

// ─── Slideware decks: one slide at a time, every build played ───────────────
async function renderSlideware(page, slug, ids) {
  const shots = []
  for (const id of ['cover', ...ids]) {
    await page.goto(`${BASE}/${slug}/?preview=${encodeURIComponent(id)}`, { waitUntil: 'networkidle' })
    await page.evaluate(() => document.fonts.ready)
    await sleep(1200) // entrance animations
    // Play builds: a slide consumes the event (preventDefault) while it has a build left,
    // including while one is still animating. Stop once it lets the event through.
    for (let i = 0, idle = 0; i < 60 && idle < 1; i++) {
      const consumed = await page.evaluate(() => {
        const e = new CustomEvent('deck:in-slide-navigation', { detail: { direction: 'next' }, cancelable: true })
        window.dispatchEvent(e)
        return e.defaultPrevented
      })
      if (!consumed) idle++
      await sleep(consumed ? 950 : 0)
    }
    await sleep(500)
    shots.push(await page.screenshot({ type: 'jpeg', quality: 86 }))
  }
  return shots
}

// ─── Archived decks: step the live deck, keep the last frame of each slide ──
async function renderStepped(page, slug) {
  await page.goto(`${BASE}/${slug}/`, { waitUntil: 'networkidle' })
  await page.evaluate(() => document.fonts.ready)
  await page.addStyleTag({ content: 'button, nav, [id^="slideware-"] { visibility: hidden !important }' })
  await sleep(2000)
  const state = () => page.evaluate(() => {
    const k = Object.keys(localStorage).find(k => k.endsWith(':state'))
    try { return k ? JSON.parse(localStorage[k]) : null } catch { return null }
  })
  const shots = []
  let shot = await page.screenshot({ type: 'jpeg', quality: 86 })
  let idx = (await state())?.displayIndex ?? 0
  let still = 0
  for (let i = 0; i < 400; i++) {
    await page.keyboard.press('ArrowRight')
    await sleep(1300)
    const s = await state()
    const now = s?.displayIndex ?? idx
    const moved = now !== idx
    if (moved) { shots.push(shot); idx = now; still = 0 }
    shot = await page.screenshot({ type: 'jpeg', quality: 86 })
    // On the last slide, three presses that move nothing: every build is done.
    if (!moved && s && now >= s.total - 1 && ++still >= 3) { shots.push(shot); return shots }
  }
  throw new Error('stepping did not reach the end')
}

// ─── Screenshots → one 16:9 PDF, a page per slide ───────────────────────────
async function toPdf(shots) {
  const ctx = await browser.newContext()
  const page = await ctx.newPage()
  const imgs = shots.map(b => `<img src="data:image/jpeg;base64,${b.toString('base64')}">`).join('')
  await page.setContent(`<!doctype html><style>@page{size:${W}px ${H}px;margin:0}*{margin:0}img{display:block;width:${W}px;height:${H}px;break-after:page}</style>${imgs}`, { waitUntil: 'load' })
  const pdf = await page.pdf({ width: `${W}px`, height: `${H}px`, printBackground: true })
  await ctx.close()
  return pdf
}
