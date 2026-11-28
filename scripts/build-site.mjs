#!/usr/bin/env node
/**
 * build-site — every deck in decks/ into one static site in site/public/:
 *
 *   site/public/
 *     index.html        a plain list of the decks (edit the template below to taste)
 *     <slug>/           each deck, built with base /<slug>/   (slug = folder name, or deck.json "slug")
 *     pair/             fallback page for the phone's pairing link
 *     _redirects        SPA routes /<slug>/notes and /<slug>/export (Netlify / Cloudflare Pages syntax)
 *
 * Folders starting with "_" (the template) are skipped. Deploy site/public/ to any static host.
 * deck.json may list "variants": [{ "slug", "mode" }] to publish several cuts of one deck (Vite --mode).
 *
 * Flags: --skip-build  reuse decks/<name>/dist from the last build
 */
import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const WIN = process.platform === 'win32' // npx is npx.cmd on Windows, which Node only runs through a shell
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const PUB = join(ROOT, 'site/public')
const skipBuild = process.argv.includes('--skip-build')

rmSync(join(ROOT, 'site'), { recursive: true, force: true })
mkdirSync(PUB, { recursive: true })

const decks = []
for (const name of readdirSync(join(ROOT, 'decks'))) {
  const dir = join(ROOT, 'decks', name)
  if (name.startsWith('_') || !existsSync(join(dir, 'package.json'))) continue
  const brand = readFileSync(join(dir, 'src/brand.ts'), 'utf8')
  const pick = k => brand.match(new RegExp(`${k}: '([^']*)'`))?.[1]
  const meta = existsSync(join(dir, 'deck.json')) ? JSON.parse(readFileSync(join(dir, 'deck.json'), 'utf8')) : {}
  const { variants, ...base } = meta
  const cuts = variants?.length ? variants : [{ slug: base.slug ?? name, mode: 'production' }]
  for (const cut of cuts) {
    const info = { ...base, ...cut }
    const out = join(dir, cuts.length > 1 ? `dist-${info.slug}` : 'dist')
    if (!skipBuild) {
      console.log(`▸ building ${name}${cuts.length > 1 ? ` (${info.slug}, mode ${info.mode})` : ''}`)
      execFileSync('npx', ['tsc', '-b'], { cwd: dir, stdio: 'inherit', shell: WIN })
      execFileSync('npx', ['vite', 'build', '--mode', info.mode ?? 'production', '--outDir', out, '--emptyOutDir'], {
        cwd: dir, stdio: 'inherit', shell: WIN, env: { ...process.env, DECK_BASE: `/${info.slug}/` },
      })
    }
    cpSync(out, join(PUB, info.slug), { recursive: true })
    if (!info.unlisted) decks.push({ slug: info.slug, title: info.title ?? pick('title') ?? info.slug, event: info.event ?? pick('event') ?? '' })
  }
}

let redirects = ''
for (const d of decks) {
  for (const r of ['notes', 'export']) redirects += `/${d.slug}/${r}  /${d.slug}/index.html  200\n`
  redirects += `/${d.slug}  /${d.slug}/  301\n`
}
writeFileSync(join(PUB, '_redirects'), redirects)
cpSync(join(ROOT, 'site-src/pair'), join(PUB, 'pair'), { recursive: true })

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
writeFileSync(join(PUB, 'index.html'), `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Slides</title>
<style>body{font:18px/1.5 system-ui,sans-serif;max-width:40rem;margin:4rem auto;padding:0 1rem;background:#111;color:#eee}
a{color:inherit;display:block;padding:1rem 0;border-bottom:1px solid #333;text-decoration:none}small{color:#999;display:block}</style>
</head><body><h1>Slides</h1>
${decks.map(d => `<a href="/${esc(d.slug)}/">${esc(d.title)}<small>${esc(d.event)}</small></a>`).join('\n')}
</body></html>\n`)
console.log(`✓ site/public — ${decks.length} deck(s). Deploy that folder to any static host.`)
