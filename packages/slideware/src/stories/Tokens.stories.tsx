import type { Meta, StoryObj } from '@storybook/react-vite'

/**
 * Foundations: the tokens every slide is built from. Switch the theme in the toolbar
 * (paintbrush) and every swatch, size and font below follows: that is the whole
 * "bring your own design system" idea. Slides use these variables only, never raw values.
 */
const meta: Meta = { title: 'Foundation/Theme tokens', parameters: { layout: 'fullscreen' } }
export default meta

const label = { fontFamily: 'var(--font-mono)', fontSize: 'var(--text-label)', color: 'var(--color-text-secondary)' } as const
const h = { fontFamily: 'var(--font-display)', fontSize: 'var(--text-subheading)', color: 'var(--color-text-primary)', margin: '0 0 48px', lineHeight: 1 } as const

const COLORS = [
  'surface', 'surface-raised', 'surface-muted', 'border', 'border-subtle',
  'text-primary', 'text-secondary', 'text-muted', 'emphasis', 'emphasis-strong',
  'accent-400', 'accent-600', 'accent-700', 'accent-800', 'neutral-100', 'neutral-200', 'neutral-300',
]
export const Colours: StoryObj = {
  render: () => (
    <div>
      <h2 style={h}>Colour</h2>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 32 }}>
        {COLORS.map(c => (
          <div key={c} style={{ display: 'grid', gap: 12 }}>
            <div style={{ height: 140, borderRadius: 'var(--radius-lg)', background: `var(--color-${c})`, border: '2px solid var(--color-border-subtle)' }} />
            <div style={label}>{c}</div>
          </div>
        ))}
      </div>
    </div>
  ),
}

const SIZES: [string, string][] = [['heading', '140 · hero titles'], ['subheading', '88 · headlines'], ['body', '40 · body'], ['label', '28 · labels, the floor']]
export const Type: StoryObj = {
  render: () => (
    <div>
      <h2 style={h}>Four sizes, nothing below 28 px</h2>
      <div style={{ display: 'grid', gap: 40 }}>
        {SIZES.map(([t, note]) => (
          <div key={t} style={{ display: 'grid', gridTemplateColumns: '360px 1fr', alignItems: 'baseline', gap: 40 }}>
            <div style={label}>--text-{t}<br />{note}</div>
            <div style={{ fontFamily: t === 'heading' || t === 'subheading' ? 'var(--font-display)' : 'var(--font-sans)', fontSize: `var(--text-${t})`, color: 'var(--color-text-primary)', lineHeight: 1.05 }}>One idea per slide</div>
          </div>
        ))}
      </div>
    </div>
  ),
}

const SPACES = ['1', '2', '3', '4', '6', '8', '12', '16', '24']
const RADII = ['sm', 'md', 'lg', 'xl']
export const SpaceAndRadius: StoryObj = {
  name: 'Space and radius',
  render: () => (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 96 }}>
      <div>
        <h2 style={h}>Space</h2>
        <div style={{ display: 'grid', gap: 20 }}>
          {SPACES.map(s => (
            <div key={s} style={{ display: 'flex', alignItems: 'center', gap: 24 }}>
              <div style={{ ...label, width: 180 }}>--space-{s}</div>
              <div style={{ height: 28, width: `var(--space-${s})`, background: 'var(--color-emphasis)', borderRadius: 4 }} />
            </div>
          ))}
        </div>
      </div>
      <div>
        <h2 style={h}>Radius</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 32 }}>
          {RADII.map(r => (
            <div key={r} style={{ display: 'grid', gap: 12 }}>
              <div style={{ height: 160, background: 'var(--color-surface-raised)', border: '2px solid var(--color-border)', borderRadius: `var(--radius-${r})` }} />
              <div style={label}>--radius-{r}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  ),
}
