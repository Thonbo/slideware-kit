/**
 * saber-fx — the lightsaber burn: where the phone points, a blade's tip is
 * pressed into the slide. See docs/air-pointer.md ("Saber") for the design.
 *
 * Four layers, one frame loop:
 *
 *  1. The rift (WebGL). Every trail sample is stroked into a "mask" canvas
 *     with a width that shrinks as it ages, so the cut slowly closes from its
 *     edges inwards, the oldest end first. The shader blurs the mask and cuts
 *     it at a noise-warped threshold: ragged, turbulent lips around a glowing
 *     molten inside. Its colour follows temperature (white-hot where fresh,
 *     orange, then dull red) and a dark scorch rings the outside.
 *  2. Flame and smoke (WebGL). A feedback fire simulation borrowed from the
 *     Spellbook's element effects: heat injected at the tip (and licking along
 *     the freshest part of the cut) is carried up through three layers of
 *     turbulent noise and cooled per channel, so it burns white → yellow →
 *     orange → red. Where it cools it leaves smoke, which rises and spreads.
 *  3. The contact point (WebGL): a white-hot core inside the blade's own
 *     colour, flickering like an unstable plasma tip.
 *  4. Sparks and embers (2D canvas, screen-blended): sparks spray from the
 *     tip against the direction of the cut and fall with gravity; slow embers
 *     float up off the hot lips of the rift and wink out.
 *
 * All coordinates going in are 0..1 of the window, y down.
 */

/** `gap`: the blade was lifted before this point, so it starts a new cut. */
import { PageBurn } from './page-burn'
import { HoleFires } from './hole-fire'

export type SaberPoint = { x: number; y: number; t: number; gap?: boolean; w?: number }

/** The blade's colour (the contact glow); the wound itself glows like molten metal. */
const BLADE: [number, number, number] = [1.0, 0.16, 0.12]
/** Full width of a fresh cut, as a share of the window height. */
const RIFT_WIDTH = 0.024
/** Power where flame first catches, with a short burst, and how long the burst lasts. */
const FLASH_AT = 0.47
const BURST_MS = 550
/** The brown burn outlives the glowing cut by this factor: the glow fades first, the char slower. */
export const CHAR_FACTOR = 2.2
/** The cut opens this fast behind the tip (ms) before it starts to close. */
const OPEN_MS = 90
/** Fire/smoke simulation resolution: share of the window's device pixels, capped (it is soft anyway). */
const SCALE = 0.5
const MAX_SIM_W = 1400
/**
 * Output resolution (the canvas, the masks, the cut, char and hole edges): at least one pixel per
 * CSS pixel, so a 1x screen (most Windows machines, projectors) is as sharp as a retina one, capped.
 * Never below the simulation's.
 */
const MAX_OUT_W = 2560
/** A slow GPU steps the output down between burns: this share of the full output, then this. */
const QUALITY_STEPS = [1, 0.75, 0.5]

const VS = `attribute vec2 p; varying vec2 uv; void main(){ uv = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }`

const NOISE = `
  float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
    return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
  float fbm(vec2 p){ float s = 0., a = .5; for (int k = 0; k < 5; k++){ s += a * n(p); p = p * 2.03 + 17.1; a *= .5; } return s / .96875; }
  vec2 field(vec2 p){ return vec2(fbm(p), fbm(p + vec2(5.2, 1.3))) - .5; }
`

/* Fire + smoke feedback (after Spellbook's fire.js): R = flame temperature, G = smoke. */
const SIM = `precision highp float;
  varying vec2 uv;
  uniform sampler2D prev, src;
  uniform vec2 px;
  uniform float t, aspect, k;   // k = frame time in 60 Hz frames
  uniform float fireMix;        // 0: the source only smokes (paint burning), 1: it burns as flame
  uniform vec4 calm[6];         // burning paper edges (x, y, radius in uv, strength): their flames burn calmer
  uniform vec2 wind;            // a draft (px per frame): a page burn's flames stream the way it creeps
  uniform float cool;           // how fast flame cools per frame: slower = longer tongues
  ${NOISE}
  void main(){
    vec2 q = vec2(uv.x * aspect, uv.y) * 22.;                        // finer eddies (was 9)
    // Each layer is warped by a slower one, so the eddies keep changing shape instead of just sliding.
    vec2 dA = field(q * .5 + vec2(0., -1.1) * t);                    // larger, slow swells
    vec2 qb = mat2(.825, -.565, .565, .825) * q + dA * 1.8;
    vec2 dB = field(qb + vec2(-1.4, -1.6) * t + 11.7);               // medium, drifting
    vec2 dC = field(q * 2.3 + dB * 2.2 + vec2(3.2, -.8) * t * 1.6 + 37.3);  // fine, fast
    vec2 dD = field(mat2(.6, .8, -.8, .6) * q * 4.1 - vec2(1.3, 4.5) * t + 71.9); // flicker
    vec2 d = dA + dB * .7 + dC * .5 + dD * .3;
    // Around a burning paper edge the air is calmer: steadier, lazier flames (the laser's stay wild).
    float cz = 0.;
    for (int i = 0; i < 6; i++) {
      float dist = length((uv - calm[i].xy) * vec2(aspect, 1.));
      cz = max(cz, calm[i].w * (1. - smoothstep(calm[i].z * .8, calm[i].z * 1.3, dist)));
    }
    d *= 1. - .5 * cz;
    vec2 off = (d * vec2(12., 9.) + vec2(0., 1.6) + wind) * px * k;  // turbulence + upward draft + wind
    vec2 s = uv - off;
    vec2 c = texture2D(prev, s).rg * .4
           + (texture2D(prev, s + vec2(px.x, 0.)).rg + texture2D(prev, s - vec2(px.x, 0.)).rg
           +  texture2D(prev, s + vec2(0., px.y)).rg + texture2D(prev, s - vec2(0., px.y)).rg) * .15;
    float temp = max(c.r * pow(cool, k) - .004 * k, 0.);
    float smoke = max(c.g * pow(.988, k) - .001 * k, 0.) + c.r * .07 * k;   // fire leaves smoke as it cools
    float b = texture2D(src, uv).b;
    temp += b * .8 * fireMix;
    smoke += b * .045 * (1. - fireMix) * k;
    gl_FragColor = vec4(min(temp, 1.), min(smoke, 1.), 0., 1.);
  }`

