import { Header } from '@components/Header'
import { Logo } from '@components/Logo'
import { asset } from '@engine/asset'
import { useSlideArea } from '@components/SlideContext'

/**
 * Pattern: IMAGE + TEXT SPLIT — image runs the full height of one side, headline
 * and body sit on the other. The card can be wider or taller than 16:9, so the
 * image reaches past the 1920x1080 frame to the card's real right, top and bottom
 * edges (useSlideArea), and grows with the extra width. The text column keeps
 * its design-size padding. Test at 16:9, 2000x860 and 800x700.
 */
const SRC = asset('img/split-still-life.jpg')

export default function ImageTextSlide() {
  const area = useSlideArea()
  const ox = (area.w - 1920) / 2 // overhang left and right of the 1920 frame
  const oy = (area.h - 1080) / 2 // overhang above and below the 1080 frame
  return (
    <div style={{ position: 'relative', display: 'flex', alignItems: 'center', width: '100%', height: '100%', overflow: 'visible' }}>
      <div style={{ width: 880, flexShrink: 0, padding: '0 0 0 120px', display: 'flex', flexDirection: 'column', gap: 48 }}>
        <Header label="Image + text" heading={'Picture on one side,\nwords on the other'} size="subheading" />
        <p style={{ margin: 0, fontFamily: 'var(--font-sans)', fontSize: 'var(--text-body)', lineHeight: 'var(--leading-normal)', color: 'var(--color-text-secondary)' }}>
          The image fills its half edge to edge and crops to fit. The text column stays at design size.
        </p>
      </div>
      <img
        src={SRC}
        alt="Three matte ceramic shapes on a plain backdrop"
        style={{ position: 'absolute', right: -ox, top: -oy, width: 760 + ox, height: area.h, objectFit: 'cover', maxWidth: 'none', maxHeight: 'none' }}
      />
      <Logo />
    </div>
  )
}
