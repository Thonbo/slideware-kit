import { useState } from 'react'
import { ChevronFirst, ChevronLeft, ChevronRight, ChevronLast, Download, Maximize2, Minimize2, Presentation, Smartphone } from 'lucide-react'

interface NavButtonProps {
  icon: 'chevron-first' | 'chevron-left' | 'chevron-right' | 'chevron-last' | 'maximize' | 'minimize' | 'presenter' | 'phone' | 'download'
  onClick: () => void
  disabled?: boolean
  title?: string
}

const ICONS = {
  'chevron-first': ChevronFirst,
  'chevron-left': ChevronLeft,
  'chevron-right': ChevronRight,
  'chevron-last': ChevronLast,
  'maximize': Maximize2,
  'minimize': Minimize2,
  'presenter': Presentation,
  'phone': Smartphone,
  'download': Download,
}

/**
 * NavButton — circular navigation button.
 *
 * Up: accent-600 bg, white icon.
 * Hover: white bg, accent-600 icon (inverted).
 */
export function NavButton({ icon, onClick, disabled, title }: NavButtonProps) {
  const [hovered, setHovered] = useState(false)
  const isInverted = hovered && !disabled
  const Icon = ICONS[icon]

  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        width: 40,
        height: 40,
        borderRadius: 98,
        border: 'none',
        background: isInverted ? '#fff' : disabled ? 'var(--color-gray-400)' : 'var(--color-accent-600)',
        color: isInverted ? 'var(--color-accent-600)' : '#fff',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.4 : 1,
        padding: 8,
        transition: 'background 150ms, color 150ms',
      }}
    >
      <Icon size={24} strokeWidth={2} />
    </button>
  )
}
