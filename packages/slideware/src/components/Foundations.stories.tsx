import type { Meta, StoryObj } from '@storybook/react-vite'
import { Cable } from 'lucide-react'

const meta = {
  title: 'Foundation/Reference',
  parameters: { card: false, layout: 'padded' },
} satisfies Meta

export default meta

// ─── Colors ──────────────────────────────────────────────────────────────────

function Swatch({ name, value }: { name: string; value: string }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4, width: 120 }}>
      <div style={{
        width: 120, height: 80, borderRadius: 8,
        background: value,
        border: '1px solid var(--color-border)',
      }} />
      <span style={{ fontFamily: 'var(--font-sans)', fontSize: 12, color: 'var(--color-text-secondary)' }}>{name}</span>
      <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--color-text-muted)' }}>{value}</span>
    </div>
  )
}

function ColorGroup({ title, colors }: { title: string; colors: { name: string; value: string }[] }) {
  return (
    <div style={{ marginBottom: 32 }}>
      <h3 style={{ fontFamily: 'var(--font-sans)', fontWeight: 600, fontSize: 18, color: 'var(--color-text-primary)', marginBottom: 12 }}>{title}</h3>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        {colors.map(c => <Swatch key={c.name} {...c} />)}
      </div>
    </div>
  )
}

export const Colors: StoryObj = {
  render: () => (
    <div>
      <h2 style={{ fontFamily: 'var(--font-sans)', fontWeight: 700, fontSize: 24, marginBottom: 24 }}>Colors</h2>
      <ColorGroup title="Gray" colors={[
        { name: 'gray-50', value: '#f9f9f9' },
        { name: 'gray-100', value: '#ebebeb' },
        { name: 'gray-200', value: '#d3d3d3' },
        { name: 'gray-400', value: '#9b9b9b' },
        { name: 'gray-600', value: '#5e5e5e' },
        { name: 'gray-800', value: '#2a2a2a' },
        { name: 'gray-900', value: '#171717' },
        { name: 'gray-950', value: '#0a0a0a' },
      ]} />
      <ColorGroup title="Accent" colors={[
        { name: 'accent-400', value: '#a78bfa' },
        { name: 'accent-600', value: '#7c3aed' },
        { name: 'accent-700', value: '#6329c4' },
        { name: 'accent-800', value: '#3f1587' },
      ]} />
      <ColorGroup title="Warm neutrals" colors={[
        { name: 'ghost', value: 'rgba(0,0,0,0.07)' },
        { name: 'bg', value: '#f8f8f7' },
        { name: 'highlight', value: '#efeeeb' },
        { name: 'outline', value: '#dedddd' },
      ]} />
      <ColorGroup title="Semantic" colors={[
        { name: 'surface', value: 'var(--color-surface)' },
        { name: 'surface-raised', value: 'var(--color-surface-raised)' },
        { name: 'text-primary', value: 'var(--color-text-primary)' },
        { name: 'text-secondary', value: 'var(--color-text-secondary)' },
        { name: 'text-muted', value: 'var(--color-text-muted)' },
        { name: 'emphasis', value: 'var(--color-emphasis)' },
        { name: 'bg-accent-tint', value: 'var(--color-bg-accent-tint)' },
        { name: 'border', value: 'var(--color-border)' },
      ]} />
    </div>
  ),
}

// ─── Typography ──────────────────────────────────────────────────────────────

function TypeSample({ name, size, font, weight, leading }: { name: string; size: string; font: string; weight: number; leading: string }) {
  return (
    <div style={{ marginBottom: 32, borderBottom: '1px solid var(--color-border)', paddingBottom: 24 }}>
      <p style={{ fontFamily: 'var(--font-sans)', fontSize: 14, color: 'var(--color-text-muted)', marginBottom: 8 }}>
        {name} — {size} / {leading}
      </p>
      <p style={{ fontFamily: font, fontWeight: weight, fontSize: `var(${size})`, lineHeight: `var(${leading})`, color: 'var(--color-text-primary)' }}>
        The quick brown fox jumps over the lazy dog
      </p>
    </div>
  )
}

export const Typography: StoryObj = {
  render: () => (
    <div>
      <h2 style={{ fontFamily: 'var(--font-sans)', fontWeight: 700, fontSize: 24, marginBottom: 24 }}>Typography</h2>
      <TypeSample name="Heading" size="--text-heading" font="var(--font-display)" weight={500} leading="--leading-display" />
      <TypeSample name="Subheading" size="--text-subheading" font="var(--font-display)" weight={500} leading="--leading-tight" />
      <TypeSample name="Body" size="--text-body" font="var(--font-sans)" weight={400} leading="--leading-normal" />
      <TypeSample name="Label" size="--text-label" font="var(--font-sans)" weight={700} leading="--leading-normal" />
      <div style={{ marginBottom: 32 }}>
        <p style={{ fontFamily: 'var(--font-sans)', fontSize: 14, color: 'var(--color-text-muted)', marginBottom: 8 }}>
          Font stacks
        </p>
        <p style={{ fontFamily: 'var(--font-sans)', fontSize: 16, color: 'var(--color-text-secondary)' }}>
          <strong>Display:</strong> BentonModDispExCond, Georgia, serif<br />
          <strong>Sans:</strong> Montserrat, system-ui, sans-serif<br />
          <strong>Mono:</strong> JetBrains Mono, monospace
        </p>
      </div>
    </div>
  ),
}

// ─── Spacing ─────────────────────────────────────────────────────────────────

