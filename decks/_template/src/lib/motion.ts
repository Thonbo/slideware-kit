/** Reduced motion: builds still step, but they cut instead of move. */
export const reduced = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

export const dur = (seconds: number) => (reduced() ? 0 : seconds)

/** Resolve a semantic token to a real colour, so GSAP can tween it and a theme switch is respected. */
export const tok = (name: string) =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim()
