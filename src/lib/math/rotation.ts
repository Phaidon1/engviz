/**
 * Phase 5 mechanics: heavy symmetric top (gyroscope) and motion seen from a
 * rotating frame. Hand-written, integrated with RK4.
 */
import { rk4Step } from './integrators'
import type { P3 } from './fields'

/* ───────────── Gyroscope: heavy symmetric top pivoted at one end ───────────── */

export interface TopParams {
  I1: number // transverse moment about the pivot
  I3: number // about the axle
  m: number
  g: number
  l: number // pivot → centre of mass
}

export interface TopState {
  theta: number // axle angle from vertical (+z); π/2 = horizontal
  thetaDot: number
  phi: number // precession azimuth
  psi: number // spin angle (for drawing)
  omega3: number // spin about the axle (held by a motor when changed live)
  pPhi: number // conserved vertical angular momentum
}

/** Precession rate from the conserved quantities. */
export const phiDot = (p: TopParams, s: Pick<TopState, 'theta' | 'omega3' | 'pPhi'>) =>
  (s.pPhi - p.I3 * s.omega3 * Math.cos(s.theta)) / (p.I1 * Math.sin(s.theta) ** 2)

/** The textbook fast-top result Ω_p = m g l / (I3 ω3) (exact for steady precession with a horizontal axle). */
export const fastTopPrecession = (p: TopParams, omega3: number) => (p.m * p.g * p.l) / (p.I3 * omega3)

/**
 * Initial state. `steady` starts on the slow steady-precession solution (no
 * wobble); otherwise the wheel is released with no precession and nutates.
 */
export function topInit(p: TopParams, theta0: number, omega3: number, steady: boolean): TopState {
  let pd = 0
  if (steady) {
    const c = Math.cos(theta0)
    const a = p.I3 * omega3
    // I1 φ̇² cosθ − I3 ω3 φ̇ + m g l = 0, slow root
    pd = Math.abs(c) < 1e-9 ? (p.m * p.g * p.l) / a : (a - Math.sqrt(Math.max(0, a * a - 4 * p.I1 * c * p.m * p.g * p.l))) / (2 * p.I1 * c)
  }
  return { theta: theta0, thetaDot: 0, phi: 0, psi: 0, omega3, pPhi: p.I1 * pd * Math.sin(theta0) ** 2 + p.I3 * omega3 * Math.cos(theta0) }
}

const y = new Float64Array(3)
/** Advance the top by h seconds (RK4 on θ, θ̇, φ; ψ follows). */
export function topStep(p: TopParams, s: TopState, h: number): void {
  y[0] = s.theta
  y[1] = s.thetaDot
  y[2] = s.phi
  rk4Step(
    (_t, v, out) => {
      const th = Math.min(Math.PI - 1e-4, Math.max(1e-4, v[0]))
      const pd = phiDot(p, { theta: th, omega3: s.omega3, pPhi: s.pPhi })
      out[0] = v[1]
      out[1] = ((p.I1 * pd * pd * Math.cos(th) - p.I3 * s.omega3 * pd) * Math.sin(th) + p.m * p.g * p.l * Math.sin(th)) / p.I1
      out[2] = pd
    },
    0,
    y,
    h,
  )
  s.theta = Math.min(Math.PI - 1e-4, Math.max(1e-4, y[0]))
  s.thetaDot = y[1]
  s.phi = y[2]
  s.psi += (s.omega3 - phiDot(p, s) * Math.cos(s.theta)) * h
}

/** Change the motor-held spin without a jolt: keep θ, θ̇ and φ̇ continuous. */
export function setSpin(p: TopParams, s: TopState, omega3: number): void {
  const pd = phiDot(p, s)
  s.omega3 = omega3
  s.pPhi = p.I1 * pd * Math.sin(s.theta) ** 2 + p.I3 * omega3 * Math.cos(s.theta)
}

export const topEnergy = (p: TopParams, s: TopState) => {
  const pd = phiDot(p, s)
  return 0.5 * p.I1 * (s.thetaDot ** 2 + pd * pd * Math.sin(s.theta) ** 2) + 0.5 * p.I3 * s.omega3 ** 2 + p.m * p.g * p.l * Math.cos(s.theta)
}

