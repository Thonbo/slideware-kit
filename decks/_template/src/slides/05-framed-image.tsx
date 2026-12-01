import { Header } from '@components/Header'
import { Logo } from '@components/Logo'
import { asset } from '@engine/asset'

/**
 * Pattern: FRAMED IMAGE — a picture inside a card-like frame with a caption.
 * The frame takes whatever space the layout leaves (flex: 1), the image crops to
 * fill it with object-fit: cover, so it scales with the card at any window shape.
 * Put the file in public/img and always wrap the path in asset().
 */
const SRC = asset('img/framed-landscape.jpg')

export default function FramedImageSlide() {
  return (
    <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', width: '100%', height: '100%', padding: 120, gap: 32 }}>
      <Header label="Framed image" heading="The frame keeps its shape" size="subheading" />
      <div
        style={{
          flex: 1,
          minHeight: 0,
          overflow: 'hidden',
          borderRadius: 'var(--radius-lg)',
          border: '1px solid var(--color-border)',
          background: 'var(--color-surface-raised)',
          boxShadow: '0 12px 48px rgba(0, 0, 0, 0.18)',
        }}
      >
        <img src={SRC} alt="Pale concrete wall with a soft diagonal shaft of light and a wooden bench" style={{ display: 'block', width: '100%', height: '100%', objectFit: 'cover' }} />
      </div>
      <div style={{ fontFamily: 'var(--font-sans)', fontSize: 'var(--text-label)', color: 'var(--color-text-secondary)', lineHeight: 'var(--leading-normal)' }}>
        Caption: the image crops to fill the frame, whatever the window shape.
      </div>
      <Logo />
    </div>
  )
}
