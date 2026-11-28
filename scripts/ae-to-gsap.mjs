#!/usr/bin/env node
/**
 * ae-to-gsap — After Effects (Bodymovin/Lottie JSON) → GSAP timeline module.
 *
 *   node scripts/ae-to-gsap.mjs <comp.json> [out.ts] [--name cardPush]
 *
 * The method is the one the UX Nordic card-push transition was hand-derived with
 * (see packages/slideware/src/engine/transition-presets.ts):
 *   out-tangent of the start keyframe → (o.x, o.y)
 *   in-tangent  of the end keyframe   → (i.x, i.y)
 *   cubic-bezier(o.x, o.y, i.x, i.y)  → CustomEase "M0,0 C o.x,o.y i.x,i.y 1,1"
 * Every keyframe pair becomes one tween placed at its AE time, so multi-segment
 * curves and staggered properties survive exactly.
 *
 * Mapping (AE → CSS/GSAP). AE pixels are used as CSS px on the 1920x1080 stage.
 *   Position x/y        → x / y   (relative to the first keyframe: AE uses absolute comp coords)
 *   Position z          → z       (AE +z = away from camera = CSS −translateZ, so negated)
 *   X/Y/Z Rotation, Orientation → rotationX / rotationY / rotation
 *   Scale (%)           → scaleX / scaleY (÷100)
 *   Opacity (%)         → opacity (÷100)
 *   Gaussian/Fast blur  → filter blur(px) (only if exported as an effect with keyframes)
 *
 * Output is a starting point, not gospel: AE's 3D camera perspective differs from
 * CSS `perspective`, so z values often need a tune by eye — keep that tuning in the
 * generated file's constants, never in the AE comp.
 *
 * Export from AE with Bodymovin (or LottieFiles): "Standard", no assets, and
 * pre-comp the animated layers so each one is a single transform stack.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { basename } from 'node:path'

const args = process.argv.slice(2)
const src = args.find(a => a.endsWith('.json'))
if (!src) {
  console.error('usage: ae-to-gsap <comp.json> [out.ts] [--name presetName]')
  process.exit(1)
}
const out = args.find(a => a.endsWith('.ts'))
const nameIdx = args.indexOf('--name')
const presetName = nameIdx >= 0 ? args[nameIdx + 1] : camel(basename(src, '.json'))

const comp = JSON.parse(readFileSync(src, 'utf8'))
if (!comp.layers || comp.fr === undefined) {
  console.error('Not a Lottie/Bodymovin file (no fr/layers). Export with Bodymovin.')
  process.exit(1)
}
const fr = comp.fr
const r3 = n => Math.round(n * 1000) / 1000
const first = v => (Array.isArray(v) ? v[0] : v)

/** Turn one animated Lottie property into segments: [{t0,t1,v0,v1,ease}] */
function segments(prop) {
  if (!prop || prop.a !== 1 || !Array.isArray(prop.k)) return []
  const ks = prop.k
  const segs = []
  for (let i = 0; i < ks.length - 1; i++) {
    const a = ks[i], b = ks[i + 1]
    const v0 = a.s, v1 = b.s ?? a.e // old Bodymovin stores end value on `e`
    if (v0 === undefined || v1 === undefined) continue
    const o = a.o ?? { x: 0.167, y: 0.167 }
    const ii = a.i ?? b.i ?? { x: 0.833, y: 0.833 }
    const hold = a.h === 1
    segs.push({
      t0: a.t / fr,
      t1: b.t / fr,
      v0, v1,
      ease: hold ? 'steps(1)' : `M0,0 C${r3(first(o.x))},${r3(first(o.y))} ${r3(first(ii.x))},${r3(first(ii.y))} 1,1`,
    })
  }
  return segs
}

