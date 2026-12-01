/**
 * Turbulent value noise in 0..1, a few octaves: the grey-tone field every burn reads (where a
 * laser hole's fire races or stalls, the page burn's pace, the ragged edges).
 */

function hash2(x: number, y: number) { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s) }
function vnoise(x: number, y: number) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy)
  const a = hash2(ix, iy), b = hash2(ix + 1, iy), c = hash2(ix, iy + 1), d = hash2(ix + 1, iy + 1)
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy
}
export function turbulence(x: number, y: number) {
  let v = 0, amp = 0.5, f = 1
  for (let o = 0; o < 4; o++) { v += amp * Math.abs(vnoise(x * f, y * f) * 2 - 1); f *= 2.1; amp *= 0.5 }
  return v / 0.9375
}
