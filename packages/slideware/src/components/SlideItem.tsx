import { Header } from './Header'
import { Statement } from './Statement'
import { Ghost } from './Ghost'

interface SlideItemProps {
  /** Top label text (e.g. "EVENT NAME", "SECTION") */
  label: string
  /** Main heading text */
  heading: string
  /** Bottom statement label (e.g. "BY", "WHY", "REMEMBER") — omit for label-less statements */
  statementLabel?: string
  /** Bottom statement body text */
  statementText: React.ReactNode
  /** Optional ghost number — renders large background number with ellipses */
  ghostNumber?: number | string
}

/**
 * SlideItem — main slide headline and sub tag.
 *
 * Composes Header + Statement with an optional Ghost background number.
 * Ghost renders behind content via z-index layering.
 */
export function SlideItem({
  label,
  heading,
  statementLabel,
  statementText,
  ghostNumber,
}: SlideItemProps) {
  return (
    <div
      className="relative flex flex-col items-start shrink-0"
      style={{ gap: 25, paddingLeft: 114 }}
    >
      {ghostNumber != null && (
        <div className="absolute inset-0 z-0 overflow-visible">
          <Ghost number={ghostNumber} />
        </div>
      )}
      <div className="relative z-[1]">
        <Header label={label} heading={heading} />
      </div>
      <div className="relative z-[1]">
        <Statement label={statementLabel} text={statementText} />
      </div>
    </div>
  )
}
