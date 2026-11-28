#!/usr/bin/env node
/**
 * serve-site [port] — serve site/public locally the way Netlify will:
 * applies the 200 rewrites and 301 redirects from site/public/_redirects.
 *
 *   node scripts/build-site.mjs --skip-build && node scripts/serve-site.mjs 8091
 */
import { createServer } from 'node:http'
import { existsSync, readFileSync, statSync, createReadStream } from 'node:fs'
import { extname, join, normalize, resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../site/public')
const port = Number(process.argv[2] ?? 8091)
const rules = readFileSync(join(ROOT, '_redirects'), 'utf8')
  .split('\n').map(l => l.trim().split(/\s+/)).filter(r => r.length >= 3)
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.mp4': 'video/mp4', '.ico': 'image/x-icon', '.txt': 'text/plain', '.pdf': 'application/pdf',
}

createServer((req, res) => {
  let path = decodeURIComponent(new URL(req.url, 'http://x').pathname)
  for (const [from, to, status] of rules) {
    if (path !== from) continue
    if (status === '301') { res.writeHead(301, { Location: to }); return res.end() }
    path = to
  }
  let file = normalize(join(ROOT, path))
  if (!file.startsWith(ROOT)) { res.writeHead(403); return res.end() }
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html')
  if (!existsSync(file)) { res.writeHead(404); return res.end('not found') }
  res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream' })
  createReadStream(file).pipe(res)
}).listen(port, () => console.log(`site/public on http://localhost:${port}`))
