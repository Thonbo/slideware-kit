interface StatementProps {
  label?: string
  text: React.ReactNode
}

/**
 * Statement — a small statement that a headline can be backed with.
 *
 * Inline accent label + body text.
 * Uses CSS baseline alignment so the label sits on the same baseline
 * as the first line of body text — even when body wraps to multiple lines.
 */
export function Statement({ label, text }: StatementProps) {
  return (
    <div className="flex gap-[65px] items-baseline w-fit">
      {label && (
        <p className="font-sans text-emphasis text-[length:var(--text-label)] font-[number:var(--font-bold)] leading-[var(--leading-normal)] tracking-[3.36px] whitespace-nowrap uppercase shrink-0">
          {label}
        </p>
      )}
      <p className="font-sans text-text-primary text-[length:var(--text-body)] font-[number:var(--font-regular)] leading-[var(--leading-normal)] whitespace-pre-line">
        {text}
      </p>
    </div>
  )
}
