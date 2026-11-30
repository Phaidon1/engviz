export const TAU = Math.PI * 2

export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x))
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const invLerp = (a: number, b: number, x: number) => (x - a) / (b - a)
export const remap = (x: number, a0: number, a1: number, b0: number, b1: number) =>
  lerp(b0, b1, invLerp(a0, a1, x))

export function linspace(a: number, b: number, n: number): Float64Array {
  const out = new Float64Array(n)
  if (n === 1) {
    out[0] = a
    return out
  }
  const d = (b - a) / (n - 1)
  for (let i = 0; i < n; i++) out[i] = a + i * d
  return out
}

/** Composite trapezoid rule over uniformly spaced samples. */
export function trapz(y: ArrayLike<number>, dx: number): number {
  let s = 0
  for (let i = 1; i < y.length; i++) s += 0.5 * (y[i - 1] + y[i]) * dx
  return s
}

/** Round to a "nice" step for slider display (1, 2, 5 × 10^k). */
export function niceStep(range: number, target = 100): number {
  const raw = range / target
  const p = Math.pow(10, Math.floor(Math.log10(raw)))
  const m = raw / p
  return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p
}

export function decimalsFor(step: number): number {
  if (step >= 1) return 0
  return Math.min(6, Math.ceil(-Math.log10(step) - 1e-9))
}

/** Format a number for display in equations and readouts. */
export function fmt(x: number, digits = 2): string {
  if (!Number.isFinite(x)) return x > 0 ? '\\infty' : x < 0 ? '-\\infty' : '—'
  if (Object.is(x, -0) || Math.abs(x) < 0.5 * Math.pow(10, -digits)) x = 0
  return x.toFixed(digits)
}

/** Nicely rounded tick positions covering [a, b], roughly `count` of them. */
export function niceTicks(a: number, b: number, count = 5): number[] {
  if (!(b > a)) return [a]
  const step = niceStep(b - a, count)
  const start = Math.ceil(a / step - 1e-9) * step
  const ticks: number[] = []
  for (let v = start; v <= b + step * 1e-9; v += step) ticks.push(Math.abs(v) < step * 1e-9 ? 0 : v)
  return ticks
}
