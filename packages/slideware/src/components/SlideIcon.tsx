import {
  Cable, Forklift, Telescope, Expand, Layers, Brain, RefreshCw, Triangle,
  ShieldCheck, Palette, CodeXml, Hammer, BrainCircuit, Eye,
} from 'lucide-react'

interface SlideIconProps {
  icon:
    | 'cable' | 'forklift' | 'telescope' | 'expand' | 'layers' | 'brain' | 'refresh-cw' | 'triangle'
    | 'shield-check' | 'palette' | 'code-xml' | 'hammer' | 'brain-circuit' | 'eye'
}

const ICONS = {
  cable: Cable,
  forklift: Forklift,
  telescope: Telescope,
  expand: Expand,
  layers: Layers,
  brain: Brain,
  'refresh-cw': RefreshCw,
  triangle: Triangle,
  'shield-check': ShieldCheck,
  palette: Palette,
  'code-xml': CodeXml,
  hammer: Hammer,
  'brain-circuit': BrainCircuit,
  eye: Eye,
}

/**
 * SlideIcon — ghosted Lucide icon in the bottom-right corner of a slide.
 *
 * 480x480, outlined style with 40px stroke (strokeWidth 2 at 24→480 scale).
 * Color: neutral-200 via --color-icon-ghost semantic token.
 * Anchored bottom-right with 32px margin from slide edges.
 */
export function SlideIcon({ icon }: SlideIconProps) {
  const Icon = ICONS[icon]
  return (
    <div
      style={{
        position: 'absolute',
        bottom: 32,
        right: 32,
        width: 480,
        height: 480,
        color: 'var(--color-icon-ghost)',
        opacity: 0.55,
        pointerEvents: 'none',
        zIndex: -1,
      }}
    >
      <Icon size={480} strokeWidth={2} />
    </div>
  )
}
