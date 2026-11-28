interface SwitchProps {
  label: string
  checked: boolean
  onChange: (checked: boolean) => void
}

/**
 * Switch — toggle switch with label, matching Figma's switch component.
 *
 * Montserrat Medium 16px label, 44x24px toggle track.
 * On: accent-600 purple. Off: gray-400.
 */
export function Switch({ label, checked, onChange }: SwitchProps) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      style={{
        display: 'flex',
        gap: 8,
        alignItems: 'center',
        border: 'none',
        background: 'transparent',
        cursor: 'pointer',
        padding: 0,
      }}
    >
      <span style={{
        fontFamily: 'var(--font-sans)',
        fontWeight: 500,
        fontSize: 16,
        lineHeight: 1.45,
        color: 'var(--color-text-primary)',
        whiteSpace: 'nowrap',
      }}>
        {label}
      </span>
      <span style={{
        position: 'relative',
        width: 44,
        height: 24,
        borderRadius: 12,
        background: checked ? 'var(--color-accent-600)' : 'var(--color-gray-400)',
        transition: 'background 150ms',
        flexShrink: 0,
      }}>
        <span style={{
          position: 'absolute',
          top: 2,
          left: checked ? 22 : 2,
          width: 20,
          height: 20,
          borderRadius: '50%',
          background: '#fff',
          transition: 'left 150ms',
        }} />
      </span>
    </button>
  )
}
