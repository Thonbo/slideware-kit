import { gsap } from 'gsap'
import { CustomEase } from 'gsap/CustomEase'
import type { TransitionPreset } from '@engine/types'

gsap.registerPlugin(CustomEase)

// ─── Exact cubic-bezier curves from Comp 1.json ───────────────────────────────
//
// Each curve is derived from the Lottie keyframe tangent handles:
//   out-tangent of start keyframe  →  o.x, o.y
//   in-tangent  of end   keyframe  →  i.x, i.y
//
// CSS cubic-bezier(p1x, p1y, p2x, p2y) = GSAP SVG path "M0,0 C p1x,p1y p2x,p2y 1,1"

// Outgoing card (Layer 2 / "Shape Layer 1 Comp 1", frames 12→40)
// End handles further relaxed so the curve carries momentum into the middle
// keyframe rather than easing out against it.
const E_OUT_Y   = CustomEase.create('out-y',   'M0,0 C0.296,0 0.45,0.78 1,1')
const E_OUT_Z   = CustomEase.create('out-z',   'M0,0 C0.296,0 0.97,0.624 1,1')   // NOTE: i.y=0.624 ≠ 1
const E_OUT_ROT = CustomEase.create('out-rot', 'M0,0 C0.333,0 0.45,0.78 1,1')
const E_OUT_BLR = CustomEase.create('out-blr', 'M0,0 C0.167,0.167 0.833,0.833 1,1')

// Incoming card (Layer 1 / "Shape Layer 1 Comp 2")
// Y1 end + Y2/Z start handles flattened further — incoming card glides through
// the junction instead of decelerating then re-accelerating.
const E_IN_Y1  = CustomEase.create('in-y1',  'M0,0 C0.028,0.899 0.45,0.85 1,1') // Y seg1 — glide-in landing
const E_IN_Y2  = CustomEase.create('in-y2',  'M0,0 C0.1,0.3 0.379,1 1,1')       // Y seg2 — momentum departure
const E_IN_Z   = CustomEase.create('in-z',   'M0,0 C0.15,0.25 0.667,1 1,1')     // Z     — momentum departure
const E_IN_ROT = CustomEase.create('in-rot', 'M0,0 C0.167,0 0.667,1 1,1')       // rotX   (12→47)
const E_IN_BLR = CustomEase.create('in-blr', 'M0,0 C0.167,0 0.833,1 1,1')       // blur   (12→34)

// ─── Frame-ratio constants ────────────────────────────────────────────────────
//
// Source: Comp 1.json  ·  fr=30  ·  animated span = frames 12→47 = 35 frames
//
//  Outgoing  (L2): 12→40  =  28 fr  =  28/35  of total span
//  Incoming  (L1):
//    Y seg1:  12→40  =  28 fr  =  28/35
//    Y seg2:  40→47  =   7 fr  =   7/35  (starts at 28/35)
//    Z:       40→47  =   7 fr  =   7/35  (holds −204 until 28/35, then → 0)
//    blur:    12→34  =  22 fr  =  22/35
//    rotX:    12→47  =  35 fr  =  35/35  (full span)

// Middle keyframe pulled progressively earlier (0.8 → 0.64 → 0.51, two 20%
// cuts) so the settle starts much sooner; back-half (Y-seg2 / Z) absorbs the
// freed time (0.2 → 0.49).
const R_OUT     = 0.51      // outgoing all-properties end / incoming Y-seg1 end
const R_IN_Y2   = 0.49      // incoming Y-seg2 / Z duration
const R_IN_BLR  = 0.50      // incoming blur clear — pulled in alongside the middle

// ─── Y position values ────────────────────────────────────────────────────────
//
// Lottie Y is canvas pixels (0=top, 540=vertical center for 1080 canvas).
// We express deltas as % of card height (= 1080 px in source canvas).
// GSAP y:"N%" translates the element N% of its own height — since cards
// are position:absolute inset:0 (100vh tall), 1% ≈ 1% of viewport height.

// Outgoing: 540 → 584.912  →  Δ = +44.912 / 1080 = +4.158 %
const Y_OUT_END  = `${((584.912 - 540) / 1080 * 100).toFixed(3)}%`  // "4.158%"

// Incoming start: 1593.713  →  (1593.713 − 540) / 1080 = 97.566 %
const Y_IN_START = `${((1593.713 - 540) / 1080 * 100).toFixed(3)}%` // "97.566%"