/* Everything composited into one premultiplied picture over the slide. */
const SHOW = `precision highp float;
  varying vec2 uv;
  uniform sampler2D mask, fire;
  uniform vec2 px, tip;
  uniform float t, aspect, core, coreR, white, paint, charAmt;
  uniform sampler2D charm;
  uniform vec3 blade;
  ${NOISE}
  // temperature 0..1 → glowing metal: dark red, orange, yellow, white
  vec3 bb(float x){ x = clamp(x, 0., 1.);
    return vec3(smoothstep(0., .32, x), smoothstep(.22, .72, x) * .82, smoothstep(.62, 1., x) * .85) * (.35 + 1.25 * x); }
  vec2 tapsOf(float r){
    // 12-tap ring + centre: soft mask (r) and the freshest heat nearby (g, max)
    vec4 c = texture2D(mask, uv); float m = c.r * .2; float f = c.g;
    for (int i = 0; i < 12; i++){
      float a = float(i) * .5236; vec2 o = vec2(cos(a), sin(a)) * r * px * (i < 6 ? .55 : 1.);
      vec4 s = texture2D(mask, uv + o); m += s.r * (.8 / 12.); f = max(f, s.g);
    }
    return vec2(m, f);
  }
  // The char mask, softened over two rings: high near the burnt line, falling off away from it.
  float charOf(){
    float c = texture2D(charm, uv).r * .2;
    for (int i = 0; i < 12; i++){
      float ang = float(i) * .5236;
      vec2 o = vec2(cos(ang), sin(ang)) * px;
      c += texture2D(charm, uv + o * 5.).r * (.4 / 12.) + texture2D(charm, uv + o * 13.).r * (.4 / 12.);
    }
    return c;
  }
  // The smoke, softened (centre plus two rings of taps); the flame stays crisp.
  float smokeOf(float centre){
    float g = centre * .2;
    for (int i = 0; i < 8; i++){
      float ang = float(i) * .7854 + .39;
      vec2 o = vec2(cos(ang), sin(ang)) * px;
      g += texture2D(fire, uv + o * 4.).g * (.45 / 8.) + texture2D(fire, uv + o * 9.).g * (.35 / 8.);
    }
    return g;
  }
  // Layered burn, like scorched paper: yellowing, scorch, dark brown, black char.
  // Each band has its own noise scale (long slow waves outside, short tight ones at
  // the char) and its own contrast (soft outside, hard at the char). Premultiplied.
  vec4 charLayer(vec2 a){
    float c = charOf();
    if (c < .01) return vec4(0.);
    vec2 p = uv * a;
    vec2 q = p + field(p * 5.) * .32; // a swirl that pushes the brown waves around (turbulence and displacement)
    float n1 = fbm(q * 10.), n2 = fbm(q * 25. + 3.1), n3 = fbm(p * 55. + 7.7);
    vec4 acc = vec4(0.);
    float b1 = smoothstep(.06, .30, c * (.55 + .9 * n1)) * .30;
    acc = vec4(vec3(.75, .54, .29) * b1, b1) + acc * (1. - b1);
    float b2 = smoothstep(.26, .44, c * (.5 + 1. * n2)) * .55;
    acc = vec4(vec3(.54, .33, .16) * b2, b2) + acc * (1. - b2);
    float b3 = smoothstep(.44, .54, c * (.45 + 1.1 * mix(n2, n3, .5))) * .88;
    acc = vec4(vec3(.23, .12, .06) * b3, b3) + acc * (1. - b3);
    float b4 = smoothstep(.60, .66, c * (.4 + 1.2 * n3));
    acc = vec4(vec3(.07, .03, .015) * b4, b4) + acc * (1. - b4);
    return acc * charAmt;
  }
  void main(){
    vec2 a = vec2(aspect, 1.);
    vec2 near = tapsOf(2.5);
    vec2 wide = tapsOf(9.);
    float m = near.x, heat = near.y;

    // The lips: the soft mask cut at a threshold warped by two scales of noise.
    float n1 = fbm(uv * a * 30. + vec2(0., t * .04));
    float n2 = fbm(uv * a * 80. - vec2(t * .12, 0.));
    float n3 = n(uv * a * 260. + t * .3);
    float thr = max(.14, .44 + (n1 - .5) * .85 + (n2 - .5) * .4 + (n3 - .5) * .12);   // never cut where there is no mask
    float open = smoothstep(thr - .035, thr + .035, m) * smoothstep(.02, .08, m);
    float lip = exp(-pow((m - thr) / .075, 2.)) * smoothstep(.01, .08, m);
    float deep = smoothstep(thr + .05, thr + .45, m);

    // Inside: hot walls, a deeper churning core of molten metal.
    // walls glow hottest; the depth is darker, with bright veins of molten metal churning in it
    float churn = fbm(uv * a * 22. + vec2(t * .35, -t * .2));
    float vein = smoothstep(.55, .75, fbm(uv * a * 48. + vec2(-t * .5, t * .25)));
    vec3 wall = bb(heat * .9 + .1);
    vec3 pool = bb(heat * .55 + churn * .15) * (.35 + .3 * churn) + bb(heat * .9) * vein * .55;
    vec3 inside = mix(wall, pool, deep) * open;
    vec3 crust = bb(min(1., heat * .9 + .25)) * lip * 1.9;
    vec3 glow = bb(heat * .65) * smoothstep(.0, .5, wide.x) * (.55 * heat + .12);
    float scorch = smoothstep(.02, .35 - .25 * paint, wide.x) * (1. - open) * (.62 + .2 * paint);   // paint chars before metal cuts

    // Flame and smoke.
    vec2 fs = texture2D(fire, uv).rg;
    float T = fs.r;
    vec3 flame = vec3(1.8, .78, .24) * smoothstep(.02, .45, T) + vec3(.5, .55, .45) * smoothstep(.45, 1., T);
    flame *= T * 2. * smoothstep(.06, .28, T);   // the thin cooling tail is smoke, not flame
    float sa = smoothstep(.0, .6, smokeOf(fs.g)) * .7 * (1. - smoothstep(.1, .5, T));
    vec3 smokeCol = vec3(.3, .27, .25);   // lit from below by the fire, so it reads on dark slides too

    // The contact point: white-hot core in the blade's colour, flickering.
    vec2 dv = (uv - tip) * a;
    float dd = dot(dv, dv);
    float fl = .82 + .18 * n(vec2(t * 31., 3.)) + .1 * sin(t * 97.);
    vec3 contact = (vec3(1.) * exp(-dd / (coreR * coreR * .18)) * 1.8 * white
                 + blade * exp(-dd / (coreR * coreR * 1.6)) * (1.2 + (1. - white) * 1.2)
                 + blade * exp(-dd / (coreR * coreR * 10.)) * .4) * core * fl;

    vec3 light = inside + crust + glow + flame + contact;
    vec4 ch = charLayer(a) * (1. - open);
    float alpha = 1. - (1. - max(scorch * (1. - charAmt), ch.a)) * (1. - sa);
    alpha = max(alpha, open * .96);                     // the cut is a hole: it hides the slide
    alpha = max(alpha, clamp(T * 1.3, 0., .6));          // flame has body, so it stays orange on a white slide too
    alpha = max(alpha, clamp(max(contact.r, max(contact.g, contact.b)), 0., 1.));   // the contact glow is light: it shows on its own
    vec3 rgb = light + smokeCol * sa * (1. - open) + ch.rgb * (1. - sa);
    gl_FragColor = vec4(rgb, clamp(alpha, 0., 1.));
  }`

