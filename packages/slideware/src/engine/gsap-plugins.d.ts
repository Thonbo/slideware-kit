/**
 * GSAP plugin module declarations.
 *
 * GSAP ships Flip and Observer as ambient type declarations (not modules),
 * which breaks named imports on Windows. These shims tell TypeScript that
 * the JS files at these paths export the plugin classes correctly.
 */

declare module 'gsap/Flip' {
  import type { GSAPStatic } from 'gsap'
  const Flip: {
    getState(targets: gsap.DOMTarget | string, vars?: Record<string, unknown>): unknown
    from(state: unknown, vars?: gsap.TweenVars): gsap.core.Timeline
    to(targets: gsap.DOMTarget | string, vars: gsap.TweenVars): gsap.core.Timeline
    fit(target: gsap.DOMTarget, destination: gsap.DOMTarget, vars?: gsap.TweenVars): gsap.core.Tween
    isFlipping(target: Element): boolean
  } & { readonly version: string } & Parameters<GSAPStatic['registerPlugin']>[0]
  export { Flip }
  export default Flip
}

declare module 'gsap/CustomEase' {
  const CustomEase: {
    create(id: string, data: string, vars?: Record<string, unknown>): string
    getSVGData(ease: string | ((t: number) => number), vars?: Record<string, unknown>): string
    getRatio(progress: number): number
  } & Parameters<import('gsap').GSAPStatic['registerPlugin']>[0]
  export { CustomEase }
  export default CustomEase
}

declare module 'gsap/Observer' {
  const Observer: {
    create(vars: Record<string, unknown>): { kill(): void; enable(): void; disable(): void }
    getAll(): unknown[]
    getById(id: string): unknown
  } & Parameters<import('gsap').GSAPStatic['registerPlugin']>[0]
  export { Observer }
  export default Observer
}