// Incoming mid  (frame 40):  641.585  →  (641.585 − 540) / 1080 = 9.406 %
const Y_IN_MID   = `${((641.585  - 540) / 1080 * 100).toFixed(3)}%` // "9.406%"

// ─── Z depth values ───────────────────────────────────────────────────────────
//
// AE z+ = AWAY from camera (positive Z = into the screen).
// CSS translateZ+ = TOWARD the viewer  →  sign inversion when mapping.
//
// Raw AE pixel values are used directly as CSS px.  The stage has
// perspective:1200px; AE default perspective for a 1080-height comp is
// approximately 1080px — the ≈10% difference is negligible at these depths.

const Z_OUT_END  = -191.414   // AE z+191.414 (away)  →  CSS translateZ(-191.414)
const Z_IN_START =  204       // AE z−204     (toward) →  CSS translateZ(+204)

// ─── Rotation values ─────────────────────────────────────────────────────────
//
// AE "orientation" (or) x-component maps to GSAP rotationX.
//
// Outgoing: or.x 0° → 351.771°  ≡  −8.229°  (backward tilt on X-axis)
// Incoming: or.x 10.971° → 0°

const ROT_OUT_END  = -8.229     // 360 − 351.771 = 8.229, sign-negated for backward tilt
const ROT_IN_START =  10.971

// ─── Lightness darkening ──────────────────────────────────────────────────────
//
// Both layers have a static Hue/Saturation effect:
//   Master Saturation: 0  (no change — saturation left intact)
//   Master Lightness: −51 (shift lightness toward black by 51%)
//
// CSS approximation: brightness(0.5).  Animated: full brightness on landing.

const BRIGHT_DARK = 'brightness(0.5)'
const BRIGHT_FULL = 'brightness(1)'

