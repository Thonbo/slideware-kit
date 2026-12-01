import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'

/**
 * CutoutLayer. When the laser, at
 * cutting power, closes a loop on a paper card (slide 2 and up), that shape is
 * cut out of the card and falls out of the screen like a sheet of paper.
 *
 * All faked, no physics engine and no screenshots:
 * - The hole: an SVG mask on the card (evenodd: the whole card minus the shape),
 *   so the stage behind the card shows through. A charred rim is drawn over the
 *   edge. Holes stay until the slide changes.
 * - The piece: copies of the card's own DOM, clipped to the shape, in a chain of
 *   horizontal strips. Each strip hangs from the one above and tilts a little
 *   more, so together they bend like a sheet; the bend breathes as it falls.
 *   It pops free toward the viewer, then sways, flutters and drops under gravity.
 */

export type CutoutHandle = {
  /** Cut a hole; returns its id (for `grow`) and the card's box (0..1 of the window), or undefined when nothing was cut. */
  cut: (poly: Array<[number, number]>) => { id: number; box: [number, number, number, number] } | undefined
  /** The card's box (0..1 of the window), or undefined when there is no paper card. */
  pageBox: () => [number, number, number, number] | undefined
  /** The page burn: the paper still standing as an image (opaque = paper), on top of any holes. */
  paper: (url: string) => void
  /** The slide is changing: the burnt card carries its char (an image covering it, if any) off-screen. Returns that card. */
  bake: (url: string | null) => HTMLElement | undefined
  /** A burning edge has burnt further: hole `id` is now `poly` (0..1 of the window; only ever grows). */
  grow: (id: number, poly: Array<[number, number]>) => void
}

/** How long the old card keeps its holes after the slide changes: it is off-screen by then. */
const LEAVE_MS = 1600

const STRIPS = 8
/** At most this many pieces in the air at once: rapid cutting drops the oldest. */
const MAX_PIECES = 4
const PERSPECTIVE = 1400

type Hole = Array<[number, number]> // card-local px

