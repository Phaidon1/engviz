/**
 * Signals & systems helpers: convolution, AC impedance, PID closed loop.
 */
import { rk4Step } from './integrators'

/* ───────────── Convolution ───────────── */

/**
 * Numerical convolution of sampled f and g on a shared uniform grid starting
 * at t0 with spacing dt (Riemann sum, which is exact for piecewise-constant
 * signals). Output y[k] approximates (f*g)(2·t0 + k·dt) for k = 0..2N−2.
 */
export function convolve(f: ArrayLike<number>, g: ArrayLike<number>, dt: number): Float64Array {
  const n = f.length
  const m = g.length
  const y = new Float64Array(n + m - 1)
  for (let i = 0; i < n; i++) {
    if (f[i] === 0) continue
    for (let j = 0; j < m; j++) y[i + j] += f[i] * g[j] * dt
  }
  return y
}

/** (f*g)(t) = ∫ f(τ) g(t−τ) dτ by midpoint rule over [a, b]. */
export function convolveAt(f: (x: number) => number, g: (x: number) => number, t: number, a: number, b: number, n = 800) {
  const h = (b - a) / n
  let s = 0
  for (let i = 0; i < n; i++) {
    const tau = a + (i + 0.5) * h
    s += f(tau) * g(t - tau)
  }
  return s * h
}

/* ───────────── AC circuits ───────────── */

export interface Complex {
  re: number
  im: number
}

/** Series impedance of R, L, C at angular frequency ω. Omit an element with 0 (L) or Infinity (C). */
export function seriesImpedance(R: number, L: number, C: number, w: number): Complex {
  const XL = w * L
  const XC = Number.isFinite(C) && C > 0 ? -1 / (w * C) : 0
  return { re: R, im: XL + XC }
}

export const magnitude = (z: Complex) => Math.hypot(z.re, z.im)
export const phase = (z: Complex) => Math.atan2(z.im, z.re)
export const resonantFrequency = (L: number, C: number) => 1 / (2 * Math.PI * Math.sqrt(L * C))

/* ───────────── PID on a hovering drone ───────────── */

export interface DroneParams {
  m: number // kg
  g: number // m/s²
  c: number // linear drag, N·s/m
  uMax: number // thrust ceiling, N (min is 0: rotors can't pull down)
}

export interface Gains {
  kp: number
  ki: number
  kd: number
}

/**
 * Altitude loop: m ẍ = u − m g − c ẋ, with u = sat(Kp e + Ki ∫e + Kd ė),
 * e = r − x. Derivative acts on measurement (ė = −ẋ for a step) so a setpoint
 * step does not produce an infinite kick. No gravity feed-forward: holding
 * altitude needs the integral term, which is the point of the lesson.
 *
 * Integrator uses conditional anti-windup: it stops integrating while the
 * actuator is saturated in the direction that would make it worse.
 */
export function simulateDroneStep(
  gains: Gains,
  p: DroneParams,
  setpoint = 1,
  tEnd = 10,
  h = 0.002,
  saturate = true,
) {
  const n = Math.round(tEnd / h)
  const t = new Float64Array(n + 1)
  const x = new Float64Array(n + 1)
  const u = new Float64Array(n + 1)
  const y = Float64Array.from([0, 0, 0]) // [x, v, ∫e]
  const control = (s: ArrayLike<number>) => {
    const e = setpoint - s[0]
    const raw = gains.kp * e + gains.ki * s[2] - gains.kd * s[1]
    return saturate ? Math.min(p.uMax, Math.max(0, raw)) : raw
  }
  const f = (_t: number, s: ArrayLike<number>, out: Float64Array) => {
    const e = setpoint - s[0]
    const raw = gains.kp * e + gains.ki * s[2] - gains.kd * s[1]
    const uu = saturate ? Math.min(p.uMax, Math.max(0, raw)) : raw
    const clamped = uu !== raw
    out[0] = s[1]
    out[1] = (uu - p.m * p.g - p.c * s[1]) / p.m
    out[2] = clamped && Math.sign(e) === Math.sign(raw - uu) ? 0 : e
  }
  u[0] = control(y)
  for (let i = 1; i <= n; i++) {
    rk4Step(f, (i - 1) * h, y, h)
    t[i] = i * h
    x[i] = y[0]
    u[i] = control(y)
  }
  return { t, x, u }
}

export interface StepMetrics {
  /** Peak overshoot as a fraction of the setpoint (0.1 = 10 %). */
  overshoot: number
  peakTime: number
  /** Last time the response is outside ±band of the final value; NaN if it never settles. */
  settlingTime: number
  /** 10 % → 90 % rise time; NaN if never reached. */
  riseTime: number
  /** Setpoint minus final value (averaged over the last 5 % of the run). */
  steadyStateError: number
}

export function stepMetrics(t: ArrayLike<number>, x: ArrayLike<number>, setpoint = 1, band = 0.02): StepMetrics {
  const n = x.length
  let peak = -Infinity
  let peakTime = 0
  for (let i = 0; i < n; i++) if (x[i] > peak) ((peak = x[i]), (peakTime = t[i]))
  const tail = Math.max(1, Math.floor(n * 0.05))
  let final = 0
  for (let i = n - tail; i < n; i++) final += x[i]
  final /= tail
  // Settling is judged against the setpoint so a run with steady-state error never "settles".
  let settlingTime = NaN
  for (let i = n - 1; i >= 0; i--) {
    if (Math.abs(x[i] - setpoint) > band * Math.abs(setpoint)) {
      settlingTime = i === n - 1 ? NaN : t[i + 1]
      break
    }
    if (i === 0) settlingTime = 0
  }
  let t10 = NaN
  let t90 = NaN
  for (let i = 0; i < n; i++) {
    if (Number.isNaN(t10) && x[i] >= 0.1 * setpoint) t10 = t[i]
    if (Number.isNaN(t90) && x[i] >= 0.9 * setpoint) {
      t90 = t[i]
      break
    }
  }
  return {
    overshoot: Math.max(0, (peak - setpoint) / setpoint),
    peakTime,
    settlingTime,
    riseTime: t90 - t10,
    steadyStateError: setpoint - final,
  }
}

/* ───────────── Rigid bodies (inertia module) ───────────── */

/** I/(m r²) for bodies rolling without slipping. */
export const SHAPE_K = { hoop: 1, disk: 0.5, sphere: 0.4 } as const
export type Shape = keyof typeof SHAPE_K

/** Rolling acceleration down an incline: a = g sinθ / (1 + k). Independent of m and r. */
export const rollingAccel = (k: number, theta: number, g = 9.81) => (g * Math.sin(theta)) / (1 + k)

/** Fraction of kinetic energy that is translational / rotational when rolling. */
export const keSplit = (k: number) => ({ trans: 1 / (1 + k), rot: k / (1 + k) })
