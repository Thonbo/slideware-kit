import { defineConfig, type UserConfig } from 'vite'
import react from '@vitejs/plugin-react'
import mdx from '@mdx-js/rollup'
import tailwindcss from '@tailwindcss/vite'
import { resolve, dirname, basename } from 'node:path'
import { existsSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const PKG = resolve(HERE, 'src')

/**
 * slidewareConfig — the shared Vite setup for every deck.
 *
 * Engine and design system resolve into this package; slides, registry, notes,
 * brand and i18n resolve into the deck. Set DECK_BASE=/<deck>/ when the deck is
 * served from a sub-path (scripts/build-site.mjs does it). `.env` is read from the repo root.
 */
export function slidewareConfig(deckDir: string, extra: UserConfig = {}): UserConfig {
  const src = resolve(deckDir, 'src')
  // Per-deck component overrides: src/overrides/<Name>.tsx replaces @components/<Name>
  // for this deck only (e.g. a client logo). Listed first so they win over the package.
  const overridesDir = resolve(src, 'overrides')
  const overrides = existsSync(overridesDir)
    ? readdirSync(overridesDir)
        .filter(f => /\.(tsx?|jsx?)$/.test(f))
        .map(f => ({ find: `@components/${basename(f).replace(/\.(tsx?|jsx?)$/, '')}`, replacement: resolve(overridesDir, f) }))
    : []
  const { plugins: extraPlugins = [], ...rest } = extra
  return defineConfig({
    base: process.env.DECK_BASE ?? '/',
    envDir: resolve(HERE, '../..'),
    plugins: [
      { enforce: 'pre', ...mdx({ providerImportSource: '@mdx-js/react' }), include: /src\/slides\/.+\.mdx$/ },
      react(),
      tailwindcss(),
      ...extraPlugins,
    ],
    resolve: {
      alias: [
        ...overrides,
        ...Object.entries({
        '@engine': resolve(PKG, 'engine'),
        '@components': resolve(PKG, 'components'),
        '@styles': resolve(PKG, 'styles'),
        '@design-system': resolve(PKG, 'design-system'),
        '@presentation': resolve(src, 'presentation'),
        '@slides': resolve(src, 'slides'),
        '@deck': src,
        }).map(([find, replacement]) => ({ find, replacement })),
      ],
      // one React/GSAP for package + deck
      dedupe: ['react', 'react-dom', 'gsap', 'motion'],
    },
    server: { port: 5199, host: true },
    build: { outDir: 'dist', assetsInlineLimit: 0 },
    ...rest,
  })
}
