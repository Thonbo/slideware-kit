/**
 * SlideBackground — flat warm-neutral background color.
 *
 * Replaced the gradient blur orbs with the clean Figma slide background.
 */
export function SlideBackground() {
  return (
    <div
      aria-hidden="true"
      style={{
        position: 'absolute',
        inset: 0,
        pointerEvents: 'none',
        zIndex: 0,
        background: 'var(--color-neutral-100)',
      }}
    />
  )
}
