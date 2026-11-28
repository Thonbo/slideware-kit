import { useMemo } from 'react'
import { useSlideArea, type SlideArea } from './SlideContext'

interface FigmaSvgSlideProps {
  /** Inline SVG markup exported from a Figma frame (see `slides/figma/`) */
  svg: string
  /** Fills the space beside the frame, so the slide reads as one surface at any aspect ratio */
  background: string
  /** Rewrites the markup for the current card size, so a full-bleed picture can fill a card that is not 16:9 */
  fit?: (svg: string, area: SlideArea) => string
}

/**
 * FigmaSvgSlide — a slide that is a vector export of a Figma frame. The SVG has a
 * viewBox and no fixed size, so it scales with the card at any screen size, like
 * the hand-built slides. Text in these frames is outlined (not editable); rebuild a
 * slide with the shared components (SlideItem, Statement, ...) when its text needs
 * to change. Raster pictures inside a frame are files in `public/img/`.
 */
export function FigmaSvgSlide({ svg, background, fit }: FigmaSvgSlideProps) {
  const area = useSlideArea()
  const html = useMemo(() => (fit ? fit(svg, area) : svg), [svg, fit, area])
  // The box-shadow spreads the slide's colour past the 1920x1080 design area to the
  // edge of the card (the card clips it), so a window that is not 16:9 shows no bars.
  return (
    <div
      style={{ width: '100%', height: '100%', background, boxShadow: `0 0 0 4000px ${background}` }}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  )
}