const tracks = []
for (const layer of comp.layers) {
  const ks = layer.ks ?? {}
  const name = layer.nm ?? `layer${layer.ind}`
  const add = (gsapProp, segs, map) => {
    const mapped = segs.map(s => ({ ...s, v0: map(s.v0), v1: map(s.v1) })).filter(s => s.v0 !== s.v1)
    if (mapped.length) tracks.push({ layer: name, prop: gsapProp, segs: mapped })
  }
  // Position — combined or separated dimensions
  if (ks.p?.s) {
    const x0 = first(ks.p.x?.k?.[0]?.s ?? ks.p.x?.k)
    const y0 = first(ks.p.y?.k?.[0]?.s ?? ks.p.y?.k)
    add('x', segments(ks.p.x), v => r3(first(v) - x0))
    add('y', segments(ks.p.y), v => r3(first(v) - y0))
    if (ks.p.z) add('z', segments(ks.p.z), v => r3(-first(v)))
  } else if (ks.p) {
    const p0 = ks.p.a === 1 ? ks.p.k[0].s : ks.p.k
    for (const [i, axis] of ['x', 'y', 'z'].entries()) {
      const segs = segments(ks.p).filter(s => s.v0[i] !== s.v1[i])
      add(axis, segs, v => r3(axis === 'z' ? -(v[i] ?? 0) : v[i] - p0[i]))
    }
  }
  if (ks.or) {
    add('rotationX', segments(ks.or), v => r3(v[0]))
    add('rotationY', segments(ks.or), v => r3(v[1]))
  }
  add('rotationX', segments(ks.rx), v => r3(first(v)))
  add('rotationY', segments(ks.ry), v => r3(first(v)))
  add('rotation', segments(ks.rz ?? ks.r), v => r3(first(v)))
  if (ks.s) {
    add('scaleX', segments(ks.s), v => r3(v[0] / 100))
    add('scaleY', segments(ks.s), v => r3(v[1] / 100))
  }
  add('opacity', segments(ks.o), v => r3(first(v) / 100))
  for (const ef of layer.ef ?? []) {
    if (!/blur/i.test(ef.nm ?? '')) continue
    const blur = ef.ef?.find(p => /blurriness/i.test(p.nm ?? ''))?.v
    add('blur', segments(blur), v => r3(first(v)))
  }
}

if (!tracks.length) {
  console.error('No animated transform properties found. Pre-comp and keyframe the layers you want.')
  process.exit(1)
}

const start = Math.min(...tracks.flatMap(t => t.segs.map(s => s.t0)))
const end = Math.max(...tracks.flatMap(t => t.segs.map(s => s.t1)))
const layers = [...new Set(tracks.map(t => t.layer))]

let code = `// Generated by scripts/ae-to-gsap.mjs from ${basename(src)} — ${fr} fps, ${r3(start)}s → ${r3(end)}s.
// Re-generate rather than hand-edit the curves; tune distances in TUNE below.
import { gsap } from 'gsap'
import { CustomEase } from 'gsap/CustomEase'

gsap.registerPlugin(CustomEase)

/** Hand-tuning knobs. AE perspective ≠ CSS perspective — adjust z by eye here. */
export const TUNE = { zScale: 1, timeScale: 1 }

/** Layers in the comp, in order. Map each to an element when you call build(). */
export const LAYERS = ${JSON.stringify(layers)} as const
export type LayerName = (typeof LAYERS)[number]

export const DURATION = ${r3(end - start)}

let n = 0
const ease = (path: string) => (path.startsWith('steps') ? path : CustomEase.create(\`${presetName}-\${n++}\`, path))

/**
 * Add the AE motion to a timeline at \`at\`. Pass an element per layer name.
 * Works as a TransitionPreset.buildTimeline body (map outgoing/incoming cards
 * to the two layers) or inside an in-slide build.
 */
export function build(
  tl: gsap.core.Timeline,
  targets: Partial<Record<LayerName, Element | null>>,
  at = 0,
): gsap.core.Timeline {
  const T = TUNE.timeScale
`
for (const t of tracks) {
  for (const s of t.segs) {
    const val = v => (t.prop === 'z' ? `${v} * TUNE.zScale` : t.prop === 'blur' ? `'blur(' + ${v} + 'px)'` : v)
    const key = t.prop === 'blur' ? 'filter' : t.prop
    code += `  if (targets[${JSON.stringify(t.layer)}]) tl.fromTo(targets[${JSON.stringify(t.layer)}]!, { ${key}: ${val(s.v0)} }, { ${key}: ${val(s.v1)}, duration: ${r3(s.t1 - s.t0)} * T, ease: ease('${s.ease}'), immediateRender: false }, at + ${r3(s.t0 - start)} * T)\n`
  }
}
code += `  return tl\n}\n`

if (out) {
  writeFileSync(out, code)
  console.log(`✓ ${tracks.length} tracks, ${layers.length} layers → ${out}`)
} else {
  process.stdout.write(code)
}

function camel(s) {
  return s.replace(/[^a-zA-Z0-9]+(.)/g, (_, c) => c.toUpperCase()).replace(/^[A-Z]/, c => c.toLowerCase())
}
