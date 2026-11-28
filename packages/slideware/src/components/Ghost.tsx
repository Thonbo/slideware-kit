interface GhostProps {
  number: number | string
}

/**
 * Ghost — large background number with decorative ellipses.
 *
 * 798x969 frame. Number centered on three concentric tilted ellipses.
 * Two concentric ellipses in neutral tones (outer accent ellipse removed).
 * Font style/weight switch between themes via CSS vars.
 * Default: BentonModDisp italic 900. Dark Orange: Barlow Condensed normal 900.
 */
export function Ghost({ number }: GhostProps) {
  return (
    <div
      className="absolute pointer-events-none"
      style={{ width: 798, height: 969, left: -284, top: -362 }}
    >
      {/* Ghost number — centered on ellipses */}
      <div
        className="absolute inset-0 flex items-center justify-center text-center"
        style={{
          fontFamily: 'var(--font-ghost)',
          fontStyle: 'var(--font-ghost-style)',
          fontWeight: 'var(--font-ghost-weight)',
          fontSize: 450,
          lineHeight: 0.9,
          letterSpacing: '-9px',
          color: 'var(--color-ghost)',
          transform: 'translate(-24.38px, 2.38px)',
        }}
      >
        {number}
      </div>

      {/* Inner ellipse — ~444x572, tilted 16.35° */}
      <svg
        className="absolute pointer-events-none top-[20.75%] left-[19.08%] w-[55.73%] h-[59%] rotate-[16.35deg]"
        viewBox="0 0 445 572"
        fill="none"
      >
        <ellipse
          cx="222.5"
          cy="286"
          rx="221"
          ry="285"
          stroke="var(--color-neutral-200)"
          strokeWidth="1.5"
        />
      </svg>

      {/* Middle ellipse — ~743x954, tilted 16.35°, 50% opacity (fades out) */}
      <svg
        className="absolute pointer-events-none top-[1.02%] left-[0.43%] w-[93.03%] h-[98.45%] rotate-[16.35deg]"
        viewBox="0 0 743 954"
        fill="none"
      >
        <ellipse
          cx="371.5"
          cy="477"
          rx="370"
          ry="476"
          stroke="var(--color-neutral-200)"
          strokeWidth="1"
          opacity="0.75"
        />
      </svg>

    </div>
  )
}
