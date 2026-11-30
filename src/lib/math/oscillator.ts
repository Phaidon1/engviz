/**
 * Damped spring–mass oscillator: m ẍ + c ẋ + k x = 0.
 * Used by the component-kit preview sim and as a known-answer test case.
 */

export interface OscParams {
  m: number
  c: number
  k: number
}

export const naturalFrequency = ({ m, k }: OscParams) => Math.sqrt(k / m)
export const dampingRatio = ({ m, c, k }: OscParams) => c / (2 * Math.sqrt(k * m))
export const period = (p: OscParams) => (2 * Math.PI) / naturalFrequency(p)

/** Acceleration for the integrators. */
export function oscAccel(p: OscParams) {
  return (x: Float64Array, v: Float64Array, _t: number, out: Float64Array) => {
    out[0] = (-p.c * v[0] - p.k * x[0]) / p.m
  }
}

/** Closed-form x(t) for the underdamped case (ζ < 1), starting at rest from x0. */
export function underdampedX(p: OscParams, x0: number, t: number): number {
  const wn = naturalFrequency(p)
  const z = dampingRatio(p)
  if (z >= 1) throw new Error('underdampedX requires ζ < 1')
  const wd = wn * Math.sqrt(1 - z * z)
  return x0 * Math.exp(-z * wn * t) * (Math.cos(wd * t) + ((z * wn) / wd) * Math.sin(wd * t))
}

export const energy = (p: OscParams, x: number, v: number) => 0.5 * p.m * v * v + 0.5 * p.k * x * x
