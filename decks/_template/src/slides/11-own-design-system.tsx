import { Header } from '@components/Header'
import { LabelTag } from '@components/LabelTag'
import { Logo } from '@components/Logo'
import { useTheme } from '../lib/useTheme'

/**
 * Pattern: BRING YOUR OWN DESIGN SYSTEM. A theme is a class on <html> that
 * overrides semantic tokens (surface, text, emphasis, accent). Nothing here is
 * hard-coded, so pressing "Next Theme" (BRAND.themeSwitcher) repaints the slide live.
 * Add a theme: CSS class in tokens.css + an entry in presentation/theme-registry.ts.
 */
const SWATCHES = [
  ['--color-surface', 'surface'],
  ['--color-surface-raised', 'surface-raised'],
  ['--color-text-primary', 'text-primary'],
  ['--color-emphasis', 'emphasis'],
  ['--color-accent-400', 'accent-400'],
  ['--color-border', 'border'],
] as const

export default function OwnDesignSystemSlide() {
  const theme = useTheme()
  return (
    <div style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 80, width: '100%', height: '100%', padding: 120 }}>
      <div style={{ width: 800, flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 40, alignItems: 'flex-start' }}>
        <Header label="Design system" heading={'Bring your own\nlook'} size="subheading" />
        <p style={{ margin: 0, fontFamily: 'var(--font-sans)', fontSize: 'var(--text-body)', lineHeight: 'var(--leading-normal)', color: 'var(--color-text-secondary)' }}>
          Press Next Theme in the bar. Every colour, typeface and radius is a token.
        </p>
        <LabelTag>{`Now: ${theme.label}`}</LabelTag>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 360px)', gap: '32px 24px' }}>
        {SWATCHES.map(([v, name]) => (
          <div key={v} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ height: 120, borderRadius: 'var(--radius-md)', background: `var(${v})`, border: '1px solid var(--color-border)' }} />
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--text-label)', color: 'var(--color-text-secondary)' }}>{name}</div>
          </div>
        ))}
      </div>
      <Logo />
    </div>
  )
}
