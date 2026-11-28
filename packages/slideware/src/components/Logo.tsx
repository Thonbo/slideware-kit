import { BRAND } from '@deck/brand'

interface LogoProps {
  /** Wordmark colour. Defaults to primary text colour (dark on light slides). */
  color?: string
}

/**
 * Logo — wordmark anchored bottom-left of a slide, 40px from each edge.
 *
 * Placeholder: a live-text wordmark from `brand.ts`. To use a real logo, replace
 * the body with an inline SVG that keeps `fill="currentColor"` (no external
 * asset, no clipPath ids — duplicate ids break in the z-stacked card scene).
 * Every slide renders <Logo /> as the last child of its root.
 */
export function Logo({ color = 'var(--color-text-primary)' }: LogoProps) {
  return (
    <div
      aria-label={BRAND.wordmark}
      role="img"
      style={{
        position: 'absolute',
        left: 40,
        bottom: 40,
        pointerEvents: 'none',
        zIndex: 2,
        color,
        fontFamily: 'var(--font-sans)',
        fontWeight: 700,
        fontSize: 24,
        letterSpacing: '0.02em',
        lineHeight: 1,
      }}
    >
      {BRAND.wordmark}
      <span style={{ color: BRAND.wordmarkAccent }}>.</span>
    </div>
  )
}
