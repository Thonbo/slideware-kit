import { Header } from '@components/Header'
import { Logo } from '@components/Logo'
import { asset } from '@engine/asset'

/**
 * Pattern: IMAGE + TEXT SPLIT — image runs the full height of one side, headline
 * and body sit on the other. The image is absolutely placed so it always fills
 * its half of the card; the text column keeps its design-size padding.
 */
const SRC = asset('img/split-still-life.jpg')

export default function ImageTextSlide() {
  return (
    <div style={{ position: 'relative', display: 'flex', alignItems: 'center', width: '100%', height: '100%', overflow: 'hidden' }}>
      <div style={{ width: 880, flexShrink: 0, padding: '0 0 0 120px', display: 'flex', flexDirection: 'column', gap: 48 }}>
        <Header label="Image + text" heading={'Picture on one side,\nwords on the other'} size="subheading" />
        <p style={{ margin: 0, fontFamily: 'var(--font-sans)', fontSize: 'var(--text-body)', lineHeight: 'var(--leading-normal)', color: 'var(--color-text-secondary)' }}>
          The image fills its half edge to edge and crops to fit. The text column stays at design size.
        </p>
      </div>
      <img
        src={SRC}
        alt="Three matte ceramic shapes on a plain backdrop"
        style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: 760, height: '100%', objectFit: 'cover' }}
      />
      <Logo />
    </div>
  )
}
