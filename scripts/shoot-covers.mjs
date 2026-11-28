#!/usr/bin/env node
/**
 * shoot-covers <base-url> [slug ...]
 *
 * Screenshots each deck's cover (slide 0) at 1600x1000 — the 16:10 shape of the
 * index cards — into decks/<slug>/cover.jpg.
 * Uses the installed Google Chrome (headless), so no browser download.
 *
 *   node scripts/build-site.mjs --skip-build
 *   (cd site/public && python3 -m http.server 8091) &
 *   node scripts/shoot-covers.mjs http://localhost:8091
 */
import { chromium } from 'playwright-core'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const [base, ...only] = process.argv.slice(2)
if (!base) { console.error('usage: shoot-covers <base-url> [slug ...]'); process.exit(1) }

const targets = []
for (const n of readdirSync(join(ROOT, 'decks'))) {
  const d = join(ROOT, 'decks', n)
  if (n.startsWith('_') || !existsSync(join(d, 'package.json'))) continue
  const meta = existsSync(join(d, 'deck.json')) ? JSON.parse(readFileSync(join(d, 'deck.json'), 'utf8')) : {}
  for (const v of meta.variants ?? [{ slug: n }]) targets.push([v.slug, join(d, meta.variants ? `cover-${v.slug}.jpg` : 'cover.jpg')])
}
const owned = new Set(targets.map(t => t[0]))
for (const n of readdirSync(join(ROOT, 'archive'))) if (existsSync(join(ROOT, 'archive', n, 'deck.json')) && !owned.has(n)) targets.push([n, join(ROOT, 'archive', n, 'cover.jpg')])

const browser = await chromium.launch({ channel: 'chrome', headless: true })
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1 })
for (const [slug, out] of targets) {
  if (only.length && !only.includes(slug)) continue
  await page.goto(`${base.replace(/\/$/, '')}/${slug}/`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(2500) // fonts + entrance animation
  // Hide the deck chrome (nav pill, counter, fullscreen button) — it is fixed-position UI, not slide.
  await page.addStyleTag({ content: 'nav, [class*="controller" i], [class*="Controller"], [aria-label*="slide" i] button, button { visibility: hidden !important; }' })
  await page.screenshot({ path: out, type: 'jpeg', quality: 84 })
  console.log(`✓ ${slug} → ${out.replace(ROOT + '/', '')}`)
}
await browser.close()
