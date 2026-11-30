/**
 * Hand-written ODE integrators. No physics engine.
 *
 * State vectors are plain number arrays (or Float64Array) so the same code
 * serves 1-DOF toys and the 3D modules later on.
 */

export type Vec = number[] | Float64Array
/** dy/dt = f(t, y). Must return a new array (or write into `out` if given). */
export type Deriv = (t: number, y: Vec, out: Float64Array) => void

/** Scratch buffers reused across calls so the hot loop does not allocate. */
class Scratch {
  n = 0
  k1 = new Float64Array(0)
  k2 = new Float64Array(0)
  k3 = new Float64Array(0)
  k4 = new Float64Array(0)
  tmp = new Float64Array(0)
  ensure(n: number) {
    if (n === this.n) return
    this.n = n
    this.k1 = new Float64Array(n)
    this.k2 = new Float64Array(n)
    this.k3 = new Float64Array(n)
    this.k4 = new Float64Array(n)
    this.tmp = new Float64Array(n)
  }
}
const scratch = new Scratch()

/**
 * One classical fourth-order Runge–Kutta step, in place.
 * Global error O(h^4). Not symplectic: energy drifts slowly in conservative
 * systems, which is fine for damped/driven systems (PID, circuits, heat).
 */
export function rk4Step(f: Deriv, t: number, y: Float64Array, h: number): void {
  const n = y.length
  scratch.ensure(n)
  const { k1, k2, k3, k4, tmp } = scratch

  f(t, y, k1)
  for (let i = 0; i < n; i++) tmp[i] = y[i] + 0.5 * h * k1[i]
  f(t + 0.5 * h, tmp, k2)
  for (let i = 0; i < n; i++) tmp[i] = y[i] + 0.5 * h * k2[i]
  f(t + 0.5 * h, tmp, k3)
  for (let i = 0; i < n; i++) tmp[i] = y[i] + h * k3[i]
  f(t + h, tmp, k4)
  for (let i = 0; i < n; i++) y[i] += (h / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i])
}

/** Acceleration a(x, v, t) for second-order systems x'' = a. */
export type Accel = (x: Float64Array, v: Float64Array, t: number, out: Float64Array) => void

const vvScratch = { a0: new Float64Array(0), a1: new Float64Array(0) }

/**
 * Velocity Verlet (kick-drift-kick). Second order and symplectic when `a`
 * depends on x only, so energy errors stay bounded forever instead of
 * drifting. Use for orbits, springs, rotating frames, gyroscopes.
 *
 * If `a` depends on v (damping), it is evaluated with the half-step velocity,
 * which keeps it second order but no longer strictly symplectic.
 */
export function velocityVerletStep(
  accel: Accel,
  t: number,
  x: Float64Array,
  v: Float64Array,
  h: number,
): void {
  const n = x.length
  if (vvScratch.a0.length !== n) {
    vvScratch.a0 = new Float64Array(n)
    vvScratch.a1 = new Float64Array(n)
  }
  const { a0, a1 } = vvScratch
  accel(x, v, t, a0)
  for (let i = 0; i < n; i++) {
    v[i] += 0.5 * h * a0[i]
    x[i] += h * v[i]
  }
  accel(x, v, t + h, a1)
  for (let i = 0; i < n; i++) v[i] += 0.5 * h * a1[i]
}

/**
 * Semi-implicit (symplectic) Euler: v first, then x with the new v.
 * First order, symplectic, one force evaluation. Cheap and robust for
 * interactive toys where stability matters more than accuracy.
 */
export function symplecticEulerStep(
  accel: Accel,
  t: number,
  x: Float64Array,
  v: Float64Array,
  h: number,
): void {
  const n = x.length
  if (vvScratch.a0.length !== n) {
    vvScratch.a0 = new Float64Array(n)
    vvScratch.a1 = new Float64Array(n)
  }
  const a = vvScratch.a0
  accel(x, v, t, a)
  for (let i = 0; i < n; i++) {
    v[i] += h * a[i]
    x[i] += h * v[i]
  }
}

/**
 * Integrate with RK4 over [t0, t1] with fixed step h, returning samples.
 * Used for precomputed curves (e.g. step responses) and in tests.
 */
export function rk4Solve(
  f: Deriv,
  y0: Vec,
  t0: number,
  t1: number,
  h: number,
): { t: Float64Array; y: Float64Array[] } {
  const steps = Math.max(1, Math.round((t1 - t0) / h))
  const dt = (t1 - t0) / steps
  const y = Float64Array.from(y0)
  const ts = new Float64Array(steps + 1)
  const ys: Float64Array[] = [Float64Array.from(y)]
  ts[0] = t0
  for (let s = 1; s <= steps; s++) {
    rk4Step(f, t0 + (s - 1) * dt, y, dt)
    ts[s] = t0 + s * dt
    ys.push(Float64Array.from(y))
  }
  return { t: ts, y: ys }
}
