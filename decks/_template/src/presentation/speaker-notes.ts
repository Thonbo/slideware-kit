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
}
