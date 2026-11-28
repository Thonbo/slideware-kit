import { BRAND } from '@deck/brand'
interface HeaderProps {
  label: string
  heading: string
  /** `heading` (140px, default) for title slides; `subheading` (88px) for slides that carry a diagram */
  size?: 'heading' | 'subheading'
  logo?: boolean
  /** Heading colour; defaults to the primary text colour */
  headingColor?: string
}

/**
 * Header — top label + heading combo.
 *
 * The main first top component for text-heavy slides.
 * All elements HUG content — text grows freely until manually broken.
 * The label row uses FILL (stretches to parent/heading width).
 * The accent rule (line) fills remaining space after the label text.
 */
export function Header({ label, heading, size = 'heading', logo = false, headingColor }: HeaderProps) {
  return (
    <div className="flex flex-col gap-[24px] items-start shrink-0">
      <div className="flex gap-[24px] items-center shrink-0 w-full">
        <p
          className="shrink-0 whitespace-nowrap uppercase"
          style={{
            fontFamily: 'var(--font-sans)',
            fontWeight: 'var(--font-bold)',
            fontSize: 'var(--text-label)',
            lineHeight: 'var(--leading-normal)',
            color: 'var(--color-accent-600)',
            letterSpacing: '3.36px',
          }}
        >
          {label}
        </p>
        <div
          className="flex-[1_0_0]"
          style={{
            height: 0,
            borderTop: 'none',
            backgroundImage: 'linear-gradient(to right, var(--color-accent-400) 10px, transparent 10px)',
            backgroundSize: '20px 3px',
            backgroundRepeat: 'repeat-x',
            backgroundPosition: 'center',
            paddingTop: '2px',
          }}
        />
        {logo && <span style={{ flexShrink: 0, fontFamily: 'var(--font-sans)', fontWeight: 700, fontSize: 24, color: 'var(--color-text-primary)' }}>{BRAND.wordmark}<span style={{ color: BRAND.wordmarkAccent }}>.</span></span>}
      </div>
      {heading && <h1
        className="shrink-0 whitespace-pre-line"
        style={{
          fontFamily: 'var(--font-display)',
          fontWeight: 'var(--font-medium)',
          fontSize: size === 'heading' ? 'var(--text-heading)' : 'var(--text-subheading)',
          lineHeight: size === 'heading' ? 'var(--leading-display)' : 'var(--leading-tight)',
          letterSpacing: 'var(--tracking-tight)',
          color: headingColor ?? 'var(--color-text-primary)',
        }}
      >
        {heading}
      </h1>}
    </div>
  )
}
