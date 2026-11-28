interface LabelTagProps {
  /** Tag text content */
  children: string
  /** Size variant */
  size?: 'big' | 'small'
}

/**
 * LabelTag — accent-colored pill label for annotating slides.
 *
 * Two sizes — both bold uppercase Montserrat:
 * - big: 28px, accent-700 bg, 14px radius
 * - small: 20px, accent-800 bg, full-round pill
 */
export function LabelTag({ children, size = 'big' }: LabelTagProps) {
  const isSmall = size === 'small'

  return (
    <div
      className="inline-flex items-center justify-center"
      style={{
        backgroundColor: isSmall
          ? 'var(--color-accent-800)'
          : 'var(--color-accent-700)',
        padding: isSmall
          ? 'var(--space-2) var(--space-4)'
          : 'var(--space-3) var(--space-4)',
        borderRadius: isSmall ? 'var(--radius-xl)' : 'var(--radius-lg)',
      }}
    >
      <span
        style={{
          fontFamily: 'var(--font-sans)',
          fontWeight: 'var(--font-bold)',
          fontSize: isSmall
            ? 'var(--text-label-sm)'
            : 'var(--text-label)',
          lineHeight: 'var(--leading-normal)',
          letterSpacing: isSmall ? '2.4px' : '3.36px',
          color: 'white',
          whiteSpace: 'nowrap',
          textTransform: 'uppercase',
        }}
      >
        {children}
      </span>
    </div>
  )
}
