/**
 * The fire a laser cut leaves behind: when a hole is cut, its edge keeps burning after the blade
 * has moved on and eats into the paper. Each fire is the hole's outline (a few dozen anchors);
 * every anchor's front creeps outward at a speed read from a turbulence map where it has got to
 * (hot patches race, cold ones stall, and the map drifts, so a stall can flare up again). The more
 * of the edge that burns, the hotter the fire and the faster it moves; then it burns out.
 *
 * It draws into SaberFx's masks: flame source (blue) into the fire mask, char and scorch (grey)
 * into the char mask. The hole opens up behind the front (see `burntOutlines`, for the card's
 * mask). Nothing burns where the paper is gone: an edge that a later cut took away, or that
 * reaches the card's edge, goes out.
 */

import { turbulence } from './noise'

/** reach: per anchor, how far its burning front has travelled out (px, only grows); seed: its own turbulence map. */
type Fire = { rim: Array<[number, number]>; cx: number; cy: number; reach: number[]; act: number[]; seed: number; heat: number; age: number; life: number; holeId: number; burnt: number[]; dead: boolean[]; grown: boolean; box: [number, number, number, number] }
/** s: the light scorch round a fire fades after it; the char stays. */
const HALO_FADE = 6
/** Burning holes at once (burnt-out ones keep their char, and don't count). */
const MAX_FIRES = 6

/**
 * The outline as it is drawn: the fire runs on a few dozen anchors, but straight lines between them
 * read as vector art. A smooth curve through them (Catmull-Rom, a point every few px), roughened by
 * fine noise fixed to the paper, so the edge is ragged at small scale like real burnt paper.
 * `rough` (per anchor, 0..1) is how much each part is roughened: a fresh clean cut stays clean
 * and turns ragged as the fire eats into it, instead of snapping.
 */
