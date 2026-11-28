import type { SlideRegistryEntry } from '@engine/types'
import { SPEAKER_NOTES } from './speaker-notes'

/**
 * Slide registry — single source of truth for slide order and metadata.
 *
 * The cover is rendered separately by DeckStage (src/slides/cover.tsx), so it
 * is not listed here. To add a slide:
 *   1. create src/slides/NN-name.tsx (default export a component)
 *   2. add an entry below, in presentation order
 *   3. add its note to speaker-notes.ts under the same id
 *   4. (optional) add a thumbnail at public/thumbs/NN.jpg for the M slide map
 *
 * Use `parked: true` to hide a slide without deleting it.
 * `chapter` groups slides in the M map; a new chapter starts where the value changes.
 */
const entry = (
  id: string,
  label: string,
  load: SlideRegistryEntry['component'],
  chapter: string,
  opts: Partial<SlideRegistryEntry> = {},
): SlideRegistryEntry => ({
  id,
  label,
  order: 0,
  type: 'tsx',
  component: load,
  chapter,
  transitionPreset: 'card-push',
  preload: { assets: [], strategy: 'adjacent' },
  performance: { weight: 'light', hasSafeMode: false },
  ...opts,
})

const allSlides: SlideRegistryEntry[] = [
  entry('01-statement', 'Statement', () => import('../slides/01-statement'), 'Opening', {
    presenter: { estimatedDuration: 60, cues: ['Let the headline sink in'] },
  }),
  entry('02-big-number', 'Big number', () => import('../slides/02-big-number'), 'Opening', {
    transitionPreset: 'card-stack',
    presenter: { estimatedDuration: 45 },
  }),
  entry('03-builds', 'Builds', () => import('../slides/03-builds'), 'Body', {
    presenter: { estimatedDuration: 90, cues: ['Three clicks, then onward'] },
  }),
  entry('04-full-bleed-photo', 'Full-bleed photo', () => import('../slides/04-full-bleed-photo'), 'Body', {
    performance: { weight: 'medium', hasSafeMode: false },
  }),
]

export const slides: SlideRegistryEntry[] = allSlides
  .filter(s => !s.parked)
  .map((slide, order) => ({ ...slide, order, notes: SPEAKER_NOTES[slide.id] ?? slide.notes }))

/** Slides set aside for now — still here, just not in the deck. */
export const parkedSlides: SlideRegistryEntry[] = allSlides.filter(s => s.parked)
