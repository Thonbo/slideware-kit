import { SlideItem } from '@components/SlideItem'
import { BRAND } from '../brand'

/**
 * Cover — rendered on the dark stage, not on a card, so the text tokens are
 * overridden to light values. Replace label, heading and byline.
 */
export default function Cover() {
  return (
    <div
      style={{
        // The cover sits on the stage, not on a card: swap to the cover palette.
        '--color-text-primary': 'var(--cover-text-primary)',
        '--color-text-secondary': 'var(--cover-text-secondary)',
        '--color-icon-ghost': 'var(--cover-ghost)',
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'flex-start',
        justifyContent: 'center',
        width: '100%',
        height: '100%',
        padding: 120,
      } as React.CSSProperties}
    >
      <SlideItem
        label={BRAND.event}
        heading={'Deck title\ngoes here'}
        statementLabel="BY"
        statementText="Presenter name"
      />
    </div>
  )
}