function organic(pts: Array<[number, number]>, H: number, seed: number, rough?: number[]): Array<[number, number]> {
  const n = pts.length
  if (n < 3) return pts
  const step = Math.max(2, H / 300), amp = H * 0.012, sc = 26 / H
  const out: Array<[number, number]> = []
  const w: number[] = []
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i + n - 1) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n]
    const r1 = rough ? rough[i] : 1, r2 = rough ? rough[(i + 1) % n] : 1
    const k = Math.max(1, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step))
    for (let j = 0; j < k; j++) {
      const t = j / k, t2 = t * t, t3 = t2 * t
      const x = 0.5 * (2 * p1[0] + (p2[0] - p0[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (3 * p1[0] - p0[0] - 3 * p2[0] + p3[0]) * t3)
      const y = 0.5 * (2 * p1[1] + (p2[1] - p0[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (3 * p1[1] - p0[1] - 3 * p2[1] + p3[1]) * t3)
      out.push([x, y])
      w.push(r1 + (r2 - r1) * t)
    }
  }
  // Roughen along the normal: noise sampled where the point is on the paper.
  const m = out.length
  return out.map(([x, y], i) => {
    const [ax, ay] = out[(i + m - 1) % m], [bx, by] = out[(i + 1) % m]
    const tx = bx - ax, ty = by - ay, tl = Math.hypot(tx, ty) || 1
    const d = (turbulence(x * sc + seed, y * sc - seed) - 0.45) * 2 * amp * w[i]
    return [x - (ty / tl) * d, y + (tx / tl) * d]
  })
}

/** Even-odd point-in-polygon test. */
function inPoly(x: number, y: number, poly: Array<[number, number]>) {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j]
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

export class HoleFires {
  private fires: Fire[] = []
  /** Every open hole (px), burning or not: a fire's edge that ends up inside another hole has no paper left, so it goes out. */
  private openAreas: Array<{ id: number; poly: Array<[number, number]> }> = []
  /** Scratch canvas for one fire's area at a time (window px, the same size as the masks). */
  private scratch = document.createElement('canvas')
  private sctx = this.scratch.getContext('2d')!
  private W = 1
  private H = 1

  /** The masks' size (px). */
  fit(W: number, H: number) {
    this.W = W; this.H = H
    this.scratch.width = W; this.scratch.height = H
  }

  /** Any hole cut (burning or not)? */
  get hasHoles() { return this.openAreas.length > 0 }
  /** Anything to draw (burning, or char left behind)? */
  get any() { return this.fires.length > 0 }
  /** Anything still burning? */
  get burning() { return this.fires.some(f => f.heat > 0) }
  /** Still changing on screen (burning, or its halo still fading)? */
  get alive() { return this.fires.some(f => f.heat > 0 || f.age < f.life + HALO_FADE) }

  /** A hole was cut (`loop`, 0..1 of the window) on the card at `box`: its edge catches fire. */
  ignite(loop: Array<[number, number]>, holeId: number, box: [number, number, number, number]) {
    const { W, H } = this
    if (loop.length < 3) return
    this.openAreas.push({ id: holeId, poly: loop.map(([x, y]) => [x * W, y * H] as [number, number]) })
    if (this.fires.filter(f => f.heat > 0).length >= MAX_FIRES) return
    let cx = 0, cy = 0
    for (const [x, y] of loop) { cx += x; cy += y }
    cx /= loop.length; cy /= loop.length
    const seed = Math.random() * 100 // a different burn for every hole
    this.fires.push({
      rim: loop.map(([x, y]) => [x * W, y * H] as [number, number]),
      cx: cx * W, cy: cy * H,
      reach: loop.map(() => 0), act: loop.map(() => 0), seed,
      heat: 0.45, age: 0, life: 8 + Math.random() * 6,
      holeId, burnt: loop.map(() => 0), dead: loop.map(() => false), grown: false,
      box: [box[0] * W, box[1] * H, box[2] * W, box[3] * H], // the card: there is no paper past its edge
    })
  }

  clear() {
    this.fires = []
    this.openAreas = []
  }

  /** How far the paper has burnt through, per anchor (px): the hole opens up to here. */
  private burntPoly(f: Fire) {
    return organic(f.rim.map(([x, y], i) => {
      const dx = x - f.cx, dy = y - f.cy, len = Math.hypot(dx, dy) || 1
      return [x + (dx / len) * f.burnt[i], y + (dy / len) * f.burnt[i]] as [number, number]
    }), this.H, f.seed, f.burnt.map(b => Math.min(1, b / (this.H * 0.02))))
  }

  /** Fill every open hole into `ctx` (used with destination-out: nothing burns where there is no paper). */
  fillHoles(ctx: CanvasRenderingContext2D) {
    // One fill per hole: in a single path, two holes drawn in opposite directions would cancel where
    // they overlap (an island of scorch in the empty hole). Separate fills always add up.
    for (const { poly } of this.openAreas) {
      ctx.beginPath()
      poly.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
      ctx.closePath()
      ctx.fill()
    }
  }

  /** The burnt-through outlines (0..1 of the window) that grew since the last call, for the cut-out to open up. */
  burntOutlines(): Array<{ id: number; poly: Array<[number, number]> }> {
    return this.fires.filter(f => f.grown).map(f => {
      f.grown = false
      return { id: f.holeId, poly: this.burntPoly(f).map(([x, y]) => [x / this.W, y / this.H] as [number, number]) }
    })
  }

  /** Calm air over each burning hole (x, y, radius in sim uv, strength), up to `slots`: paper flames swirl less. */
  calmZones(full: number, slots: number): number[][] {
    const { W, H } = this
    return this.fires.filter(f => f.heat > 0).slice(0, slots).map(f => {
      let rad = 0, reach = 0
      for (let j = 0; j < f.rim.length; j++) { rad = Math.max(rad, Math.hypot(f.rim[j][0] - f.cx, f.rim[j][1] - f.cy)); reach = Math.max(reach, f.reach[j]) }
      return [f.cx / W, 1 - f.cy / H, (rad + reach + full) / H, 1]
    })
  }

  /** The fire's front, per anchor: [x, y, how far out]. */
  private firePoly(f: Fire) {
    return f.rim.map(([x, y], i) => {
      const dx = x - f.cx, dy = y - f.cy, len = Math.hypot(dx, dy) || 1
      const o = f.reach[i]
      return [x + (dx / len) * o, y + (dy / len) * o, o] as [number, number, number]
    })
  }

  /**
   * Fill a fire's area (`q`) minus every hole on the scratch canvas, then composite it onto `dst`,
   * only within the area's bounding box and never past the card's edge.
   */
  private region(f: Fire, q: Array<[number, number, number]>, style: string, dst: CanvasRenderingContext2D) {
    const { W, H } = this
    let x0 = W, y0 = H, x1 = 0, y1 = 0
    for (const [x, y] of q) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y) }
    const pad = Math.ceil(H * 0.02) + 2 // room for the curve and the ragged edge (see organic)
    x0 = Math.max(f.box[0], Math.floor(x0) - pad); y0 = Math.max(f.box[1], Math.floor(y0) - pad)
    x0 = Math.floor(x0); y0 = Math.floor(y0)
    const bw = Math.floor(Math.min(f.box[2], Math.ceil(x1) + pad)) - x0, bh = Math.floor(Math.min(f.box[3], Math.ceil(y1) + pad)) - y0
    if (bw <= 0 || bh <= 0) return
    const tc = this.sctx
    tc.globalCompositeOperation = 'source-over'
    tc.clearRect(x0, y0, bw, bh)
    tc.fillStyle = style
    tc.beginPath(); organic(q.map(([x, y]) => [x, y] as [number, number]), H, f.seed, q.map(([, , o]) => Math.min(1, o / (H * 0.02)))).forEach(([x, y], i) => (i ? tc.lineTo(x, y) : tc.moveTo(x, y))); tc.closePath(); tc.fill()
    tc.globalCompositeOperation = 'destination-out'
    tc.fillStyle = '#000'
    this.fillHoles(tc) // no paper there any more (this hole's burnt-through part, and every other hole)
    tc.globalCompositeOperation = 'source-over'
    dst.drawImage(this.scratch, x0, y0, bw, bh, x0, y0, bw, bh)
  }

  /**
   * Move every fire on by `dts` seconds and draw its flame into `mask` (blue). `full` is the cut's
   * width (px): the band of burning paper behind the front scales with it.
   */
  step(mask: CanvasRenderingContext2D, dts: number, full: number) {
    const { H } = this
    const maxReach = 0.125 * H
    // A burning front that has ended up inside another hole (a later cut took that edge away,
    // or this ring's edge runs through an older hole) has no paper to burn: it goes out for good.
    // Likewise a front that has reached the edge of the card.
    for (const f of this.fires) {
      if (f.heat <= 0) continue
      const others = this.openAreas.filter(a => a.id !== f.holeId)
      const [bx0, by0, bx1, by1] = f.box
      for (let i = 0; i < f.rim.length; i++) {
        if (f.dead[i]) continue
        const [x, y] = f.rim[i]
        const dx = x - f.cx, dy = y - f.cy, len = Math.hypot(dx, dy) || 1
        const o = f.reach[i] + 2
        const px = x + (dx / len) * o, py = y + (dy / len) * o
        if (px < bx0 + 1.5 || py < by0 + 1.5 || px > bx1 - 1.5 || py > by1 - 1.5 || others.some(a => inPoly(px, py, a.poly))) { f.dead[i] = true; f.act[i] = 0 }
      }
    }
    for (const f of this.fires) {
      f.age += dts
      const n = f.rim.length
      let active = 0
      if (f.heat > 0) {
        const inc = new Array<number>(n).fill(0)
        for (let i = 0; i < n; i++) {
          if (f.dead[i]) continue
          const [x, y] = f.rim[i]
          const dx = x - f.cx, dy = y - f.cy, len = Math.hypot(dx, dy) || 1
          const fx = (x + (dx / len) * f.reach[i]) / H, fy = (y + (dy / len) * f.reach[i]) / H
          const t = turbulence(fx * 6 + f.seed, fy * 6 + f.seed + f.age * 0.12)
          const acc = Math.pow(Math.max(0, (t - 0.4) / 0.6), 1.3) // cold spots: 0, it stalls there
          inc[i] = 0.085 * acc * H * f.heat * dts
          f.act[i] += (acc - f.act[i]) * Math.min(1, 6 * dts) // how actively it is burning here, smoothed
          active += acc
        }
        // A little smoothing between neighbours, so lobes are rounded tongues, not spikes.
        for (let i = 0; i < n; i++) {
          if (f.dead[i]) continue
          const v = 0.5 * inc[i] + 0.25 * (inc[(i + n - 1) % n] + inc[(i + 1) % n])
          f.reach[i] = Math.min(maxReach, f.reach[i] + v)
        }
        active /= n
      }
      if (f.age < f.life) f.heat = Math.min(1, f.heat + 0.25 * f.heat * (0.3 + 4 * active) * dts)
      else f.heat = Math.max(0, f.heat - 0.35 * dts)
    }
    // How far the paper has burnt through, per anchor: the burning front minus a band, and it never
    // goes back. The hole opens up to here; the flames and char live in the band beyond it.
    const band = full * 0.9
    for (const f of this.fires) {
      if (f.heat <= 0) continue
      const q = this.firePoly(f)
      for (let i = 0; i < q.length; i++) {
        const b = q[i][2] - band
        if (b > f.burnt[i] + 0.5) { f.burnt[i] = b; f.grown = true }
      }
      if (f.grown) { const a = this.openAreas.find(o => o.id === f.holeId); if (a) a.poly = this.burntPoly(f) }
      // Flame over the burning lobes…
      mask.globalCompositeOperation = 'lighter'
      this.region(f, q, `rgb(0,0,${Math.round(255 * 0.1 * f.heat)})`, mask)
      // …brightest along their advancing outer edge.
      mask.lineCap = 'round'
      mask.lineJoin = 'round'
      mask.lineWidth = full * 0.5
      for (let i = 0; i < q.length; i++) {
        const j = (i + 1) % q.length
        const act = 0.5 * (f.act[i] + f.act[j]) // flames only where the front is moving, brighter the faster
        if (act < 0.04 || f.dead[i] || f.dead[j]) continue
        mask.strokeStyle = `rgb(0,0,${Math.round(255 * Math.min(1, 1.1 * act) * f.heat)})`
        mask.beginPath(); mask.moveTo(q[i][0], q[i][1]); mask.lineTo(q[j][0], q[j][1]); mask.stroke()
      }
    }
  }

  /** Draw the char (the burning band, kept) and the scorch halo round it into the char mask `cc`. */
  drawChar(cc: CanvasRenderingContext2D, full: number) {
    for (const f of this.fires) {
      cc.globalCompositeOperation = 'lighten'
      // The brown scorched halo beyond the burning edge: a wider, softer zone (it renders as the
      // yellowing and light-brown bands), widest where it burns, a faint scorch along the rest.
      const q = this.firePoly(f)
      // The halo breathes with the fire and fades after it; only the char itself stays.
      const haloFade = f.age < f.life ? 1 : Math.max(0, 1 - (f.age - f.life) / HALO_FADE)
      const halo = full * (0.9 + 1.1 * Math.max(0, f.heat))
      const outer = q.map(([, , o], i) => {
        const [rx, ry] = f.rim[i]
        const dx = rx - f.cx, dy = ry - f.cy, len = Math.hypot(dx, dy) || 1
        const reach = Math.max(o, f.burnt[i]) + halo * (o > 1 ? 1 : 0.45)
        return [rx + (dx / len) * reach, ry + (dy / len) * reach, o] as [number, number, number]
      })
      if (haloFade > 0) { const hv = Math.round(107 * haloFade); this.region(f, outer, `rgb(${hv},${hv},${hv})`, cc) }
      // The char itself, right at the burning band.
      this.region(f, q, '#fff', cc)
    }
  }
}