export const CutoutLayer = forwardRef<CutoutHandle, {
  /** The card that can be cut (outer wrapper), or null when cutting is off (cover, blank). */
  getCard: () => HTMLElement | null
  /** Changes when the slide changes: every hole heals. */
  resetKey: unknown
}>(function CutoutLayer({ getCard, resetKey }, ref) {
  const layerRef = useRef<HTMLDivElement>(null)
  // Per hole: its outline, its burnt-rim image, the rim's noise seed, and when the rim was last redrawn.
  const holes = useRef<{ card: HTMLElement; list: Hole[]; rims: Array<{ img: HTMLImageElement; seed: number; at: number; timer?: number }>; maskQueued?: boolean; paper?: string } | null>(null)
  // The card that just left (the slide changed): it keeps its holes and char until it is off-screen.
  const leaving = useRef<{ card: HTMLElement; timer: number } | null>(null)
  const getCardRef = useRef(getCard)
  getCardRef.current = getCard

  const heal = (card: HTMLElement) => {
    for (const k of ['mask-image', '-webkit-mask-image', 'mask-size', '-webkit-mask-size', 'mask-composite', '-webkit-mask-composite', 'mask-repeat', '-webkit-mask-repeat']) card.style.removeProperty(k)
    card.querySelectorAll('[data-cut-rim]').forEach(n => n.remove())
  }
  const clearHoles = () => {
    if (holes.current) heal(holes.current.card)
    holes.current = null
  }
  const healLeaving = () => {
    const l = leaving.current
    if (!l) return
    clearTimeout(l.timer)
    heal(l.card)
    leaving.current = null
  }

  // The slide changes: the burnt card flies off with its holes and char, and heals once it is gone.
  useEffect(() => () => {
    const h = holes.current
    holes.current = null
    if (!h) return
    healLeaving()
    leaving.current = { card: h.card, timer: window.setTimeout(healLeaving, LEAVE_MS) }
  }, [resetKey])
  // Leaving: no hole, rim or falling piece outlives the layer.
  useEffect(() => () => { clearHoles(); healLeaving(); layerRef.current?.replaceChildren() }, [])

  useImperativeHandle(ref, () => ({
    cut(poly) {
      const card = getCardRef.current()
      const layer = layerRef.current
      if (!card || !layer || poly.length < 3) return undefined
      const r = card.getBoundingClientRect()
      const vw = window.innerWidth, vh = window.innerHeight
      const local: Hole = poly.map(([x, y]) => [x * vw - r.left, y * vh - r.top])
      // Only cut what lies on the card.
      if (!local.some(([x, y]) => x > 0 && y > 0 && x < r.width && y < r.height)) return undefined

      if (leaving.current?.card === card) healLeaving() // back on a slide still healing: fresh paper first
      if (!holes.current || holes.current.card !== card) { clearHoles(); holes.current = { card, list: [], rims: [] } }
      const earlier = holes.current.list.slice() // what was already cut: that part can't fall again
      holes.current.list.push(local)
      applyMask(card, r.width, r.height, holes.current.list, holes.current.paper)
      const seed = Math.floor(Math.random() * 1000)
      holes.current.rims.push({ img: addRim(card, r.width, r.height, local, seed), seed, at: performance.now() })
      dropPiece(layer, card, r, local, seed, earlier)
      return { id: holes.current.list.length - 1, box: [r.left / vw, r.top / vh, r.right / vw, r.bottom / vh] }
    },
    pageBox() {
      const card = getCardRef.current()
      if (!card) return undefined
      const r = card.getBoundingClientRect()
      const vw = window.innerWidth, vh = window.innerHeight
      if (leaving.current?.card === card) healLeaving() // back on a slide still healing: fresh paper first
      if (!holes.current || holes.current.card !== card) { clearHoles(); holes.current = { card, list: [], rims: [] } }
      return [r.left / vw, r.top / vh, r.right / vw, r.bottom / vh]
    },
    paper(url) {
      const h = holes.current
      if (!h) return
      h.paper = url
      const r = h.card.getBoundingClientRect()
      applyMask(h.card, r.width, r.height, h.list, url)
    },
    bake(url) {
      const card = holes.current?.card ?? leaving.current?.card
      if (!card || !url) return card
      const img = document.createElement('img')
      img.setAttribute('data-cut-rim', '')
      img.alt = ''
      img.src = url
      Object.assign(img.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', zIndex: '5', pointerEvents: 'none', filter: 'blur(1.5px)' })
      card.append(img)
      return card
    },
    grow(id, poly) {
      const h = holes.current
      if (!h || id < 0 || id >= h.list.length || poly.length < 3) return
      const r = h.card.getBoundingClientRect()
      const vw = window.innerWidth, vh = window.innerHeight
      h.list[id] = poly.map(([x, y]) => [x * vw - r.left, y * vh - r.top])
      // The burnt-through paper opens up. The mask is an image the browser re-rasterises, so all the
      // holes that grew this tick share one rebuild.
      if (!h.maskQueued) {
        h.maskQueued = true
        requestAnimationFrame(() => {
          h.maskQueued = false
          if (holes.current === h) applyMask(h.card, r.width, r.height, h.list, h.paper)
        })
      }
      // The brown burnt rim follows the eaten edge (redrawn ~twice a second: it is a filtered image),
      // so it stays on every burnt edge after the flames have passed.
      // A trailing redraw makes sure the rim catches the last bit of growth.
      const rim = h.rims[id]
      if (!rim || rim.timer) return
      const redraw = () => {
        rim.timer = undefined
        rim.at = performance.now()
        if (holes.current === h) setRim(rim.img, h.list[id], r.width, r.height, rim.seed)
      }
      const wait = 450 - (performance.now() - rim.at)
      if (wait <= 0) redraw()
      else rim.timer = window.setTimeout(redraw, wait)
    },
  }))

  return <div ref={layerRef} aria-hidden="true" style={{ position: 'fixed', inset: 0, zIndex: 304 /* above the burn (302): the paper falls in front of it */, pointerEvents: 'none', perspective: PERSPECTIVE }} />
})

const pathOf = (pts: Hole) => 'M' + pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join('L') + 'Z'

function applyMask(card: HTMLElement, w: number, h: number, list: Hole[], paper?: string) {
  // The card, minus every hole: holes are painted black into an SVG mask, so
  // overlapping cuts add up (a union), never cancel out like even-odd fill would.
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">`
    + `<defs><mask id="m" maskUnits="userSpaceOnUse" x="0" y="0" width="${w}" height="${h}">`
    + `<rect width="${w}" height="${h}" fill="white"/>`
    + list.map(hole => `<path d="${pathOf(hole)}" fill="black"/>`).join('')
    + `</mask></defs><rect width="${w}" height="${h}" fill="white" mask="url(#m)"/></svg>`
  let url = `url("data:image/svg+xml,${encodeURIComponent(svg)}")`
  // A page burn's paper (a raster image) on top: only what both keep stays.
  if (paper) url += `, url("${paper}")`
  card.style.setProperty('mask-image', url)
  card.style.setProperty('-webkit-mask-image', url)
  card.style.setProperty('mask-size', '100% 100%')
  card.style.setProperty('-webkit-mask-size', '100% 100%')
  card.style.setProperty('mask-repeat', 'no-repeat')
  card.style.setProperty('-webkit-mask-repeat', 'no-repeat')
  card.style.setProperty('mask-composite', 'intersect')
  card.style.setProperty('-webkit-mask-composite', 'source-in')
}

/**
 * The burnt edge, in layers like real scorched paper: faint yellowing, a light
 * scorch, dark brown, and black char right at the cut. Each band is the cut's
 * outline as a wide stroke, softened, broken up by its own turbulent noise (long
 * slow waves for the wide bands, short tight ones for the char) and pushed
 * through its own contrast: soft and fading for the yellowing, hard and ragged
 * for the char. The noise lives in card coordinates, so the hole's rim and the
 * falling piece's edge are two sides of the same burn. Drawn once as an image
 * (an SVG with filters in a data URL), so it costs nothing while the piece falls.
 */
const CHAR_BANDS = [
  // The browns: one more octave and slightly tighter waves than at first, for a bit more turbulence,
  // and a displacement push (`push`, px) that shoves the band itself in and out along the edge.
  { w: 46, color: '#c08a4a', a: 0.32, freq: 0.0145, oct: 3, blur: 10, contrast: 2.2, thr: 0.22, push: 26 },
  { w: 28, color: '#8a5528', a: 0.55, freq: 0.027, oct: 4, blur: 6, contrast: 3.5, thr: 0.32, push: 18 },
  { w: 15, color: '#3b1f0f', a: 0.88, freq: 0.054, oct: 4, blur: 3, contrast: 6, thr: 0.42, push: 10 },
  { w: 7, color: '#120804', a: 1, freq: 0.09, oct: 4, blur: 1.2, contrast: 10, thr: 0.48, push: 4 },
]

/** Fire along the falling piece's edge: the same banded technique, hot colours, licking outwards. */
const FLAME_BANDS = [
  { w: 26, color: '#ff4a0a', a: 0.3, freq: 0.02, oct: 2, blur: 7, contrast: 2.6, thr: 0.26, push: 0 },
  { w: 20, color: '#ff8c1e', a: 0.8, freq: 0.05, oct: 3, blur: 4, contrast: 4.5, thr: 0.36, push: 0 },
  { w: 8, color: '#ffe28a', a: 0.95, freq: 0.11, oct: 3, blur: 1.4, contrast: 7, thr: 0.46, push: 0 },
]
type Band = typeof CHAR_BANDS[number]

/** The burnt edge for `hole` (card px), as an image URL covering the card box [vx, vy, vw, vh]. */
function charEdgeUrl(hole: Hole, cardH: number, seed: number, vx: number, vy: number, vw: number, vh: number, bands: Band[] = CHAR_BANDS, widthScale = 1, outsideOf: Hole[] = []): string {
  const u = Math.max(0.6, cardH / 700) // bands scale with the card
  const d = pathOf(hole)
  let defs = '', paths = ''
  bands.forEach((b, i) => {
    defs += `<filter id="b${i}" filterUnits="userSpaceOnUse" x="${vx}" y="${vy}" width="${vw}" height="${vh}" color-interpolation-filters="sRGB">`
      // The push: long, slow noise shoves the band in and out along the edge before it is softened.
      + (b.push > 0
        ? `<feTurbulence type="fractalNoise" baseFrequency="${(0.018 / u).toFixed(4)}" numOctaves="2" seed="${seed + i * 7 + 3}" result="dn"/>`
          + `<feDisplacementMap in="SourceGraphic" in2="dn" scale="${(b.push * u).toFixed(1)}" xChannelSelector="R" yChannelSelector="G" result="pushed"/>`
        : '')
      + `<feGaussianBlur in="${b.push > 0 ? 'pushed' : 'SourceGraphic'}" stdDeviation="${(b.blur * u).toFixed(2)}" result="soft"/>`
      + `<feTurbulence type="fractalNoise" baseFrequency="${(b.freq / u).toFixed(4)}" numOctaves="${b.oct}" seed="${seed + i * 7}" result="n"/>`
      + `<feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1 0 0 0 0" result="na"/>`
      + `<feComposite in="soft" in2="na" operator="arithmetic" k1="1.2" k2="0.5" k3="0" k4="-0.15" result="m"/>`
      + `<feComponentTransfer in="m" result="t"><feFuncA type="linear" slope="${b.contrast}" intercept="${(0.5 - b.contrast * b.thr).toFixed(3)}"/></feComponentTransfer>`
      + `<feFlood flood-color="${b.color}" flood-opacity="${b.a}"/><feComposite in2="t" operator="in"/></filter>`
    paths += `<path d="${d}" fill="none" stroke="#fff" stroke-width="${(b.w * u * widthScale).toFixed(1)}" stroke-linejoin="round" filter="url(#b${i})"/>`
  })
  // Optionally only outside the given shapes, baked into the image (a CSS mask per image is too costly).
  if (outsideOf.length) {
    defs += `<mask id="out" maskUnits="userSpaceOnUse" x="${vx}" y="${vy}" width="${vw}" height="${vh}">`
      + `<rect x="${vx}" y="${vy}" width="${vw}" height="${vh}" fill="white"/>`
      + outsideOf.map(h => `<path d="${pathOf(h)}" fill="black"/>`).join('') + `</mask>`
    paths = `<g mask="url(#out)">${paths}</g>`
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${vw}" height="${vh}" viewBox="${vx} ${vy} ${vw} ${vh}"><defs>${defs}</defs>${paths}</svg>`
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}

/**
 * Draw the burnt edge into `img`, covering only the hole plus room for the bands' width, push and
 * blur (the filters are noise over every pixel of the image: the whole card would cost far more).
 */
function setRim(img: HTMLImageElement, hole: Hole, w: number, h: number, seed: number) {
  const m = Math.ceil(90 * Math.max(0.6, h / 700))
  const xs = hole.map(p => p[0]), ys = hole.map(p => p[1])
  const x0 = Math.max(0, Math.floor(Math.min(...xs)) - m), y0 = Math.max(0, Math.floor(Math.min(...ys)) - m)
  const x1 = Math.min(w, Math.ceil(Math.max(...xs)) + m), y1 = Math.min(h, Math.ceil(Math.max(...ys)) + m)
  if (x1 - x0 < 2 || y1 - y0 < 2) return
  img.src = charEdgeUrl(hole, h, seed, x0, y0, x1 - x0, y1 - y0)
  Object.assign(img.style, { left: `${(100 * x0) / w}%`, top: `${(100 * y0) / h}%`, width: `${(100 * (x1 - x0)) / w}%`, height: `${(100 * (y1 - y0)) / h}%` })
}

/** A charred edge round the hole (the layered burn), with an ember line that glows, then cools. */
function addRim(card: HTMLElement, w: number, h: number, hole: Hole, seed: number): HTMLImageElement {
  const ns = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(ns, 'svg')
  svg.setAttribute('data-cut-rim', '')
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`)
  Object.assign(svg.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', zIndex: '5', pointerEvents: 'none', overflow: 'visible' })
  const char = document.createElement('img')
  char.setAttribute('data-cut-rim', '')
  char.alt = ''
  Object.assign(char.style, { position: 'absolute', zIndex: '5', pointerEvents: 'none' })
  setRim(char, hole, w, h, seed)
  card.append(char)
  const ember = document.createElementNS(ns, 'path')
  ember.setAttribute('d', pathOf(hole))
  Object.assign(ember.style, { fill: 'none', stroke: '#ff8a2a', strokeWidth: '2.5', strokeLinejoin: 'round', filter: 'blur(.6px) drop-shadow(0 0 4px #ff5a10)', transition: 'opacity 2.4s ease-out' })
  svg.append(ember)
  card.append(svg)
  requestAnimationFrame(() => requestAnimationFrame(() => { ember.style.opacity = '0' }))
  return char
}

/** The falling piece: strips of cloned card content, chained so they bend like paper. */
/** An image mask over the card box [vx, vy, vw, vh]: white, minus the given holes (so they don't fall twice). */
function minusHolesUrl(holes: Hole[], vx: number, vy: number, vw: number, vh: number): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${vw}" height="${vh}" viewBox="${vx} ${vy} ${vw} ${vh}">`
    + `<defs><mask id="m" maskUnits="userSpaceOnUse" x="${vx}" y="${vy}" width="${vw}" height="${vh}">`
    + `<rect x="${vx}" y="${vy}" width="${vw}" height="${vh}" fill="white"/>`
    + holes.map(h => `<path d="${pathOf(h)}" fill="black"/>`).join('')
    + `</mask></defs><rect x="${vx}" y="${vy}" width="${vw}" height="${vh}" fill="white" mask="url(#m)"/></svg>`
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`
}

function setMask(el: HTMLElement, url: string) {
  el.style.setProperty('mask-image', url)
  el.style.setProperty('-webkit-mask-image', url)
  el.style.setProperty('mask-size', '100% 100%')
  el.style.setProperty('-webkit-mask-size', '100% 100%')
}

function dropPiece(layer: HTMLElement, card: HTMLElement, r: DOMRect, hole: Hole, seed: number, earlier: Hole[] = []) {
  const xs = hole.map(p => p[0]), ys = hole.map(p => p[1])
  const bx = Math.max(0, Math.min(...xs)), by = Math.max(0, Math.min(...ys))
  const bw = Math.min(r.width, Math.max(...xs)) - bx, bh = Math.min(r.height, Math.max(...ys)) - by
  if (bw < 4 || bh < 4) return
  const clip = `path('${pathOf(hole.map(([x, y]) => [x - bx, y - by]))}')`
  const stripH = bh / STRIPS
  // The same burn as the hole's rim, seen from the piece's side (same seed, same card coordinates).
  // Wider bands than the rim: only the inside half lands on the piece, so this gives it the full burn.
  const charUrl = charEdgeUrl(hole, r.height, seed, bx, by, bw, bh, CHAR_BANDS, 1.15)
  // Fire on the edge: two takes that flicker against each other, licking out past the cut.
  const m = Math.max(24, (40 * r.height) / 700)
  // Fire on the edge: two takes that flicker against each other, outside the edge only (not over the
  // piece's own char, nor over earlier holes), that mask baked into the images themselves.
  const flameUrls = [seed + 101, seed + 202].map(sd => charEdgeUrl(hole, r.height, sd, bx - m, by - m, bw + 2 * m, bh + 2 * m, FLAME_BANDS, 1, [hole, ...earlier]))
  // Cutting into an existing hole: only the new part falls (the shape minus every earlier hole).
  const pieceMask = earlier.length ? minusHolesUrl(earlier, bx, by, bw, bh) : null
  const flames: HTMLElement[][] = [[], []]

  // The piece's root sits exactly over the hole.
  const root = document.createElement('div')
  Object.assign(root.style, {
    position: 'absolute', left: `${r.left + bx}px`, top: `${r.top + by}px`, width: `${bw}px`, height: `${bh}px`,
    transformStyle: 'preserve-3d', transformOrigin: '50% 0', willChange: 'transform',
  })
  layer.append(root)
  while (layer.childElementCount > MAX_PIECES) layer.firstElementChild?.remove()

  // A chain of strips: each hangs from the bottom of the one above.
  const strips: HTMLElement[] = []
  const shades: HTMLElement[] = []
  const backShades: HTMLElement[] = []
  let parent: HTMLElement = root
  for (let k = 0; k < STRIPS; k++) {
    const strip = document.createElement('div')
    Object.assign(strip.style, {
      position: 'absolute', left: '0', top: k === 0 ? '0' : `${stripH}px`, width: `${bw}px`, height: `${stripH}px`,
      transformStyle: 'preserve-3d', transformOrigin: '50% 0',
    })
    const win = document.createElement('div') // this strip's slice of the piece (1px overlap hides the seams)
    Object.assign(win.style, { position: 'absolute', left: `${-m}px`, right: `${-m}px`, top: k === 0 ? `${-m}px` : '-1px', bottom: k === STRIPS - 1 ? `${-m}px` : '-1px', overflow: 'hidden' })
    const pieceTop = -k * stripH + (k === 0 ? m : 1) // where the piece's top sits in this window
    const shape = document.createElement('div') // the whole piece, clipped to the cut, shifted to this slice
    Object.assign(shape.style, { position: 'absolute', left: `${m}px`, top: `${pieceTop}px`, width: `${bw}px`, height: `${bh}px`, clipPath: clip, overflow: 'hidden' })
    if (pieceMask) setMask(shape, pieceMask)

    const copy = card.cloneNode(true) as HTMLElement
    copy.querySelectorAll('[id]').forEach(n => n.removeAttribute('id'))
    copy.querySelectorAll('[data-cut-rim]').forEach(n => n.remove())
    copy.removeAttribute('data-card-index')
    // `inset` first: set after left/top it would reset them, and the copy would show the card's corner.
    Object.assign(copy.style, { inset: 'auto', position: 'absolute', left: `${-bx}px`, top: `${-by}px`, width: `${r.width}px`, height: `${r.height}px`, transform: 'none', maskImage: 'none', webkitMaskImage: 'none',
      // The deck engine stacks cards with an inline z-index (and a filter); reset them, so the
      // piece's char edge and shading paint above the copied content, not under it.
      zIndex: '0', filter: 'none' })
    shape.append(copy)
    const char = document.createElement('img')
    char.alt = ''
    char.src = charUrl
    Object.assign(char.style, { position: 'absolute', left: '0', top: '0', width: `${bw}px`, height: `${bh}px` })
    char.style.zIndex = '2' // above the copied card, whose own clip layer sits at z-index 1
    shape.append(char)
    const shade = document.createElement('div') // light and shadow as the strip turns
    Object.assign(shade.style, { position: 'absolute', inset: '0', background: '#000', opacity: '0', zIndex: '3' })
    shape.append(shade)
    win.append(shape)
    // The back of the paper: plain, with the same burnt edge. Its own window, turned
    // round (rotateY 180) with its contents pre-mirrored so the outline lines up; each
    // window hides when it faces away (a clipping window flattens 3D, so the split is here).
    win.style.backfaceVisibility = 'hidden'
    const backWin = document.createElement('div')
    Object.assign(backWin.style, { position: 'absolute', left: `${-m}px`, right: `${-m}px`, top: win.style.top, bottom: win.style.bottom, overflow: 'hidden', transform: 'rotateY(180deg)', backfaceVisibility: 'hidden' })
    const mirror = document.createElement('div')
    Object.assign(mirror.style, { position: 'absolute', inset: '0', transform: 'scaleX(-1)' })
    const backFace = document.createElement('div')
    Object.assign(backFace.style, { position: 'absolute', left: `${m}px`, top: `${pieceTop}px`, width: `${bw}px`, height: `${bh}px`, clipPath: clip, background: '#ebe7df', overflow: 'hidden' })
    if (pieceMask) setMask(backFace, pieceMask)
    const backChar = document.createElement('img')
    backChar.alt = ''
    backChar.src = charUrl
    Object.assign(backChar.style, { position: 'absolute', left: '0', top: '0', width: `${bw}px`, height: `${bh}px` })
    const backShade = document.createElement('div')
    Object.assign(backShade.style, { position: 'absolute', inset: '0', background: '#000', opacity: '0' })
    backFace.append(backChar, backShade)
    mirror.append(backFace)
    backWin.append(mirror)
    backShades.push(backShade)
    // The fire for this strip: its own window with no overlap (overlapping strips would double it into
    // seams), sharing the two images every strip uses, so the ring bends with the paper.
    const fwin = document.createElement('div')
    Object.assign(fwin.style, { position: 'absolute', left: `${-m}px`, right: `${-m}px`, top: k === 0 ? `${-m}px` : '0', bottom: k === STRIPS - 1 ? `${-m}px` : '0', overflow: 'hidden', pointerEvents: 'none' })
    const fTop = -k * stripH + (k === 0 ? m : 0) - m
    flameUrls.forEach((url, i) => {
      const f = document.createElement('img')
      f.alt = ''
      f.src = url
      Object.assign(f.style, { position: 'absolute', left: '0', top: `${fTop}px`, width: `${bw + 2 * m}px`, height: `${bh + 2 * m}px`, opacity: '0' })
      fwin.append(f)
      flames[i].push(f)
    })
    strip.append(win, backWin, fwin)
    parent.append(strip)
    strips.push(strip)
    shades.push(shade)
    parent = strip
  }

  // The fall (restored, 28 Nov 2026: the first version, before the feather-fall
  // iterations). Faked, tuned by hand: a pop toward the viewer, then gravity, sway
  // and flutter; it tilts and curls forward towards the audience, grows as it comes
  // into the foreground and darkens out of the stage light.
  const rnd = (a: number, b: number) => a + Math.random() * (b - a)
  const side = Math.random() < 0.5 ? -1 : 1
  // A slightly heavier sheet (a few more grams): sways and spins a little less.
  const sway = rnd(0.9, 1.3), swayAmp = rnd(32, 72) * side, spin = rnd(7, 15) * side
  const curl = rnd(8, 13), flutter = rnd(2.2, 3.4)
  const t0 = performance.now()
  let vy = 0, y = 0, last = t0, released = false
  const tick = (now: number) => {
    const t = (now - t0) / 1000
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    const pop = Math.min(1, t / 0.18)          // a quick pop free…
    const freed = Math.max(0, t - 0.1)         // …and it starts to fall almost at once
    if (freed > 0) {
      if (!released) { vy = 320; released = true } // it breaks free already moving: no slow ease-in
      vy += 1150 * dt; vy *= 0.989; y += vy * dt
    } // gravity, softened by air (a heavier sheet: less so)
    const x = swayAmp * Math.sin(freed * sway * 2) * Math.min(1, freed)
    const near = Math.min(1, freed / 1.4) // how far into the foreground it has come
    const z = 60 * Math.sin(pop * Math.PI / 2) + 220 * near // comes towards the audience
    const tilt = 34 * Math.min(1, freed * 1.2) + 8 * Math.sin(freed * flutter * 2.1) // the bottom swings towards you
    const rz = spin * Math.sin(freed * sway * 2 + 0.6) * Math.min(1, freed)
    root.style.transform = `translate3d(${x}px, ${y}px, ${z}px) rotateX(${tilt}deg) rotateZ(${rz}deg) scale(${1 + 0.04 * pop + 0.12 * near})`
    // Out of the stage light: it darkens as soon as it leaves the slide, and more as it comes forward.
    const dark = 0.35 * Math.min(1, freed / 0.7)
    // The fire on its edge flickers, and dies as the piece cools in the air.
    const fire = Math.max(0, 1 - freed / 1.8)
    for (const f of flames[0]) f.style.opacity = String(fire * (0.55 + 0.45 * Math.sin(t * 17)))
    for (const f of flames[1]) f.style.opacity = String(fire * (0.55 + 0.45 * Math.sin(t * 23 + 1.7)))
    // The bend: each strip turns a little more than the one above, breathing as it falls.
    const bend = curl * Math.min(1, freed * 1.5) * (0.65 + 0.35 * Math.sin(freed * flutter * 3 + 1))
    for (let k = 0; k < strips.length; k++) {
      if (k > 0) strips[k].style.transform = `rotateX(${bend}deg)` // curls forward, towards the audience
      const o = String(Math.min(0.8, dark + Math.min(0.35, (bend * k) / 120)))
      shades[k].style.opacity = o
      backShades[k].style.opacity = o
    }
    // Done (off the bottom, timed out) or dropped (cap, unmount): remove it and stop the loop.
    if (root.isConnected && y < window.innerHeight + 200 && t < 6) requestAnimationFrame(tick)
    else root.remove()
  }
  requestAnimationFrame(tick)
}