type Particle = {
  x: number; y: number; vx: number; vy: number
  life: number; age: number; kind: 0 | 1  // 0 spark, 1 ember
  size: number; px: number; py: number
}


export class SaberFx {
  private gl: WebGLRenderingContext
  private maskCanvas = document.createElement('canvas')
  /** The char mask: the burnt line, kept longer than the glow (CHAR_FACTOR), so the brown burn outlives it. */
  private charCanvas = document.createElement('canvas')
  /** Scratch canvas for a burning edge's region (the pushed outline minus the hole). */
  private charCtx: CanvasRenderingContext2D
  private charTex: WebGLTexture
  private mask: CanvasRenderingContext2D
  private sparkCtx: CanvasRenderingContext2D
  private simP: WebGLProgram
  private showP: WebGLProgram
  private quad: WebGLBuffer
  private maskTex: WebGLTexture
  private texA!: WebGLTexture
  private texB!: WebGLTexture
  private fbA!: WebGLFramebuffer
  private fbB!: WebGLFramebuffer
  private flip = false
  /** Output size (px): the canvas, masks, and every drawing coordinate. */
  private W = 0
  private H = 0
  /** Fire/smoke simulation size (px). */
  private simW = 0
  private simH = 0
  /** Index into QUALITY_STEPS; frames that ran slow while burning. */
  private quality = 0
  private slowFrames = 0
  private fastFrames = 0
  private parts: Particle[] = []
  private lastTip: { x: number; y: number } | null = null
  private t0 = performance.now()
  /** Fire energy still in the simulation: keeps the loop running while it burns off. */
  private warmUntil = 0
  private lastPower = 0
  private contact: { core: number; r: number; white: number } | null = null
  private burstUntil = 0
  /** The fires a laser cut leaves burning round its hole (see hole-fire.ts). */
  private holes = new HoleFires()
  /** The whole card burning away from a corner or side, in raster (see page-burn.ts). */
  private page: PageBurn | null = null

  /** The laser holes' burnt-through outlines that grew since the last call (0..1 of the window), for the cut-out to open up. */
  burntOutlines() { return this.holes.burntOutlines() }
  readonly ok: boolean

  private glowCtx: CanvasRenderingContext2D | null

