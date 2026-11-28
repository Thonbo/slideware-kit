/**
 * Layout spec for the context slides: the three levels of context (32) and
 * "Enterprise context engineering" (33–35).
 *
 * One tree of boxes, text and Lucide icons per slide, authored at 1920×1080. The same
 * tree is rendered as live React in the deck (`SpecSlide.tsx`) and as auto-layout frames
 * in Figma, so the two stay identical. Colours are design-system tokens, never hex.
 */

/** Semantic design-system colours (see `styles/tokens.css`) */
export type Tok =
  | 'surface' | 'raised' | 'muted' | 'border'
  | 'text' | 'text2' | 'text3'
  | 'emph' | 'emphStrong' | 'accent400' | 'white' | 'tint' | 'wash'

export type IconName =
  | 'FlaskConical' | 'MessagesSquare' | 'Gavel' | 'Target' | 'ScrollText' | 'Ruler'
  | 'Bot' | 'Sparkles' | 'Palette' | 'Code' | 'ClipboardList' | 'Briefcase'
  | 'Copy' | 'SearchX' | 'Split' | 'ShieldAlert' | 'Archive' | 'Users' | 'CircleHelp'
  | 'ArrowDown' | 'ArrowUp' | 'ChevronRight' | 'ArrowLeftRight'
  | 'Database' | 'Search' | 'Network' | 'ListFilter' | 'Clock' | 'Quote' | 'Plug'
  | 'KeyRound' | 'UserCheck' | 'History' | 'Link' | 'GitBranch' | 'FileText' | 'PenTool'
  | 'Radio' | 'ListTree' | 'Eye' | 'Layers' | 'PencilLine' | 'ScanSearch' | 'ShieldCheck'
  | 'Send' | 'FileAudio' | 'Lightbulb' | 'Landmark' | 'Scale' | 'Lock' | 'Rocket'
  | 'LayoutGrid' | 'Waypoints' | 'Share2' | 'Fingerprint' | 'FolderOpen'
  | 'Plus' | 'Equal' | 'UsersRoundCollaboration' | 'ArrowBigUpDash' | 'FileCheck' | 'GraphStar'
  | 'AppWindow' | 'Tags' | 'FileSearchCorner' | 'Globe' | 'Check' | 'ArrowRight'
  | 'RefreshCw' | 'CircleCheck' | 'Construction' | 'Accessibility' | 'Compass' | 'Trophy' | 'TrendingUp' | 'LayersArrowUp'

export interface Box {
  k: 'box'
  dir?: 'row' | 'col'
  gap?: number
  /** One number for all sides, [vertical, horizontal], or [top, right, bottom, left] */
  pad?: number | [number, number] | [number, number, number, number]
  /** Wrap children onto new lines (rows of chips); `gap` is used between lines too */
  wrap?: boolean
  w?: number | 'fill'
  h?: number | 'fill'
  fill?: Tok
  stroke?: Tok
  sw?: number
  dash?: boolean
  r?: number
  /** Cross-axis alignment (default start) */
  ai?: 'start' | 'center' | 'end'
  /** Main-axis alignment (default start) */
  jc?: 'start' | 'center' | 'end' | 'between'
  kids?: Node[]
}

export interface Txt {
  k: 'text'
  t: string
  size: number
  wt?: 400 | 500 | 600 | 700
  c?: Tok
  /** `displayItalic` is the italic cut of the display family (BentonModDisp) */
  font?: 'sans' | 'display' | 'displayItalic'
  upper?: boolean
  track?: number
  ta?: 'left' | 'center' | 'right'
  w?: number | 'fill'
  /** Line height as a multiple of the font size (default 1.3) */
  lh?: number
}

export interface Ico { k: 'icon'; n: IconName; s: number; c?: Tok; sw?: number }

/** Horizontal rule that fills the available width */
export interface Rule { k: 'rule'; c?: Tok; dash?: boolean; h?: number }

export type Node = Box | Txt | Ico | Rule

export interface SlideSpec {
  id: string
  /** Small uppercase label above the headline; with an empty title the slide has no header */
  tag: string
  title: string
  /** Header size: `subheading` (88px, default) for diagram slides, `heading` (140px) for a bigger statement */
  titleSize?: 'heading' | 'subheading'
  body: Node
  /** Speaker notes, copied into the slide registry */
  notes: string
}

// ─── Constructors ────────────────────────────────────────────────────────────

export const box = (o: Omit<Box, 'k'>, ...kids: Node[]): Box => ({ k: 'box', ...o, kids: kids.length ? kids : o.kids })
export const row = (o: Omit<Box, 'k' | 'dir'>, ...kids: Node[]): Box => box({ dir: 'row', ...o }, ...kids)
export const col = (o: Omit<Box, 'k' | 'dir'>, ...kids: Node[]): Box => box({ dir: 'col', ...o }, ...kids)
export const text = (t: string, o: Omit<Txt, 'k' | 't' | 'size'> & { size?: number } = {}): Txt => ({ k: 'text', t, size: 28, ...o })
export const icon = (n: IconName, o: Partial<Omit<Ico, 'k' | 'n'>> = {}): Ico => ({ k: 'icon', n, s: 40, ...o })
export const rule = (o: Omit<Rule, 'k'> = {}): Rule => ({ k: 'rule', ...o })

export const slideSpecs = (data: SlideSpec[]) => data
