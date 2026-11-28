import type { CSSProperties } from 'react'
import {
  Archive, ArrowDown, ArrowLeftRight, ArrowUp, Bot, Briefcase, ChevronRight, CircleHelp, Clock, ClipboardList,
  Code, Copy, Database, Eye, FileAudio, FileText, Fingerprint, FlaskConical, FolderOpen, Gavel, GitBranch,
  History, KeyRound, Landmark, Layers, LayoutGrid, Lightbulb, Link, ListFilter, ListTree, Lock, MessagesSquare,
  Network, Palette, PencilLine, PenTool, Plug, Quote, Radio, Rocket, Ruler, ScanSearch, Scale, ScrollText,
  Search, SearchX, Send, Share2, ShieldAlert, ShieldCheck, Sparkles, Split, Target, UserCheck, Users, Waypoints,
  AppWindow, ArrowBigUpDash, Equal, FileCheck, FileSearchCorner, GraphStar, Plus, Tags, UsersRoundCollaboration,
  ArrowRight, Check, Globe,
  Accessibility, CircleCheck, Compass, Construction, LayersArrowUp, RefreshCw, TrendingUp, Trophy,
  type LucideIcon,
} from 'lucide-react'
import { Header } from '@components/Header'
import type { IconName, Node, SlideSpec, Tok } from './spec'

const ICONS: Record<IconName, LucideIcon> = {
  Archive, ArrowDown, ArrowLeftRight, ArrowUp, Bot, Briefcase, ChevronRight, CircleHelp, Clock, ClipboardList,
  Code, Copy, Database, Eye, FileAudio, FileText, Fingerprint, FlaskConical, FolderOpen, Gavel, GitBranch,
  History, KeyRound, Landmark, Layers, LayoutGrid, Lightbulb, Link, ListFilter, ListTree, Lock, MessagesSquare,
  Network, Palette, PencilLine, PenTool, Plug, Quote, Radio, Rocket, Ruler, ScanSearch, Scale, ScrollText,
  Search, SearchX, Send, Share2, ShieldAlert, ShieldCheck, Sparkles, Split, Target, UserCheck, Users, Waypoints,
  AppWindow, ArrowBigUpDash, Equal, FileCheck, FileSearchCorner, GraphStar, Plus, Tags, UsersRoundCollaboration,
  ArrowRight, Check, Globe,
  Accessibility, CircleCheck, Compass, Construction, LayersArrowUp, RefreshCw, TrendingUp, Trophy,
}

/** Spec colour names → design-system tokens, so every theme restyles the diagrams */
const COLOR: Record<Tok, string> = {
  surface: 'var(--color-surface)',
  raised: 'var(--color-surface-raised)',
  muted: 'var(--color-surface-muted)',
  border: 'var(--color-border)',
  text: 'var(--color-text-primary)',
  text2: 'var(--color-text-secondary)',
  text3: 'var(--color-text-muted)',
  emph: 'var(--color-emphasis)',
  emphStrong: 'var(--color-emphasis-strong)',
  accent400: 'var(--color-accent-400)',
  white: '#ffffff', // always white: sits on emphasis fills, which stay dark in every theme
  // light accent fills, as in the Figma frames: accent-400 at 20% for context cards, emphasis at 10% for chips
  tint: 'color-mix(in srgb, var(--color-accent-400) 20%, transparent)',
  wash: 'color-mix(in srgb, var(--color-emphasis) 10%, transparent)',
}

const FONT = {
  sans: { fontFamily: 'var(--font-sans)' },
  display: { fontFamily: 'var(--font-display)' },
  displayItalic: { fontFamily: "'BentonModDisp', var(--font-display)", fontStyle: 'italic' },
} as const

const ALIGN = { start: 'flex-start', center: 'center', end: 'flex-end' } as const
const JUSTIFY = { ...ALIGN, between: 'space-between' } as const