export const CARD_STACK: TransitionPreset = {
  id: 'card-stack',
  label: 'Card Stack',

  // Animated span: 35 frames / 30 fps = 1.1667 s in Lottie source.
  // Compressed to 30/30 = 1.0 s to match CARD_PUSH; ratios below preserve relative timing.
  duration: 30 / 30,

  // ── Resting / boundary states  ─────────────────────────────────────────────
  // These are used by initCardPositions and by the engine's gsap.set() calls
  // that bracket the timeline.  buildTimeline reads the element state that
  // gsap.set() has already applied — so incoming.from must list every property
  // that buildTimeline will animate from.

  incoming: {
    from: {
      y: Y_IN_START,
      z: Z_IN_START,
      rotationX: ROT_IN_START,
      autoAlpha: 1,
      filter: `blur(8px) ${BRIGHT_DARK}`,
    },
    to: {
      y: 0,
      z: 0,
      rotationX: 0,
      autoAlpha: 1,
      filter: `blur(0px) ${BRIGHT_FULL}`,
    },
    ease: 'none',   // unused — buildTimeline overrides
  },

  outgoing: {
    to: {
      y: Y_OUT_END,
      z: Z_OUT_END,
      rotationX: ROT_OUT_END,
      autoAlpha: 0,
      filter: `blur(8px) ${BRIGHT_DARK}`,
    },
    ease: 'none',   // unused
  },

  background: {
    to: {
      scale: 0.92,
      autoAlpha: 0,
      filter: `blur(8px) ${BRIGHT_DARK}`,
    },
    ease: 'power2.in',
    stagger: 0.04,
  },

  // ── Full per-property timeline ──────────────────────────────────────────────
  //
  // Before this is called the engine has already run:
  //   gsap.set(outgoing, { ...incoming.to, zIndex: 10 })   ← resting / neutral
  //   gsap.set(incoming, { ...incoming.from, zIndex: 20 }) ← start state
  //
  // All positions in the timeline are relative to t=0 (= Lottie frame 12).
  // `dur` is the speed-adjusted total span duration.

  buildTimeline(tl, outgoing, incoming, dur, _direction) {
    const outDur   = dur * R_OUT     // outgoing motion (frames 12→40)
    const inY2Off  = dur * R_OUT     // incoming Y-seg2 / Z start offset
    const inY2Dur  = dur * R_IN_Y2   // incoming Y-seg2 / Z duration (frames 40→47)
    const inBlrDur = dur * R_IN_BLR  // incoming blur clear (frames 12→34)

    // ── Outgoing card ──────────────────────────────────────────────────────
    // Layer 2 / "Shape Layer 1 Comp 1"
    // All properties animate over the same 28-frame span (frames 12→40)
    // but each has its own independent bezier from the JSON.

    // Y: 540 → 584.912  (+4.158% of height)
    // Bezier: o=(0.296,0), i=(0.833,1)
    tl.to(outgoing, {
      y: Y_OUT_END,
      duration: outDur,
      ease: E_OUT_Y,
    }, 0)

    // Z: 0 → +191.414 AE (away) = CSS translateZ(-191.414)
    // Bezier: o=(0.296,0), i=(0.97,0.624)  — unique i.y=0.624
    tl.to(outgoing, {
      z: Z_OUT_END,
      duration: outDur,
      ease: E_OUT_Z,
    }, 0)

    // rotationX: 0° → −8.229°  (or.x 0→351.771, i.e. backward tilt)
    // Bezier: o=(0.333,0), i=(0.833,1)
    tl.to(outgoing, {
      rotationX: ROT_OUT_END,
      duration: outDur,
      ease: E_OUT_ROT,
    }, 0)

    // blur: 0 → 8px  (linear-ish)
    // Bezier: o=(0.167,0.167), i=(0.833,0.833)
    tl.to(outgoing, {
      filter: `blur(8px) ${BRIGHT_DARK}`,
      duration: outDur,
      ease: E_OUT_BLR,
    }, 0)

    // Fade out after the 3D motion completes (frames 40→47 window)
    tl.to(outgoing, {
      autoAlpha: 0,
      duration: inY2Dur,
      ease: 'none',
    }, inY2Off)

    // ── Incoming card ──────────────────────────────────────────────────────
    // Layer 1 / "Shape Layer 1 Comp 2"
    // Properties have independent durations and beziers.

    // Y segment 1: 1593.713 → 641.585  (frames 12→40)
    // Bezier: o=(0.028,0.899), i=(0.833,1)  — very steep initial slope
    tl.to(incoming, {
      y: Y_IN_MID,
      duration: outDur,
      ease: E_IN_Y1,
    }, 0)

    // Y segment 2: 641.585 → 540 / 0%  (frames 40→47, settle)
    // Bezier: o=(0.401,0), i=(0.379,1)
    tl.to(incoming, {
      y: 0,
      duration: inY2Dur,
      ease: E_IN_Y2,
    }, inY2Off)

    // Z: −204 AE (= CSS +204) holds until frame 40, then → 0  (frames 40→47)
    // The initial z=204 is already on the element from incoming.from / gsap.set.
    // Bezier: o=(0.542,0), i=(0.667,1)
    tl.to(incoming, {
      z: 0,
      duration: inY2Dur,
      ease: E_IN_Z,
    }, inY2Off)

    // rotationX: 10.971° → 0°  (frames 12→47, full span)
    // Bezier: o=(0.167,0), i=(0.667,1)
    tl.to(incoming, {
      rotationX: 0,
      duration: dur,
      ease: E_IN_ROT,
    }, 0)

    // blur: 8px → 0  (frames 12→34 = 22/35 of span)
    // Bezier: o=(0.167,0), i=(0.833,1)
    tl.to(incoming, {
      filter: `blur(0px) ${BRIGHT_FULL}`,
      duration: inBlrDur,
      ease: E_IN_BLR,
    }, 0)

    // ── Shadow overlay on outgoing card ───────────────────────────────────
    // Fixed overlay, gradient stops animated via CSS custom property --gp
    const outClip = outgoing.querySelector('[data-card-clip]') as HTMLElement
    if (outClip) {
      const shadow = document.createElement('div')
      shadow.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:2;background:linear-gradient(to top, rgba(0,0,0,0.5) calc(var(--gp) * 1%), rgba(0,0,0,0.15) calc(var(--gp) * 1% + 13%), rgba(0,0,0,0) calc(var(--gp) * 1% + 40%))'
      shadow.style.setProperty('--gp', '-25')
      outClip.appendChild(shadow)
      tl.to(shadow, {
        '--gp': 100,
        duration: outDur,
        ease: E_IN_Y1,
        onComplete: () => shadow.remove(),
      }, 0)
    }
  },
}

