/**
 * Speaker notes, one place for the whole talk (presenter view with S, and the
 * Android speaker app). House format — see rules/speaker-notes.md:
 *
 *   **Bold title line**
 *
 *   • two or three bullets, short
 *
 *   “One line to say out loud, in quotes.”   (optional)
 *
 *   ~1 min
 *
 * Keyed by registry id. COVER_NOTES is slide 0.
 */

export const COVER_NOTES = `**Deck title**

• Who I am, what we will cover
• The one-sentence promise of the talk

“Opening line.”

~1 min`

export const SPEAKER_NOTES: Record<string, string> = {
  '01-statement': `**Statement**

• The single idea on this slide
• Why it matters to this room

“The line to say out loud.”

~1 min`,

  '02-big-number': `**Big number**

• What the number is
• Where it comes from

~45 sec`,

  '03-builds': `**Builds**

• Click 1, click 2, click 3
• Then move on

~1.5 min`,

  '04-full-bleed-photo': `**Photo**

• Let the image carry it, say nothing for a beat

~30 sec`,

  '05-framed-image': `**Framed image**

• The frame takes the space the layout gives it
• The image crops to fill, so it works at any window shape
• Caption sits underneath, label size

~45 sec`,

  '06-image-text': `**Image + text split**

• Image runs full height on one side
• Headline and one body line on the other

“Pictures first, words second.”

~45 sec`,

  '07-components': `**Component vocabulary**

• Header: label, dashed rule, headline
• LabelTag and Statement: tag and a line to lean on
• InfoBox: numbered callout. Import them, never redraw

~1 min`,

  '08-morph': `**Morph build**

• Click 1: squares become circles in a cluster
• Click 2: one large diamond, two small
• Same three objects throughout, tweened by key

~1.25 min`,

  '09-chart-draw': `**Chart that draws in**

• Click 1: bars rise, staggered
• Click 2: line draws across, values fade in
• Back plays it in reverse

~1.25 min`,

  '10-after-effects': `**After Effects to GSAP**

• Keyframed in a Bodymovin comp, converted with npm run ae
• One click plays orb, ring and bar exactly as designed
• Regenerate, never hand-edit the curves

~1.25 min`,

  '11-own-design-system': `**Bring your own design system**

• Press Next Theme: default, dark orange, modernist
• Swatches are tokens, so they repaint live
• Add a theme: a CSS class plus a registry entry

“Same deck, new look, one click.”

~1.5 min`,

  '12-closing': `**Closing**

• One command to start your own deck
• Everything you saw is a pattern you can keep or delete

~30 sec`,
}
