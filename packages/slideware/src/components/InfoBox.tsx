interface InfoBoxProps {
  /** Accent number shown on the left (e.g. "01") */
  number: string
  /** Body content — plain text or rich JSX */
  children: React.ReactNode
}

/**
 * InfoBox — a callout card with a numbered accent label.
 *
 * Used inside slides for supplementary info blocks.
 */
export function InfoBox({ number, children }: InfoBoxProps) {
  return (
    <div
      className="flex gap-[20px] items-start overflow-clip rounded-[12px]"
      style={{
        background: 'var(--color-neutral-200)',
        border: '1px solid var(--color-neutral-300)',
        padding: '20px 24px',
      }}
    >
      <p
        className="shrink-0 uppercase"
        style={{
          fontFamily: 'var(--font-sans)',
          fontWeight: 'var(--font-bold)',
          fontSize: 'var(--text-label)',
          lineHeight: 'var(--leading-normal)',
          letterSpacing: '3.36px',
          color: 'color-mix(in srgb, var(--color-emphasis) 40%, transparent)',
          width: 48,
        }}
      >
        {number}
      </p>
      <div
        style={{
          fontFamily: 'var(--font-sans)',
          fontWeight: 'var(--font-regular)',
          fontSize: 'var(--text-body)',
          lineHeight: 'var(--leading-normal)',
          color: 'var(--color-text-secondary)',
        }}
      >
        {children}
      </div>
    </div>
  )
}
