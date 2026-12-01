/**
 * The page burn (Shift+X): a whole page burning away from a random corner or side, in raster.
 *
 * The page is a grid of cells over a grey-tone turbulence map. A light tone burns fast, a dark
 * tone slowly: the tone is the pace. From where it starts, every cell gets the time the fire reaches it
 * along the quickest route through the tones (Dijkstra over the grid), the way a burn creeps
 * through paper of uneven thickness. Nothing about the front's shape is drawn: it is whatever the
 * map makes of it. Each frame reads that arrival-time field against the clock:
 *   - burnt through (the hole): reached more than CHAR_S ago
 *   - char: reached within CHAR_S
 *   - flame: reached within FLAME_S, brightest at the front
 *   - scorch: about to be reached (within SCORCH_S)
 */

import { turbulence } from './noise'

/** Seconds a cell stays charred paper after the fire reaches it, before it is gone. */
const CHAR_S = 0.16
/** Seconds a cell keeps burning after the fire reaches it. */
const FLAME_S = 0.16
/** Seconds of light scorch ahead of the front. */
const SCORCH_S = 0.55
/** Average pace, in page heights a second (before the tones speed it up or slow it down). */
const PACE = 0.42

const NB: Array<[number, number, number]> = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]]

export class PageBurn {
  /** The card in window px. */
  readonly x0: number
  readonly y0: number
  readonly bw: number
  readonly bh: number
  readonly gw: number
  readonly gh: number
  readonly cell: number
  /** Which way the burn travels, sideways: -1 left, 0 straight up or down, 1 right (the draft leans with it). */
  readonly dirX: number
  /** Arrival time per cell (Infinity: not reached yet, as far as worked out). */
  private T: Float32Array
  private maxT = 0
  t = 0
  /** Pace per cell, worked out the first time the fire comes near it (NaN: not yet). */
  private speed: Float32Array
  private tone: (k: number) => number
  // The arrival times are worked out lazily, in time order (Dijkstra pops cells in the order the
  // fire reaches them), only a little ahead of the clock: no stall when the page is set alight.
  private heap: Int32Array
  private key: Float32Array
  private size = 0
  private flame: HTMLCanvasElement
  private char: HTMLCanvasElement
  private paper: HTMLCanvasElement
  private flameImg: ImageData
  private charImg: ImageData
  private paperImg: ImageData

  constructor(box: [number, number, number, number], H: number) {
    const [x0, y0, x1, y1] = box
    this.x0 = x0; this.y0 = y0; this.bw = x1 - x0; this.bh = y1 - y0
    this.cell = Math.max(3, Math.round(H / 260))
    this.gw = Math.max(2, Math.ceil((x1 - x0) / this.cell))
    this.gh = Math.max(2, Math.ceil((y1 - y0) / this.cell))
    const { gw, gh, cell } = this
    const n = gw * gh

    // Where it starts: one of the four corners, or a random spot along one of the four sides.
    const r = Math.random(), along = 0.15 + 0.7 * Math.random()
    const [ou, ov] = r < 0.5
      ? [[0, 1], [1, 1], [0, 0], [1, 0]][Math.floor(r * 8)]
      : [[along, 1], [along, 0], [0, along], [1, along]][Math.floor((r - 0.5) * 8)]
    const si = Math.min(gw - 1, Math.round(ou * (gw - 1))), sj = Math.min(gh - 1, Math.round(ov * (gh - 1)))
    // It leans across the page: from a corner toward the opposite one, from a side straight across.
    const lx = ou === 0 ? 1 : ou === 1 ? -1 : 0, ly = ov === 0 ? 1 : ov === 1 ? -1 : 0
    const ll = Math.hypot(lx, ly) || 1
    this.dirX = lx

    // The tone map: broad patches (where it races and where it stalls) over fine grain (ragged edges).
    // Pace per cell: dark tones nearly stop it, light ones let it run.
    const seed = Math.random() * 100
    this.speed = new Float32Array(n).fill(NaN)
    this.tone = (k: number) => {
      const i = k % gw, j = (k - i) / gw
      const px = (i * cell) / H, py = (j * cell) / H
      const tone = 0.6 * turbulence(px * 4 + seed, py * 4 - seed) + 0.4 * turbulence(px * 15 - seed, py * 15 + seed)
      const s = Math.min(1, Math.max(0, (tone - 0.3) / 0.45))
      const dx = i - si, dy = j - sj, len = Math.hypot(dx, dy) || 1
      const lean = 0.8 + 0.4 * ((dx * lx + dy * ly) / (len * ll))
      return (0.15 + 2.4 * Math.pow(s, 1.5)) * lean * ((PACE * H) / cell) // cells per second
    }

    this.T = new Float32Array(n).fill(Infinity)
    this.heap = new Int32Array(n * 8 + 16) // every relaxation can push once
    this.key = new Float32Array(n * 8 + 16)
    const startCell = sj * gw + si
    this.T[startCell] = 0
    this.push(startCell, 0)
    this.advance(SCORCH_S + 0.15)

    const mk = () => { const c = document.createElement('canvas'); c.width = gw; c.height = gh; return c }
    this.flame = mk(); this.char = mk(); this.paper = mk()
    const ctx = (c: HTMLCanvasElement) => c.getContext('2d')!
    this.flameImg = ctx(this.flame).createImageData(gw, gh)
    this.charImg = ctx(this.char).createImageData(gw, gh)
    this.paperImg = ctx(this.paper).createImageData(gw, gh)
  }