// ═══════════════════════════════════════════════════════════════════════════
// CARD PUSH  (Comp 2 / ae_mcp_result.json)
// ═══════════════════════════════════════════════════════════════════════════
//
// Canvas: 1920×1080  ·  30 fps  ·  animated span: f0→f30 = 1.0 s
//
// ANIMATED PROPERTIES — 3D Position (Y + Z) and X Rotation on each layer.
// Hue/Sat effect is STATIC on both layers — not animated.
//
//   Outgoing (Shape Layer 1 Comp 1):
//     Y:    540 → 586.917 (f0→f17, E2_OUT_SINK)  → 1670 (f17→f30, linear)
//     Z:    0   → AE+250=CSS-250 (f0→f17, E2_OUT_SINK), holds there through f30
//     rotX: 0° → +8.970° (f0→f10, E2_OUT_ROT1)  → −7° (f10→f17, E2_OUT_ROT2), holds −7° through f30
//
//   Incoming (Shape Layer 1 Comp 2):
//     Y:    1654.103 held → 597.143 (f7→f20, linear) → 536.164≈0 (f20→f30, E2_IN_SETTLE)
//     Z:    AE+120=CSS-120 held f7→f20, → 0 (f20→f30, linear)
//     rotX: 0° held f0→f7, → +7° (f7→f20, E2_IN_ROT1) → 0° (f20→f30, E2_IN_ROT2)
//
// ─── Easing curves — derived from AE speed/influence keyframe data ─────────
//
//  Formula: p1x = influence/100
//           p1y = speed × segDur / (3 × |segVal|), clamped [0,1]
//           p2  = (1−p1x, 1−p1y) when continuous velocity
//
//  Outgoing Y seg1 (f0→f17):  speed=439,   segDur=0.567s, segVal=46.917px  → p1y=0.884
//  Outgoing Y seg2 (f17→f30): speed=2572,  segDur=0.433s, segVal=1083px    → p1y=0.172 → linear
//  Incoming Y seg1 (f7→f20):  speed=2439,  segDur=0.433s, segVal=1057px    → p1y=0.167 → linear
//  Incoming Y seg2 (f20→f30): speed=412,   segDur=0.333s, segVal=61px      → p1y=0.376
//
//  Outgoing rotX seg1 (f0→f10):  speed=26.91, segDur=0.333s, segVal=8.970° → p1y=0.333
//  Outgoing rotX seg2 (f10→f17): speed=65.02, segDur=0.233s, segVal=15.97° → p1y=0.317
//  Incoming rotX seg1 (f7→f20):  speed=101.93,segDur=0.433s, segVal=7°     → p1y=2.1→clamp→1
//  Incoming rotX seg2 (f20→f30): speed=0 out, speed=0 in → ease-in-out settle

const E2_OUT_SINK  = CustomEase.create('push-out-sink',    'M0,0 C0.167,0.884 0.833,0.116 1,1')
const E2_IN_SETTLE = CustomEase.create('push-in-settle',   'M0,0 C0.167,0.376 0.833,0.624 1,1')
const E2_OUT_ROT1  = CustomEase.create('push-out-rot1',    'M0,0 C0.167,0.333 0.833,0.667 1,1')
const E2_OUT_ROT2  = CustomEase.create('push-out-rot2',    'M0,0 C0.167,0.317 0.833,0.683 1,1')
const E2_IN_ROT1   = CustomEase.create('push-in-rot1',     'M0,0 C0.023,1 0.667,1 1,1')
const E2_IN_ROT2   = CustomEase.create('push-in-rot2',     'M0,0 C0.333,0 0.667,1 1,1')

// ─── Filter values ────────────────────────────────────────────────────────
//
// Depth blur scales with Z displacement — Fast Box Blur (radius=0) on Layer 2
// signals blur intent. Brightness darkens as cards recede into Z.
//
//   Outgoing: Z goes 0 → −250 over f0→f17 → blur ramps to 5px, brightness→0.65
//   Incoming: Z starts at −120 → clears at f20→f30 → blur starts 3px, brightness 0.82
//
// Both use the same easing as their Z counterpart (E2_OUT_SINK / linear).

const F2_OUT_END   = 'blur(2px) brightness(0.65)'
const F2_IN_START  = 'blur(1px) brightness(0.82)'
const F2_CLEAR     = 'blur(0px) brightness(1)'