/** Unit axle direction and its time derivative. */
export function axle(p: TopParams, s: TopState): { a: P3; aDot: P3 } {
  const st = Math.sin(s.theta), ct = Math.cos(s.theta), sp = Math.sin(s.phi), cp = Math.cos(s.phi)
  const pd = phiDot(p, s)
  return {
    a: [st * cp, st * sp, ct],
    aDot: [s.thetaDot * ct * cp - pd * st * sp, s.thetaDot * ct * sp + pd * st * cp, -s.thetaDot * st],
  }
}

const cross = (u: P3, v: P3): P3 => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]

/** Angular momentum about the pivot, L = I1 (a × ȧ) + I3 ω3 a, and gravity torque τ = l a × (−m g ẑ). */
export function topVectors(p: TopParams, s: TopState) {
  const { a, aDot } = axle(p, s)
  const perp = cross(a, aDot)
  const L: P3 = [p.I1 * perp[0] + p.I3 * s.omega3 * a[0], p.I1 * perp[1] + p.I3 * s.omega3 * a[1], p.I1 * perp[2] + p.I3 * s.omega3 * a[2]]
  const tau = cross([p.l * a[0], p.l * a[1], p.l * a[2]], [0, 0, -p.m * p.g])
  return { a, L, tau }
}

/* ───────────── Rotating frames: ball thrown on a carousel ───────────── */

export interface Throw {
  R: number // carousel radius; thrower sits at (R, 0) at t = 0
  Omega: number // carousel angular speed, + = counter-clockwise
  speed: number // throw speed relative to the carousel
  aim: number // direction of the throw relative to the carousel, radians (π = straight at the centre)
}

/** Inertial-frame position: a straight line (no forces once thrown). */
export function inertialPos(th: Throw, t: number): [number, number] {
  const vx = th.speed * Math.cos(th.aim)
  const vy = th.speed * Math.sin(th.aim) + th.Omega * th.R // carried along by the carousel's rim speed
  return [th.R + vx * t, vy * t]
}

/** Same motion seen from the carousel: rotate the inertial position by −Ωt. */
export function rotatingPos(th: Throw, t: number): [number, number] {
  const [x, y] = inertialPos(th, t)
  const c = Math.cos(-th.Omega * t), s = Math.sin(-th.Omega * t)
  return [c * x - s * y, s * x + c * y]
}

/** Velocity in the rotating frame (finite-difference free: analytic). */
export function rotatingVel(th: Throw, t: number): [number, number] {
  const [x, y] = inertialPos(th, t)
  const vx = th.speed * Math.cos(th.aim)
  const vy = th.speed * Math.sin(th.aim) + th.Omega * th.R
  // d/dt [Rot(−Ωt) r] = Rot(−Ωt)(v − Ω ẑ × r)
  const ux = vx + th.Omega * y
  const uy = vy - th.Omega * x
  const c = Math.cos(-th.Omega * t), s = Math.sin(-th.Omega * t)
  return [c * ux - s * uy, s * ux + c * uy]
}

/** Fictitious accelerations in the rotating frame at position r with velocity v. */
export function fictitious(Omega: number, [x, y]: [number, number], [vx, vy]: [number, number]) {
  // Coriolis −2Ω ẑ × v = 2Ω(v_y, −v_x); centrifugal −Ω ẑ × (Ω ẑ × r) = Ω² r
  return { coriolis: [2 * Omega * vy, -2 * Omega * vx] as [number, number], centrifugal: [Omega * Omega * x, Omega * Omega * y] as [number, number] }
}

/** Integrate the rotating-frame equations directly (independent check of the transform). */
export function integrateRotating(th: Throw, tEnd: number, h = 1e-3): [number, number] {
  const s = Float64Array.from([th.R, 0, th.speed * Math.cos(th.aim), th.speed * Math.sin(th.aim)])
  const steps = Math.round(tEnd / h)
  for (let i = 0; i < steps; i++) {
    rk4Step(
      (_t, v, out) => {
        const f = fictitious(th.Omega, [v[0], v[1]], [v[2], v[3]])
        out[0] = v[2]
        out[1] = v[3]
        out[2] = f.coriolis[0] + f.centrifugal[0]
        out[3] = f.coriolis[1] + f.centrifugal[1]
      },
      i * h,
      s,
      tEnd / steps,
    )
  }
  return [s[0], s[1]]
}
