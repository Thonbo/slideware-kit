/**
 * asset — resolve a file in the deck's public/ folder against the deploy base.
 *
 * Decks are served from a sub-path (/<deck>/), so a
 * hard-coded '/img/x.jpg' breaks in production. Always write
 * `asset('img/x.jpg')` in slides and the registry. CSS url(/…) is rewritten by
 * Vite on its own.
 */
export function asset(path: string): string {
  const base = import.meta.env.BASE_URL || '/'
  return base.replace(/\/$/, '') + '/' + path.replace(/^\//, '')
}

/** Current route relative to the deploy base: '/', '/notes', '/export'. */
export function route(): string {
  const base = (import.meta.env.BASE_URL || '/').replace(/\/$/, '')
  let p = window.location.pathname
  if (base && p.startsWith(base)) p = p.slice(base.length)
  return p.replace(/\/+$/, '') || '/'
}
