import { Logo } from '@components/Logo'

/** Pattern: BIG NUMBER — one figure at hero size, a caption, a source line. */
export default function BigNumberSlide() {
  return (
    <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'flex-start', justifyContent: 'center', width: '100%', height: '100%', padding: 120, gap: 24 }}>
      <div style={{ fontFamily: 'var(--font-sans)', fontSize: 'var(--text-label)', color: 'var(--color-text-secondary)', letterSpacing: 'var(--tracking-wide)', textTransform: 'uppercase' }}>
        Label
      </div>
      <div style={{ fontFamily: 'var(--font-display)', fontSize: 360, lineHeight: 'var(--leading-display)', color: 'var(--color-emphasis)' }}>
        42%
      </div>
      <div style={{ fontFamily: 'var(--font-sans)', fontSize: 'var(--text-body)', maxWidth: 1100, color: 'var(--color-text-primary)' }}>
        What the number means, in one sentence.
      </div>
      <div style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--text-label-sm)', color: 'var(--color-text-muted)' }}>
        Source, year
      </div>
      <Logo />
    </div>
  )
}