/** Size along one axis: px, hug (content) or fill (share the parent's free space) */
function axis(v: number | 'fill' | undefined, along: boolean): CSSProperties {
  if (!along) return v === 'fill' ? { alignSelf: 'stretch' } : {}
  if (typeof v === 'number') return { flex: `0 0 ${v}px` }
  if (v === 'fill') return { flex: '1 1 0', minWidth: 0, minHeight: 0 }
  return { flex: '0 0 auto' }
}

function render(n: Node, parentDir: 'row' | 'col', key: number) {
  const parentRow = parentDir === 'row'
  if (n.k === 'box') {
    const dir = n.dir ?? 'row'
    const pad = n.pad === undefined ? undefined : typeof n.pad === 'number' ? n.pad : n.pad.map((v) => `${v}px`).join(' ')
    const sizeW: CSSProperties = typeof n.w === 'number' ? { width: n.w } : {}
    const sizeH: CSSProperties = typeof n.h === 'number' ? { height: n.h } : {}
    // flex shorthand sets one axis (the parent's main axis); the other axis uses alignSelf
    const mainAxis = parentRow ? axis(n.w, true) : axis(n.h, true)
    const crossAxis = parentRow ? axis(n.h, false) : axis(n.w, false)
    return (
      <div
        key={key}
        style={{
          display: 'flex',
          flexDirection: dir === 'col' ? 'column' : 'row',
          flexWrap: n.wrap ? 'wrap' : undefined,
          gap: n.gap,
          padding: pad,
          boxSizing: 'border-box',
          alignItems: ALIGN[n.ai ?? 'start'],
          justifyContent: JUSTIFY[n.jc ?? 'start'],
          background: n.fill ? COLOR[n.fill] : undefined,
          border: n.stroke ? `${n.sw ?? 1}px ${n.dash ? 'dashed' : 'solid'} ${COLOR[n.stroke]}` : undefined,
          borderRadius: n.r,
          ...mainAxis,
          ...crossAxis,
          ...sizeW,
          ...sizeH,
        }}
      >
        {n.kids?.map((k, i) => render(k, dir, i))}
      </div>
    )
  }
  if (n.k === 'text') {
    const fill = n.w === 'fill'
    return (
      <div
        key={key}
        style={{
          ...FONT[n.font ?? 'sans'],
          fontWeight: n.wt ?? (n.font === 'displayItalic' ? 900 : 400),
          fontSize: n.size,
          lineHeight: n.lh ?? 1.3,
          color: COLOR[n.c ?? 'text'],
          textAlign: n.ta ?? 'left',
          textTransform: n.upper ? 'uppercase' : undefined,
          letterSpacing: n.track ? `${n.track}px` : undefined,
          whiteSpace: fill || typeof n.w === 'number' ? 'pre-line' : 'pre',
          margin: 0,
          ...axis(n.w, parentRow),
          ...(typeof n.w === 'number' ? { width: n.w } : {}),
        }}
      >
        {n.t}
      </div>
    )
  }
  if (n.k === 'icon') {
    const Icon = ICONS[n.n]
    return <Icon key={key} size={n.s} color={COLOR[n.c ?? 'emph']} strokeWidth={n.sw ?? 2} style={{ flex: '0 0 auto' }} aria-hidden />
  }
  // rule
  return (
    <div
      key={key}
      style={{
        height: 0,
        borderTop: `${n.h ?? 2}px ${n.dash ? 'dashed' : 'solid'} ${COLOR[n.c ?? 'border']}`,
        ...(parentRow ? { flex: '1 1 0', minWidth: 0 } : { alignSelf: 'stretch' }),
      }}
    />
  )
}

/** Renders one slide spec at the 1920×1080 design size: shared header plus the diagram */
export function SpecSlide({ spec, logo = false }: { spec: SlideSpec; logo?: boolean }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 32, width: '100%', height: '100%', padding: '80px 96px', boxSizing: 'border-box' }}>
      {(spec.title || spec.tag) && <Header label={spec.tag} heading={spec.title} size={spec.titleSize ?? 'subheading'} logo={logo} />}
      <div style={{ display: 'flex', flexDirection: 'column', flex: '1 1 0', minHeight: 0 }}>{render(spec.body, 'col', 0)}</div>
    </div>
  )
}