  private speedAt(k: number) {
    let v = this.speed[k]
    if (v !== v) v = this.speed[k] = this.tone(k) // NaN: first time near this cell
    return v
  }

  private push(idx: number, k: number) {
    const { heap, key } = this
    let c = this.size++
    while (c > 0) {
      const p = (c - 1) >> 1
      if (key[p] <= k) break
      heap[c] = heap[p]; key[c] = key[p]; c = p
    }
    heap[c] = idx; key[c] = k
  }

  private pop() {
    const { heap, key } = this
    const top = heap[0], lastI = heap[--this.size], lastK = key[this.size]
    const size = this.size
    let c = 0
    for (;;) {
      let l = 2 * c + 1
      if (l >= size) break
      if (l + 1 < size && key[l + 1] < key[l]) l++
      if (key[l] >= lastK) break
      heap[c] = heap[l]; key[c] = key[l]; c = l
    }
    heap[c] = lastI; key[c] = lastK
    return top
  }

  /** Work out every arrival up to time `until` (cells after that are not drawn yet anyway). */
  private advance(until: number) {
    const { T, gw, gh } = this
    while (this.size > 0 && this.key[0] <= until) {
      const k0 = this.key[0]
      const idx = this.pop()
      if (k0 > T[idx]) continue // a stale entry
      if (k0 > this.maxT) this.maxT = k0
      const i = idx % gw, j = (idx - i) / gw
      const si = this.speedAt(idx)
      for (const [di, dj, d] of NB) {
        const ni = i + di, nj = j + dj
        if (ni < 0 || nj < 0 || ni >= gw || nj >= gh) continue
        const nidx = nj * gw + ni
        const t = T[idx] + (2 * d) / (si + this.speedAt(nidx))
        if (t < T[nidx]) { T[nidx] = t; this.push(nidx, t) }
      }
    }
  }

  /** Everything has burnt and the last char is gone. */
  get done() { return this.size === 0 && this.t > this.maxT + CHAR_S + 0.3 }

  step(dts: number) {
    this.t += dts
    this.advance(this.t + SCORCH_S + 0.15)
  }

  /**
   * Draw this frame's flame source (blue, onto the fire mask) and char/scorch (grey, onto the char
   * mask), both in window px.
   */
  draw(mask: CanvasRenderingContext2D, charCtx: CanvasRenderingContext2D) {
    const { T, t, bw, bh, gw, cell } = this
    const f = this.flameImg.data, c = this.charImg.data
    const u = cell / this.bh // noise scale: per page height
    for (let k = 0, p = 0; k < T.length; k++, p += 4) {
      const a = t - T[k] // seconds since the fire got here (negative: not yet)
      // Flames come from a thin hot line at the front, flickering along it: tongues, not a slab.
      let fl = 0
      if (a >= 0 && a < FLAME_S) {
        const i = k % gw, j = (k - i) / gw
        const lick = Math.max(0, (turbulence(i * u * 9 + t * 1.3, j * u * 9 - t * 2.1) - 0.32) / 0.68)
        fl = (1 - a / FLAME_S) * Math.min(1, 0.15 + 1.6 * lick)
      }
      f[p] = 0; f[p + 1] = 0; f[p + 2] = Math.round(255 * fl); f[p + 3] = 255
      const ch = a >= 0 ? (a < CHAR_S ? 255 : 0) : a > -SCORCH_S ? Math.round(107 * (1 + a / SCORCH_S)) : 0
      c[p] = c[p + 1] = c[p + 2] = ch; c[p + 3] = 255
    }
    this.flame.getContext('2d')!.putImageData(this.flameImg, 0, 0)
    this.char.getContext('2d')!.putImageData(this.charImg, 0, 0)
    // Stretched over the card exactly as the paper mask is, so fire, char and hole line up.
    mask.save(); mask.globalCompositeOperation = 'lighter'; mask.imageSmoothingEnabled = true
    mask.drawImage(this.flame, this.x0, this.y0, bw, bh); mask.restore()
    charCtx.save(); charCtx.globalCompositeOperation = 'lighten'; charCtx.imageSmoothingEnabled = true
    charCtx.drawImage(this.char, this.x0, this.y0, bw, bh); charCtx.restore()
  }

  /**
   * The paper still standing, as an image for the card's mask (opaque = paper, clear = gone), or
   * null when it hasn't changed since the last one (encoding an image is the costly part).
   */
  paperUrl(): string | null {
    const { T, t } = this
    const d = this.paperImg.data
    let changed = false
    for (let k = 0, p = 0; k < T.length; k++, p += 4) {
      const a = t - T[k] - CHAR_S // > 0: burnt through
      const v = a > 0 ? 0 : a > -0.08 ? Math.round((255 * -a) / 0.08) : 255
      if (d[p + 3] !== v || d[p] !== 255) { changed = true; d[p] = d[p + 1] = d[p + 2] = 255; d[p + 3] = v }
    }
    if (!changed) return null
    this.paper.getContext('2d')!.putImageData(this.paperImg, 0, 0)
    return this.paper.toDataURL()
  }
}