// ─── Frame-ratio constants ────────────────────────────────────────────────
//
//  Total span: 30 frames
//  Outgoing Y/Z seg1  : f0→f17   = 17/30  (sink + Z push)
//  Outgoing Y/Z seg2  : f17→f30  = 13/30  (exit down)       offset: 17/30
//  Outgoing rotX seg1 : f0→f10   = 10/30  (tilt forward)    offset:  0
//  Outgoing rotX seg2 : f10→f17  =  7/30  (snap backward)   offset: 10/30
//  Incoming seg1      : f7→f20   = 13/30  (crash in)        offset:  7/30
//  Incoming seg2      : f20→f30  = 10/30  (settle)          offset: 20/30

const R2_OUT_SEG1        = 17 / 30
const R2_OUT_SEG2        = 13 / 30
const R2_OUT_ROT_SEG1    = 10 / 30
const R2_OUT_ROT_SEG2    =  7 / 30
const R2_OUT_ROT_SEG2_OFF = 10 / 30
const R2_IN_SEG1         = 13 / 30
const R2_IN_SEG2         = 10 / 30
const R2_IN_SEG1_OFF     =  7 / 30
const R2_IN_SEG2_OFF     = 20 / 30

// ─── Y position values (as % offset from element center) ─────────────────
//
// AE canvas center Y = 540. Values expressed as (absY − 540) / 1080 × 100%.
// GSAP y:"N%" translates the element N% of its own height.
// Cards are full-viewport-height, so 1% ≈ 1% of viewport height.
//
// Outgoing: 540 (center) → 586.917 (mid) → 1670 (exit below screen)
// Incoming: 1654.103 (start, below screen) → 597.143 (mid) → 536.164 ≈ 0

const Y2_OUT_MID  = `${((586.917  - 540) / 1080 * 100).toFixed(3)}%`   // "4.344%"
const Y2_OUT_END  = `${((1670     - 540) / 1080 * 100).toFixed(3)}%`   // "104.630%"
const Y2_IN_START = `${((1706 - 540) / 1080 * 100).toFixed(3)}%`        // "107.963%" — nudged ~50px below viewport accounting for perspective
const Y2_IN_MID   = `${((597.143  - 540) / 1080 * 100).toFixed(3)}%`   // "5.291%"

// ─── Z depth values ───────────────────────────────────────────────────────
//
// AE 3D position Z+  =  away from camera  →  CSS translateZ(negative).
//
// Outgoing: z=0 → AE z+250 (CSS −250) at f17, holds there through f30
// Incoming: AE z+120 (CSS −120) held f7→f20, then → 0 at f30

const Z2_OUT_END  = -250   // CSS: outgoing pushed away (into screen)
const Z2_IN_START = -120   // CSS: incoming starts slightly behind plane