  constructor(private glCanvas: HTMLCanvasElement, private sparkCanvas: HTMLCanvasElement, private glowCanvas?: HTMLCanvasElement) {
    this.glowCtx = glowCanvas?.getContext('2d') ?? null
    const gl = glCanvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false })
    const mask = this.maskCanvas.getContext('2d')
    const sparks = sparkCanvas.getContext('2d')
    if (!gl || !mask || !sparks) throw new Error('saber fx: no canvas')
    this.gl = gl
    this.mask = mask
    this.charCtx = this.charCanvas.getContext('2d')!
    this.sparkCtx = sparks
    this.simP = this.program(SIM)
    this.showP = this.program(SHOW)
    this.quad = gl.createBuffer()!
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
    this.maskTex = this.texture(1, 1)
    this.charTex = this.texture(1, 1)
    this.ok = true
    this.fit()
  }

  private program(fs: string): WebGLProgram {
    const gl = this.gl
    const p = gl.createProgram()!
    for (const [type, code] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, fs]] as const) {
      const s = gl.createShader(type)!
      gl.shaderSource(s, code)
      gl.compileShader(s)
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader')
      gl.attachShader(p, s)
    }
    gl.linkProgram(p)
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'link')
    return p
  }

  private texture(w: number, h: number): WebGLTexture {
    const gl = this.gl
    const t = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D, t)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    return t
  }

  private framebuffer(t: WebGLTexture): WebGLFramebuffer {
    const gl = this.gl
    const f = gl.createFramebuffer()!
    gl.bindFramebuffer(gl.FRAMEBUFFER, f)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0)
    return f
  }

  /** Match the window. Call on resize. */
  fit() {
    const dpr = window.devicePixelRatio || 1
    const vw = window.innerWidth, vh = window.innerHeight
    let sw = Math.round(vw * dpr * SCALE)
    let sh = Math.round(vh * dpr * SCALE)
    if (sw > MAX_SIM_W) { sh = Math.round((sh * MAX_SIM_W) / sw); sw = MAX_SIM_W }
    sw = Math.max(2, sw); sh = Math.max(2, sh)
    const q = QUALITY_STEPS[this.quality]
    let w = Math.round(vw * Math.max(1, dpr * SCALE) * q)
    let h = Math.round(vh * Math.max(1, dpr * SCALE) * q)
    if (w > MAX_OUT_W) { h = Math.round((h * MAX_OUT_W) / w); w = MAX_OUT_W }
    if (w < sw) { w = sw; h = sh }
    w = Math.max(2, w); h = Math.max(2, h)
    // Sparks and glow: device pixels, but capped like the output (a 4K TV gains nothing past it).
    const sd = Math.min(dpr, MAX_OUT_W / vw)
    this.sparkCanvas.width = Math.round(vw * sd)
    this.sparkCanvas.height = Math.round(vh * sd)
    if (this.glowCanvas) {
      this.glowCanvas.width = this.sparkCanvas.width
      this.glowCanvas.height = this.sparkCanvas.height
    }
    if (w === this.W && h === this.H && sw === this.simW && sh === this.simH) return
    const gl = this.gl
    this.W = w; this.H = h
    this.simW = sw; this.simH = sh
    this.glCanvas.width = w; this.glCanvas.height = h
    this.maskCanvas.width = w; this.maskCanvas.height = h
    this.charCanvas.width = w; this.charCanvas.height = h
    this.holes.fit(w, h)
    for (const t of [this.texA, this.texB]) if (t) gl.deleteTexture(t)
    for (const f of [this.fbA, this.fbB]) if (f) gl.deleteFramebuffer(f)
    gl.deleteTexture(this.maskTex)
    this.maskTex = this.texture(w, h)
    gl.deleteTexture(this.charTex)
    this.charTex = this.texture(w, h)
    this.texA = this.texture(sw, sh); this.texB = this.texture(sw, sh)
    this.fbA = this.framebuffer(this.texA); this.fbB = this.framebuffer(this.texB)
    this.clearSim()
  }

  private clearSim() {
    const gl = this.gl
    for (const f of [this.fbA, this.fbB]) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, f)
      gl.clearColor(0, 0, 0, 1)
      gl.clear(gl.COLOR_BUFFER_BIT)
    }
  }

  /**
   * A hole was cut: its edge catches fire. Where and how fast it burns outward is
   * read from a turbulence map as it goes. `loop` is the hole's outline in 0..1 of the window.
   */
  igniteAlong(loop: Array<[number, number]>, holeId: number, box: [number, number, number, number] = [0, 0, 1, 1]) {
    if (loop.length < 3) return
    this.cardBox = box
    this.holes.ignite(loop, holeId, box)
  }

  /** Set the card (`box`, 0..1 of the window) alight from a random corner or side: the page burn (Shift+X). */
  ignitePage(box: [number, number, number, number]) {
    const { W, H } = this
    this.cardBox = box
    this.page = new PageBurn([box[0] * W, box[1] * H, box[2] * W, box[3] * H], H)
  }

  /** The paper still standing during a page burn, as an image for the card's mask; null when none is burning. */
  pagePaper(): string | null {
    const p = this.page
    if (!p) return null
    const url = p.paperUrl()
    if (p.done) this.page = null // the last one: nothing is left
    return url
  }

  /** Wipe everything at once (blank screen). */
  /** The card the paper fires are burning on (0..1 of the window). */
  private cardBox: [number, number, number, number] | null = null
  /** Where the burning card was (0..1 of the window), or null when nothing burnt. */
  get burnBox() { return this.cardBox }

  /**
   * The char and scorch on the card, as a picture of their own in the burn's browns, covering the
   * card: when the slide changes the card carries it away (the char here is drawn over the window,
   * so it would stay hanging in the air). Null when nothing is charred.
   */
  charImage(): string | null {
    const b = this.cardBox
    if (!b) return null
    const x0 = Math.max(0, Math.round(b[0] * this.W)), y0 = Math.max(0, Math.round(b[1] * this.H))
    const w = Math.min(this.W, Math.round(b[2] * this.W)) - x0, h = Math.min(this.H, Math.round(b[3] * this.H)) - y0
    if (w < 2 || h < 2) return null
    const src = this.charCtx.getImageData(x0, y0, w, h).data
    const cv = document.createElement('canvas')
    cv.width = w; cv.height = h
    const ctx = cv.getContext('2d')!
    const img = ctx.createImageData(w, h), d = img.data
    // The char mask's value → the burn's bands: faint yellowing, light brown, dark brown, black char.
    const bands: Array<[number, number, number, number, number]> = [[0.08, 191, 138, 74, 0], [0.3, 191, 138, 74, 80], [0.45, 138, 84, 41, 150], [0.62, 59, 31, 15, 230], [1, 18, 8, 4, 250]]
    let any = false
    for (let p = 0; p < d.length; p += 4) {
      const v = src[p] / 255
      if (v < bands[0][0]) continue
      any = true
      let k = 1
      while (k < bands.length - 1 && v > bands[k][0]) k++
      const [va, ra, ga, ba, aa] = bands[k - 1], [vb, rb, gb, bb, ab] = bands[k]
      const t = Math.min(1, Math.max(0, (v - va) / (vb - va)))
      d[p] = ra + (rb - ra) * t; d[p + 1] = ga + (gb - ga) * t; d[p + 2] = ba + (bb - ba) * t; d[p + 3] = aa + (ab - aa) * t
    }
    if (!any) return null
    ctx.putImageData(img, 0, 0)
    return cv.toDataURL()
  }

  clear() {
    this.page = null
    this.cardBox = null
    this.holes.clear()
    this.parts = []
    this.lastTip = null
    this.warmUntil = 0
    this.clearSim()
    const gl = this.gl
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, this.W, this.H)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    this.sparkCtx.setTransform(1, 0, 0, 1, 0, 0)
    this.sparkCtx.clearRect(0, 0, this.sparkCanvas.width, this.sparkCanvas.height)
    if (this.glowCtx && this.glowCanvas) this.glowCtx.clearRect(0, 0, this.glowCanvas.width, this.glowCanvas.height)
  }

  /**
   * Draw one frame. `trail` holds the cut (oldest first, with the time each
   * point was reached), `tip` the blade's current point or null when lifted,
   * `burnMs` how long the cut takes to close, `power` (0..1) how hard the
   * blade burns: a weak one leaves a thin scorch with little fire and few
   * sparks. Returns false once nothing is left on screen, so the caller can
   * stop its loop.
   */
  frame(now: number, dtMs: number, trail: SaberPoint[], tip: { x: number; y: number } | null, burnMs: number, power = 1): boolean {
    const pw = Math.min(1, Math.max(0, power))
    // Power stages, like a laser cutter on a painted panel: the dot intensifies,
    // the paint scorches and smokes, flame bursts out, the metal opens into a
    // molten cut, and at the very top the sparks fly.
    const ramp = (a: number, b: number) => { const x = Math.min(1, Math.max(0, (pw - a) / (b - a))); return x * x * (3 - 2 * x) }
    const glow = ramp(0, 0.3)
    const scorch = ramp(0.1, 0.35)
    const smoke = ramp(0.22, 0.42)
    const fire = ramp(0.45, 0.7)
    const cut = ramp(0.5, 0.8)
    const embers = ramp(0.6, 0.85)
    const sparks = ramp(0.72, 0.95)
    // Crossing into flame: a short burst before it settles.
    if (tip && this.lastPower < FLASH_AT && pw >= FLASH_AT) this.burstUntil = now + BURST_MS
    this.lastPower = pw
    const burst = Math.max(0, (this.burstUntil - now) / BURST_MS)
    const flame = Math.max(fire, burst)
    const { W, H, mask } = this
    const k = Math.min(3, Math.max(0.25, dtMs / (1000 / 60)))
    const aspect = W / H

    // 1. The mask: R = how open the cut is here, G = how fresh (hot); B = flame source.
    mask.globalCompositeOperation = 'source-over'
    mask.fillStyle = '#000'
    mask.fillRect(0, 0, W, H)
    mask.lineCap = 'round'
    mask.lineJoin = 'round'
    mask.globalCompositeOperation = 'lighten' // max, not sum: no beads where segments overlap
    const full = RIFT_WIDTH * H * (0.3 + 0.7 * cut)
    let alive = false
    for (let i = 1; i < trail.length; i++) {
      const a = trail[i - 1], b = trail[i]
      if (b.gap) continue
      const age = now - b.t
      const life = 1 - age / burnMs
      if (life <= 0) continue
      alive = true
      if (scorch <= 0) continue // the plain intensifying dot leaves no mark yet
      const opening = Math.min(1, 0.55 + (0.45 * age) / OPEN_MS)
      const width = full * (b.w ?? 1) * opening * Math.pow(life, 0.55)
      if (width < 0.6) continue
      // Power sets how deep (R: a weak blade only scorches, never opens a hole) and how hot (G) it burns.
      // Below the cut, R stays under the shader's opening threshold: char, no hole.
      const fresh = Math.round(255 * Math.pow(life, 1.3) * (0.3 * scorch + 0.7 * cut))
      mask.strokeStyle = `rgb(${Math.round(255 * (0.11 * scorch + 0.89 * cut))},${fresh},0)`
      mask.lineWidth = width
      mask.beginPath()
      mask.moveTo(a.x * W, a.y * H)
      mask.lineTo(b.x * W + 0.01, b.y * H) // never zero-length: a resting blade still burns a round pit
      mask.stroke()
    }
    mask.globalCompositeOperation = 'lighter'
    if (tip) {
      const src = Math.max(smoke * 0.5, flame)
      const r = 0.045 * H * (0.8 + 0.4 * Math.random()) * (0.4 + 0.6 * pw) * (1 + 1.4 * burst)
      const g = mask.createRadialGradient(tip.x * W, tip.y * H, 0, tip.x * W, tip.y * H, r)
      g.addColorStop(0, `rgba(0,0,255,${src})`)
      g.addColorStop(1, 'rgba(0,0,0,0)')
      mask.fillStyle = g
      mask.fillRect(tip.x * W - r, tip.y * H - r, r * 2, r * 2)
      this.warmUntil = now + 2600
    }
    const dts = Math.min(0.05, dtMs / 1000)
    // The laser holes' lingering fires: they spread, and their flame goes into the mask.
    this.holes.step(mask, dts, full)
    if (this.holes.burning) this.warmUntil = now + 2600
    // Burnt-out fires keep their char but not the loop (once their halo has faded).
    if (this.holes.alive) alive = true
    // Flames lick along the freshest part of the cut.
    for (let i = 1; i < trail.length; i++) {
      const age = now - trail[i].t
      if (age > 320 || trail[i].gap) continue
      const v = Math.round(110 * (1 - age / 320) * Math.max(smoke * 0.4, flame))
      mask.strokeStyle = `rgb(0,0,${v})`
      mask.lineWidth = full * 0.7
      mask.beginPath()
      mask.moveTo(trail[i - 1].x * W, trail[i - 1].y * H)
      mask.lineTo(trail[i].x * W, trail[i].y * H)
      mask.stroke()
    }
    mask.globalCompositeOperation = 'source-over'

    // The char mask: the same line, kept CHAR_FACTOR times longer, fading slowly.
    const cc = this.charCtx
    cc.globalCompositeOperation = 'source-over'
    cc.fillStyle = '#000'
    cc.fillRect(0, 0, W, H)
    cc.lineCap = 'round'
    cc.lineJoin = 'round'
    cc.globalCompositeOperation = 'lighten'
    const charMs = burnMs * CHAR_FACTOR
    let charAlive = false
    if (scorch > 0) for (let i = 1; i < trail.length; i++) {
      const a = trail[i - 1], b = trail[i]
      if (b.gap) continue
      const l = 1 - (now - b.t) / charMs
      if (l <= 0) continue
      charAlive = true
      const v = Math.round(255 * Math.pow(l, 0.6))
      cc.strokeStyle = `rgb(${v},${v},${v})`
      cc.lineWidth = Math.max(1, full * 0.9 * (b.w ?? 1))
      cc.beginPath()
      cc.moveTo(a.x * W, a.y * H)
      cc.lineTo(b.x * W + 0.01, b.y * H)
      cc.stroke()
    }
    // The cut's own scorch, too, only lands on paper that is still there.
    if (charAlive && this.holes.hasHoles) {
      cc.globalCompositeOperation = 'source-over'
      cc.fillStyle = '#000'
      this.holes.fillHoles(cc)
    }
    // Where the laser holes' fires have burnt, the paper is charred, and it stays charred.
    this.holes.drawChar(cc, full)
    if (charAlive) alive = true
    // The page burn: its flames into the fire mask, its char and scorch into the char mask.
    if (this.page) {
      this.page.step(dts)
      this.page.draw(mask, cc)
      this.warmUntil = now + 2600
      alive = true
    }

    const gl = this.gl
    gl.activeTexture(gl.TEXTURE2)
    gl.bindTexture(gl.TEXTURE_2D, this.charTex)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, this.charCanvas)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, this.maskTex)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, this.maskCanvas)

    const t = (now - this.t0) / 1000
    const warm = now < this.warmUntil
    const bindQuad = (p: WebGLProgram) => {
      const loc = gl.getAttribLocation(p, 'p')
      gl.bindBuffer(gl.ARRAY_BUFFER, this.quad)
      gl.enableVertexAttribArray(loc)
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
    }

    // 2. Fire + smoke step (ping-pong).
    const read = this.flip ? this.texB : this.texA
    const writeFb = this.flip ? this.fbA : this.fbB
    const wrote = this.flip ? this.texA : this.texB
    if (warm) {
      gl.useProgram(this.simP)
      bindQuad(this.simP)
      gl.bindFramebuffer(gl.FRAMEBUFFER, writeFb)
      gl.viewport(0, 0, this.simW, this.simH)
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, read)
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.maskTex)
      const u = (n: string) => gl.getUniformLocation(this.simP, n)
      gl.uniform1i(u('prev'), 0); gl.uniform1i(u('src'), 1)
      gl.uniform2f(u('px'), 1 / this.simW, 1 / this.simH)
      gl.uniform1f(u('t'), t); gl.uniform1f(u('aspect'), aspect); gl.uniform1f(u('k'), k)
      gl.uniform1f(u('fireMix'), Math.max(fire, burst, this.holes.burning || this.page ? 1 : 0))
      // Where the paper is burning: centre and radius (the hole plus its furthest reach), in sim uv.
      const calm = new Float32Array(24)
      this.holes.calmZones(full, 5).forEach((z, i) => calm.set(z, i * 4))
      // A page burn is paper fire too: calmer air over the whole card (the last slot), so its flames swirl less.
      if (this.page) { const p = this.page; calm.set([(p.x0 + p.bw / 2) / W, 1 - (p.y0 + p.bh / 2) / H, Math.hypot(p.bw, p.bh) / 2 / H, 1], 20) }
      gl.uniform4fv(u('calm'), calm)
      gl.uniform2f(u('wind'), this.page ? 1.1 * this.page.dirX : 0, this.page ? 0.9 : 0) // a gentle lift, leaning the way the page burn travels
      gl.uniform1f(u('cool'), this.page ? 0.97 : 0.93)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
      this.flip = !this.flip
    }
    const fireTex = warm ? wrote : read

    // 3. Composite to the screen.
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, W, H)
    gl.useProgram(this.showP)
    bindQuad(this.showP)
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.maskTex)
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, fireTex)
    const s = (n: string) => gl.getUniformLocation(this.showP, n)
    gl.uniform1i(s('mask'), 0); gl.uniform1i(s('fire'), 1)
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.charTex); gl.activeTexture(gl.TEXTURE0)
    gl.uniform1i(s('charm'), 2)
    gl.uniform1f(s('charAmt'), Math.max(scorch, this.holes.any || this.page ? 1 : 0))
    // Blur and softness radii in simulation pixels, as they always were: the same size on screen,
    // just drawn at the output's sharper resolution.
    gl.uniform2f(s('px'), 1 / this.simW, 1 / this.simH)
    gl.uniform2f(s('tip'), tip ? tip.x : -9, tip ? 1 - tip.y : -9)
    gl.uniform1f(s('t'), t); gl.uniform1f(s('aspect'), aspect)
    // The tip fades in over the laser's fade-out (LaserOverlay), so the handover is a crossfade.
    // The contact point is drawn here, normal-blended, so it reads on any slide. Only
    // its ambient bloom is additive, on the glow canvas (see particles).
    this.contact = tip ? {
      core: (0.45 + 0.55 * glow + 0.6 * burst) * ramp(0.03, 0.2),
      r: 0.009 + 0.006 * glow + 0.003 * fire + 0.006 * burst,
      white: ramp(0.12, 0.5),
    } : null
    gl.uniform1f(s('core'), this.contact ? this.contact.core : 0)
    gl.uniform1f(s('coreR'), this.contact ? this.contact.r : 0.01)
    gl.uniform1f(s('white'), this.contact ? this.contact.white : 0)
    gl.uniform1f(s('paint'), scorch * (1 - cut))
    gl.uniform3f(s('blade'), BLADE[0], BLADE[1], BLADE[2])
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)

    // 4. Sparks and embers.
    this.particles(now, k, trail, tip, burnMs, sparks + burst * 0.5, embers)

    // A GPU that can't keep up: note it while things burn (a frame well past 60 Hz), and step the
    // output resolution down once they have stopped (never mid-burn: a resize clears the fire).
    if (!document.hidden && dtMs < 250) { if (dtMs > 24) this.slowFrames++; else this.fastFrames++ }
    if (!warm && !alive && !tip && !this.parts.length) {
      // Burnt-out fires leave their scorch on screen: the last frame stays up and the loop rests.
      if (this.holes.any) { this.clearSim(); this.lastTip = null; return false }
      this.clear()
      // Nothing on screen any more: a safe moment to step the output resolution down.
      if (this.slowFrames > 30 && this.slowFrames > this.fastFrames * 0.2 && this.quality < QUALITY_STEPS.length - 1) {
        this.quality++
        this.fit()
      }
      this.slowFrames = 0; this.fastFrames = 0
      return false
    }
    return true
  }

  private particles(now: number, k: number, trail: SaberPoint[], tip: { x: number; y: number } | null, burnMs: number, sparkAmt: number, emberAmt: number) {
    const pw = Math.min(1, sparkAmt)
    const ctx = this.sparkCtx
    const cw = this.sparkCanvas.width, ch = this.sparkCanvas.height
    const unit = ch / 1000 // particle sizes and speeds scale with the screen
    const rnd = (a: number, b: number) => a + Math.random() * (b - a)

    if (tip) {
      const x = tip.x * cw, y = tip.y * ch
      let mx = 0, my = 0
      if (this.lastTip) { mx = x - this.lastTip.x * cw; my = y - this.lastTip.y * ch }
      const speed = Math.hypot(mx, my) / unit // per frame, in 1/1000ths of the height
      // A steady fizz at the contact point, a spray when the blade cuts fast.
      const back = speed > 1 ? Math.atan2(-my, -mx) : -Math.PI / 2
      const drag = 0.6 + Math.min(1.5, speed * 0.05)
      const top = pw * pw * pw // near full power only
      // Layer 1, fine sparks: small, frequent, fast, short-lived. A steady fizz that grows with power.
      const fine = pw <= 0 ? 0 : Math.min(22, Math.floor((1 + speed * 0.3) * pw * (1 + 1.2 * top) + Math.random() * (2 * pw + 2 * top)))
      for (let i = 0; i < fine; i++) {
        const a = back + rnd(-0.9, 0.9) * (1 + 0.3 * top)
        const v = rnd(4, 10) * unit * drag * (0.5 + 0.5 * pw) * (1 + rnd(0, 0.5) * top)
        this.parts.push({ x, y, px: x, py: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - rnd(0, 2) * unit,
          life: rnd(200, 550), age: 0, kind: 0, size: rnd(0.8, 1.6) * unit })
      }
      // Layer 2, big sparks: larger, rare and random in timing, direction and size;
      // they fly further and live longer. They only come in near the top.
      if (top > 0.15 && Math.random() < 0.22 * top * k) {
        const n = Math.random() < 0.25 ? Math.floor(rnd(2, 5)) : 1
        for (let i = 0; i < n; i++) {
          const a = back + rnd(-1.4, 1.4)
          const v = rnd(5, 14) * unit * drag
          this.parts.push({ x, y, px: x, py: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - rnd(1, 4) * unit,
            life: rnd(600, 1300), age: 0, kind: 0, size: rnd(2.2, 4) * unit })
        }
      }
    }
    this.lastTip = tip

    // Embers lift off the hot lips of the cut: a few, at random places along it,
    // not a steady row (about one a second per screen-width of fresh cut, at full power).
    const tries = trail.length * 0.004 * k * emberAmt
    for (let n = Math.floor(tries) + (Math.random() < tries % 1 ? 1 : 0); n > 0; n--) {
      const i = 1 + Math.floor(Math.random() * (trail.length - 1))
      if (i >= trail.length) break
      const life = 1 - (now - trail[i].t) / burnMs
      if (trail[i].gap || life <= 0.15 || Math.random() > life) continue
      const side = (Math.random() < 0.5 ? -1 : 1) * rnd(0.5, 1.2)
      const a = trail[i - 1], b = trail[i]
      const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx * cw, dy * ch) || 1
      const off = (RIFT_WIDTH * 0.5 * ch) * Math.pow(life, 0.55) * side
      const x = b.x * cw + (-dy * ch / len) * off, y = b.y * ch + (dx * cw / len) * off
      this.parts.push({ x, y, px: x, py: y, vx: rnd(-0.7, 0.7) * unit, vy: -rnd(0.6, 2.2) * unit, // a small pop up, then they fall
        life: rnd(900, 3000) * (0.6 + 0.4 * life), age: 0, kind: 1, size: rnd(0.8, 2.4) * unit })
    }
    if (this.parts.length > 1600) this.parts.splice(0, this.parts.length - 1600)

    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, cw, ch)
    ctx.globalCompositeOperation = 'lighter'
    ctx.lineCap = 'round'
    // The contact's ambient bloom: the only additive layer, on its own canvas, so it
    // brightens the slide's colours around the hot point.
    const gc = this.glowCtx
    if (gc && this.glowCanvas) {
      gc.setTransform(1, 0, 0, 1, 0, 0)
      gc.clearRect(0, 0, this.glowCanvas.width, this.glowCanvas.height)
      if (tip && this.contact && this.contact.core > 0.003) {
        const { core, r } = this.contact
        const x = tip.x * cw, y = tip.y * ch, R = r * ch * 3.6
        const a = core * (0.85 + 0.15 * Math.random())
        const g = gc.createRadialGradient(x, y, 0, x, y, R)
        g.addColorStop(0, `rgba(255,46,30,${0.42 * a})`)
        g.addColorStop(0.4, `rgba(255,40,24,${0.15 * a})`)
        g.addColorStop(1, 'rgba(255,40,24,0)')
        gc.fillStyle = g
        gc.beginPath(); gc.arc(x, y, R, 0, Math.PI * 2); gc.fill()
      }
    }
    const keep: Particle[] = []
    const dt = k * (1000 / 60)
    for (const p of this.parts) {
      p.age += dt
      if (p.age >= p.life) continue
      p.px = p.x; p.py = p.y
      const f = p.age / p.life
      if (p.kind === 0) {
        p.vy += 0.32 * unit * k           // sparks fall
        p.vx *= Math.pow(0.985, k)
        p.x += p.vx * k; p.y += p.vy * k
        // white → yellow → orange as it cools; drawn as a short streak
        const g = Math.round(235 - 150 * f), b = Math.round(200 * (1 - f) * (1 - f))
        ctx.strokeStyle = `rgba(255,${g},${b},${(1 - f) * 0.95})`
        ctx.lineWidth = p.size * (1 - f * 0.5)
        ctx.beginPath(); ctx.moveTo(p.px - p.vx * k * 2.2, p.py - p.vy * k * 2.2); ctx.lineTo(p.x, p.y); ctx.stroke()
      } else {
        // embers: heavier glowing flakes; gravity pulls them down, the air slows and wobbles them
        p.vx += Math.sin(p.age * 0.006 + p.size * 9) * 0.012 * unit * k
        p.vx *= Math.pow(0.99, k)
        p.vy += 0.07 * unit * k
        p.vy *= Math.pow(0.985, k)
        p.x += p.vx * k; p.y += p.vy * k
        const flick = 0.65 + 0.35 * Math.sin(p.age * 0.03 + p.size * 31)
        const a = (f < 0.1 ? f / 0.1 : 1 - (f - 0.1) / 0.9) * flick
        // A glow, not a disc: hot and bright in the middle, fading to nothing at the edge.
        const g = Math.round(150 - 100 * f)
        const rad = p.size * 2.6 * (1 - 0.35 * f)
        const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, rad)
        glow.addColorStop(0, `rgba(255,${Math.min(255, g + 90)},${Math.round(120 * (1 - f))},${a})`)
        glow.addColorStop(0.3, `rgba(255,${g},${Math.round(30 * (1 - f))},${a * 0.55})`)
        glow.addColorStop(1, `rgba(255,${g},20,0)`)
        ctx.fillStyle = glow
        ctx.beginPath(); ctx.arc(p.x, p.y, rad, 0, Math.PI * 2); ctx.fill()
      }
      keep.push(p)
    }
    this.parts = keep
    ctx.globalCompositeOperation = 'source-over'
  }

  dispose() {
    const ext = this.gl.getExtension('WEBGL_lose_context')
    ext?.loseContext()
  }
}