const spacingTokens = [
  { name: 'space-1', value: 4 },
  { name: 'space-2', value: 8 },
  { name: 'space-3', value: 12 },
  { name: 'space-4', value: 16 },
  { name: 'space-6', value: 24 },
  { name: 'space-8', value: 32 },
  { name: 'space-12', value: 48 },
  { name: 'space-16', value: 64 },
  { name: 'space-24', value: 96 },
]

export const Spacing: StoryObj = {
  render: () => (
    <div>
      <h2 style={{ fontFamily: 'var(--font-sans)', fontWeight: 700, fontSize: 24, marginBottom: 24 }}>Spacing</h2>
      {spacingTokens.map(s => (
        <div key={s.name} style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 8 }}>
          <span style={{ fontFamily: 'var(--font-sans)', fontSize: 14, color: 'var(--color-text-muted)', width: 120 }}>
            {s.name} — {s.value}px
          </span>
          <div style={{ width: s.value * 4, height: 20, borderRadius: 4, background: 'var(--color-accent-600)' }} />
        </div>
      ))}
    </div>
  ),
}

// ─── Radius ──────────────────────────────────────────────────────────────────

const radiusTokens = [
  { name: 'sm', value: 6 },
  { name: 'md', value: 12 },
  { name: 'lg', value: 20 },
  { name: 'xl', value: 32 },
]

export const Radius: StoryObj = {
  render: () => (
    <div>
      <h2 style={{ fontFamily: 'var(--font-sans)', fontWeight: 700, fontSize: 24, marginBottom: 24 }}>Radius</h2>
      <div style={{ display: 'flex', gap: 24 }}>
        {radiusTokens.map(r => (
          <div key={r.name} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
            <div style={{
              width: 100, height: 100,
              borderRadius: r.value,
              border: '2px solid var(--color-accent-600)',
              background: 'var(--color-surface-raised)',
            }} />
            <span style={{ fontFamily: 'var(--font-sans)', fontSize: 14, color: 'var(--color-text-muted)' }}>
              {r.name} — {r.value}px
            </span>
          </div>
        ))}
      </div>
    </div>
  ),
}

// ─── Elevation ───────────────────────────────────────────────────────────────

export const Elevation: StoryObj = {
  render: () => (
    <div>
      <h2 style={{ fontFamily: 'var(--font-sans)', fontWeight: 700, fontSize: 24, marginBottom: 24 }}>Elevation</h2>
      <div style={{ display: 'flex', gap: 48 }}>
        {[
          { name: 'shadow/card', shadow: 'var(--shadow-card)', desc: 'y:4 blur:32 α:40%' },
          { name: 'shadow/active', shadow: 'var(--shadow-active)', desc: 'y:24 blur:80 α:60%' },
        ].map(s => (
          <div key={s.name} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
            <div style={{
              width: 200, height: 140, borderRadius: 16,
              background: '#fff',
              boxShadow: s.shadow,
            }} />
            <span style={{ fontFamily: 'var(--font-sans)', fontSize: 14, color: 'var(--color-text-muted)' }}>
              {s.name}
            </span>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--color-text-muted)' }}>
              {s.desc}
            </span>
          </div>
        ))}
      </div>
    </div>
  ),
}

// ─── Ghost Icons ────────────────────────────────────────────────────────────

export const GhostIcons: StoryObj = {
  render: () => (
    <div>
      <h2 style={{ fontFamily: 'var(--font-sans)', fontWeight: 700, fontSize: 24, marginBottom: 8 }}>Ghost Icons</h2>
      <p style={{ fontFamily: 'var(--font-sans)', fontSize: 14, color: 'var(--color-text-muted)', marginBottom: 24 }}>
        Any Lucide icon at ghost spec. One example shown — the rest are just different icons from the library.
      </p>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
        <div style={{
          width: 240,
          height: 240,
          borderRadius: 16,
          background: 'var(--color-surface)',
          border: '1px solid var(--color-border)',
          overflow: 'hidden',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}>
          <Cable
            size={200}
            strokeWidth={2}
            style={{ color: 'var(--color-icon-ghost)', opacity: 0.4 }}
          />
        </div>
        <span style={{ fontFamily: 'var(--font-mono)', fontSize: 13, color: 'var(--color-text-secondary)' }}>
          Cable (example)
        </span>
      </div>
      <div style={{ marginTop: 32, padding: 20, borderRadius: 12, background: 'var(--color-surface-raised)', border: '1px solid var(--color-border)' }}>
        <h3 style={{ fontFamily: 'var(--font-sans)', fontWeight: 600, fontSize: 16, color: 'var(--color-text-primary)', marginBottom: 12 }}>Spec</h3>
        <table style={{ fontFamily: 'var(--font-sans)', fontSize: 14, color: 'var(--color-text-secondary)', borderCollapse: 'collapse' }}>
          <tbody>
            {[
              ['Size', '480 × 480px'],
              ['Style', 'Outlined (Lucide default)'],
              ['Stroke', '40px centered (strokeWidth 2 at 24→480 scale)'],
              ['Color', 'neutral-200 via --color-icon-ghost'],
              ['Opacity', '0.4'],
              ['Position', 'Bottom-right, 32px margin from slide edges'],
              ['Z-order', 'Bottom of the display stack (behind all content)'],
            ].map(([label, value]) => (
              <tr key={label}>
                <td style={{ padding: '4px 16px 4px 0', fontWeight: 600, whiteSpace: 'nowrap' }}>{label}</td>
                <td style={{ padding: '4px 0' }}>{value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  ),
}
