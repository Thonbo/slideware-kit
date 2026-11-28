/**
 * GradientPanel — colorful gradient panel for the title slide right side.
 *
 * Positioned absolutely on the right, full height.
 * Diagonal left edge clip matching Figma's angled cut.
 * Warm orange → yellow-green → cyan gradient.
 */
export function GradientPanel() {
  return (
    <div
      style={{
        position: 'absolute',
        right: 0,
        top: 0,
        width: 729,
        height: '100%',
        borderRadius: '0 33px 33px 0',
        overflow: 'hidden',
        pointerEvents: 'none',
        clipPath: 'polygon(70% 0%, 100% 0%, 100% 100%, 25% 100%)',
      }}
    >
      {/* Multi-color gradient background */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: 'linear-gradient(165deg, #deb060 0%, #c8c858 18%, #88cca0 38%, #60c8b0 52%, #50bcd0 68%, #60b0e0 88%)',
        }}
      />
    </div>
  )
}