export const CARD_PUSH: TransitionPreset = {
  id: 'card-push',
  label: 'Card Push',

  duration: 30 / 30,  // 1.0 s

  // ── Resting / boundary states ─────────────────────────────────────────────
  // incoming.from: state when transition begins for the incoming card
  // incoming.to:   resting state (also used to reset outgoing before timeline)
  // outgoing.to:   final resting state for cards that have been passed

  incoming: {
    from: {
      y: Y2_IN_START,
      z: Z2_IN_START,
      rotationX: 0,
      filter: F2_IN_START,
      autoAlpha: 1,
    },
    to: {
      y: 0,
      z: 0,
      rotationX: 0,
      filter: F2_CLEAR,
      autoAlpha: 1,
    },
    ease: 'none',
  },

  outgoing: {
    to: {
      y: Y2_OUT_END,
      z: Z2_OUT_END,
      rotationX: 7,
      filter: F2_OUT_END,
    },
    ease: 'none',
  },

  background: {
    to: {
      scale: 0.94,
      autoAlpha: 0,
      filter: F2_OUT_END,
    },
    ease: 'power2.in',
    stagger: 0.04,
  },

  // ── Full per-property timeline ─────────────────────────────────────────────
  //
  // Before this is called the engine has run:
  //   gsap.set(outgoing, { ...incoming.to, zIndex: 10 })  ← reset to resting
  //   gsap.set(incoming, { ...incoming.from, zIndex: N  }) ← start position

  buildTimeline(tl, outgoing, incoming, dur, _direction) {
    const outSeg1Dur    = dur * R2_OUT_SEG1         // 17/30
    const outSeg2Dur    = dur * R2_OUT_SEG2         // 13/30
    const outSeg2Off    = dur * R2_OUT_SEG1         // offset 17/30
    const outRot1Dur    = dur * R2_OUT_ROT_SEG1     // 10/30
    const outRot2Dur    = dur * R2_OUT_ROT_SEG2     //  7/30
    const outRot2Off    = dur * R2_OUT_ROT_SEG2_OFF // offset 10/30
    const inSeg1Dur     = dur * R2_IN_SEG1          // 13/30
    const inSeg1Off     = dur * R2_IN_SEG1_OFF      // offset  7/30
    const inSeg2Dur     = dur * R2_IN_SEG2          // 10/30
    const inSeg2Off     = dur * R2_IN_SEG2_OFF      // offset 20/30

    // ── Outgoing card (Shape Layer 1 Comp 1) ──────────────────────────────

    // Y: 540 → 586.917 (f0→f17) → 1670 (f17→f30)
    tl.to(outgoing, { y: Y2_OUT_MID, duration: outSeg1Dur, ease: E2_OUT_SINK }, 0)
    tl.to(outgoing, { y: Y2_OUT_END, duration: outSeg2Dur, ease: 'none'      }, outSeg2Off)

    // Z: 0 → −250 (f0→f17), holds through f30
    // filter: blur/brightness ramps with Z depth, same easing
    tl.to(outgoing, { z: Z2_OUT_END,    duration: outSeg1Dur, ease: E2_OUT_SINK }, 0)
    tl.to(outgoing, { filter: F2_OUT_END, duration: outSeg1Dur, ease: E2_OUT_SINK }, 0)

    // rotX: 0° → −8.970° (f0→f10) → +7° (f10→f17), holds +7° through f30
    // AE X+ = top away from viewer; CSS rotationX is inverted → negate
    tl.to(outgoing, { rotationX: -8.970, duration: outRot1Dur, ease: E2_OUT_ROT1 }, 0)
    tl.to(outgoing, { rotationX:  7,     duration: outRot2Dur, ease: E2_OUT_ROT2 }, outRot2Off)

    // ── Incoming card (Shape Layer 1 Comp 2) ──────────────────────────────

    // Y: 1654.103 → 597.143 (f7→f20) → 0 (f20→f30)
    tl.to(incoming, { y: Y2_IN_MID, duration: inSeg1Dur, ease: 'none'       }, inSeg1Off)
    tl.to(incoming, { y: 0,         duration: inSeg2Dur, ease: E2_IN_SETTLE }, inSeg2Off)

    // Z: holds −120 f0→f20, → 0 (f20→f30)
    // filter: holds blur/dark until Z clears, then lifts together
    tl.to(incoming, { z: 0,            duration: inSeg2Dur, ease: 'none' }, inSeg2Off)
    tl.to(incoming, { filter: F2_CLEAR, duration: inSeg2Dur, ease: 'none' }, inSeg2Off)

    // rotX: 0° held → −7° (f7→f20) → 0° (f20→f30)
    // AE X+ = top away from viewer; CSS rotationX is inverted → negate
    tl.to(incoming, { rotationX: -7, duration: inSeg1Dur, ease: E2_IN_ROT1 }, inSeg1Off)
    tl.to(incoming, { rotationX:  0, duration: inSeg2Dur, ease: E2_IN_ROT2 }, inSeg2Off)

    // ── Shadow overlay on outgoing card (back card sinking down) ────────
    const outClip2 = outgoing.querySelector('[data-card-clip]') as HTMLElement
    if (outClip2) {
      const shadow = document.createElement('div')
      shadow.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:2;background:linear-gradient(to top, rgba(0,0,0,0.5) calc(var(--gp) * 1%), rgba(0,0,0,0.15) calc(var(--gp) * 1% + 13%), rgba(0,0,0,0) calc(var(--gp) * 1% + 40%))'
      shadow.style.setProperty('--gp', '-15')
      outClip2.appendChild(shadow)
      tl.to(shadow, {
        '--gp': 115,
        duration: dur * 0.8,
        ease: 'power1.out',
        onComplete: () => shadow.remove(),
      }, inSeg1Off)
    }
  },
}

export const transitionPresets: TransitionPreset[] = [CARD_PUSH, CARD_STACK]
