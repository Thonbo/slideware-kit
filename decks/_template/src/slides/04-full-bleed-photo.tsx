import { useSlideArea } from '@components/SlideContext'
import { asset } from '@engine/asset'

/**
 * Pattern: FULL-BLEED PHOTO — must fill the card at any window shape.
 * The card can be wider or taller than 16:9; useSlideArea() reports its size in
 * 1920x1080 slide units. Position the picture at the negative overhang and size
 * it to the whole area so there are never bars. Two things must not clip it:
 * the wrapper stays overflow: visible (the card itself clips at its real edge),
 * and the image needs maxWidth/maxHeight 'none' (the global img rule caps it). Test at 16:9, 2000x860, 800x700
 * with `?preview=04-full-bleed-photo`.
 *
 * Put the image at public/img/<name>.jpg (quality-86 JPEG) and point SRC at it.
 * Always wrap public paths in asset() so the deck works when served from /<deck>/.
 */
const SRC = asset('img/placeholder.jpg')

export default function FullBleedPhoto() {
  const area = useSlideArea()
  return (
    <div style={{ position: 'relative', width: '100%', height: '100%', overflow: 'visible' }}>
      <img
        src={SRC}
        alt=""
        style={{
          position: 'absolute',
          left: (1920 - area.w) / 2,
          top: (1080 - area.h) / 2,
          width: area.w,
          height: area.h,
          objectFit: 'cover',
          maxWidth: 'none',
          maxHeight: 'none',
        }}
      />
    </div>
  )
}
