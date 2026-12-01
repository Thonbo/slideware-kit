import type { SlideRegistryEntry } from '@engine/types'
import { asset } from '@engine/asset'
import { SPEAKER_NOTES } from './speaker-notes'

/**
 * Slide registry — single source of truth for slide order and metadata.
 *
 * The cover is rendered separately by DeckStage (src/slides/cover.tsx), so it
 * is not listed here. To add a slide:
 *   1. create src/slides/NN-name.tsx (default export a component)
 *   2. add an entry below, in presentation order
 *   3. add its note to speaker-notes.ts under the same id
 *   4. add a thumbnail at public/thumbs/<id>.jpg for the M slide map (rules/ship.md)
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

const thumb = (id: string) => ({ thumbnail: asset(`thumbs/${id}.jpg`) })

const allSlides: SlideRegistryEntry[] = [
  entry('01-statement', 'Statement', () => import('../slides/01-statement'), 'Opening', {
    presenter: { estimatedDuration: 60, cues: ['Let the headline sink in'] },
    ...thumb('01-statement'),
  }),
  entry('02-big-number', 'Big number', () => import('../slides/02-big-number'), 'Opening', {
    transitionPreset: 'card-stack',
    presenter: { estimatedDuration: 45 },
    ...thumb('02-big-number'),
  }),
  entry('05-framed-image', 'Framed image', () => import('../slides/05-framed-image'), 'Layouts', {
    presenter: { estimatedDuration: 45 },
    ...thumb('05-framed-image'),
  }),
  entry('06-image-text', 'Image + text', () => import('../slides/06-image-text'), 'Layouts', {
    presenter: { estimatedDuration: 45 },
    ...thumb('06-image-text'),
  }),
  entry('07-components', 'Components', () => import('../slides/07-components'), 'Layouts', {
    presenter: { estimatedDuration: 60 },
    ...thumb('07-components'),
  }),
  entry('04-full-bleed-photo', 'Full-bleed photo', () => import('../slides/04-full-bleed-photo'), 'Layouts', {
    performance: { weight: 'medium', hasSafeMode: false },
    presenter: { estimatedDuration: 30 },
    ...thumb('04-full-bleed-photo'),
  }),
  entry('03-builds', 'Builds', () => import('../slides/03-builds'), 'Builds', {
    presenter: { estimatedDuration: 90, cues: ['Three clicks, then onward'] },
    ...thumb('03-builds'),
  }),
  entry('08-morph', 'Morph', () => import('../slides/08-morph'), 'Builds', {
    presenter: { estimatedDuration: 75, cues: ['Two clicks, three states'] },
    ...thumb('08-morph'),
  }),
  entry('09-chart-draw', 'Chart draw-in', () => import('../slides/09-chart-draw'), 'Builds', {
    presenter: { estimatedDuration: 75, cues: ['Two clicks: bars, then line'] },
    ...thumb('09-chart-draw'),
  }),
  entry('10-after-effects', 'After Effects', () => import('../slides/10-after-effects'), 'Builds', {
    performance: { weight: 'medium', hasSafeMode: false },
    presenter: { estimatedDuration: 75, cues: ['One click plays the comp'] },
    ...thumb('10-after-effects'),
  }),
  entry('11-own-design-system', 'Design system', () => import('../slides/11-own-design-system'), 'Design system', {
    presenter: { estimatedDuration: 90, cues: ['Press Next Theme two or three times'] },
    ...thumb('11-own-design-system'),
  }),
  entry('12-closing', 'Closing', () => import('../slides/12-closing'), 'Close', {
    presenter: { estimatedDuration: 30 },
    ...thumb('12-closing'),
  }),
]

export const slides: SlideRegistryEntry[] = allSlides
  .filter(s => !s.parked)
  .map((slide, order) => ({ ...slide, order, notes: SPEAKER_NOTES[slide.id] ?? slide.notes }))

/** Slides set aside for now — still here, just not in the deck. */
export const parkedSlides: SlideRegistryEntry[] = allSlides.filter(s => s.parked)
