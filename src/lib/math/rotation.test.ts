import { describe, expect, it } from 'vitest'
import {
  fastTopPrecession,
  fictitious,
  integrateRotating,
  phiDot,
  rotatingPos,
  rotatingVel,
  setSpin,
  topEnergy,
  topInit,
  topStep,
  topVectors,
  type TopParams,
} from './rotation'

const wheel: TopParams = { I1: 0.41, I3: 0.18, m: 2, g: 9.81, l: 0.4 }

describe('gyroscope (heavy symmetric top)', () => {
  it('steady start with a horizontal axle precesses at exactly m g l / (I3 ω3) and stays level', () => {
    const s = topInit(wheel, Math.PI / 2, 60, true)
    expect(phiDot(wheel, s)).toBeCloseTo(fastTopPrecession(wheel, 60), 12)
    for (let i = 0; i < 20000; i++) topStep(wheel, s, 1e-3)
    expect(s.theta).toBeCloseTo(Math.PI / 2, 6)
    expect(s.phi).toBeCloseTo(20 * fastTopPrecession(wheel, 60), 4)
  })

  it('released from rest it nutates but conserves energy', () => {
    const s = topInit(wheel, Math.PI / 2, 40, false)
    const e0 = topEnergy(wheel, s)
    let maxDip = 0
    for (let i = 0; i < 10000; i++) {
      topStep(wheel, s, 1e-3)
      maxDip = Math.max(maxDip, s.theta - Math.PI / 2)
    }
    expect(Math.abs(topEnergy(wheel, s) - e0) / e0).toBeLessThan(1e-6)
    // fast-top estimate of the dip: 2 I1 m g l / (I3 ω3)²
    expect(maxDip).toBeCloseTo((2 * wheel.I1 * wheel.m * wheel.g * wheel.l) / (wheel.I3 * 40) ** 2, 2)
  })

  it('a slow spin cannot hold it up: the wheel falls well below horizontal', () => {
    const s = topInit(wheel, Math.PI / 2, 3, false)
    let maxTheta = 0
    for (let i = 0; i < 3000; i++) (topStep(wheel, s, 1e-3), (maxTheta = Math.max(maxTheta, s.theta)))
    expect(maxTheta).toBeGreaterThan(Math.PI / 2 + 0.5)
  })

  it('changing spin through the motor keeps the precession rate continuous', () => {
    const s = topInit(wheel, Math.PI / 2 + 0.1, 50, true)
    const before = phiDot(wheel, s)
    setSpin(wheel, s, 25)
    expect(phiDot(wheel, s)).toBeCloseTo(before, 12)
  })

  it('torque is horizontal and perpendicular to the axle', () => {
    const s = topInit(wheel, Math.PI / 2, 60, true)
    const { a, tau, L } = topVectors(wheel, s)
    expect(tau[2]).toBeCloseTo(0, 12)
    expect(tau[0] * a[0] + tau[1] * a[1] + tau[2] * a[2]).toBeCloseTo(0, 12)
    expect(Math.hypot(...tau)).toBeCloseTo(wheel.m * wheel.g * wheel.l, 12)
    expect(L[0] * a[0] + L[1] * a[1] + L[2] * a[2]).toBeCloseTo(wheel.I3 * 60, 10)
  })
})

describe('rotating frames', () => {
  const th = { R: 1, Omega: 1.1, speed: 1.4, aim: Math.PI + 0.2 }

  it('transforming the straight inertial path equals integrating Coriolis + centrifugal', () => {
    for (const t of [0.3, 0.9, 1.6]) {
      const [x1, y1] = rotatingPos(th, t)
      const [x2, y2] = integrateRotating(th, t)
      expect(x2).toBeCloseTo(x1, 8)
      expect(y2).toBeCloseTo(y1, 8)
    }
  })

  it('starts with the throw velocity relative to the carousel', () => {
    const [vx, vy] = rotatingVel(th, 0)
    expect(vx).toBeCloseTo(th.speed * Math.cos(th.aim), 12)
    expect(vy).toBeCloseTo(th.speed * Math.sin(th.aim), 12)
  })

  it('counter-clockwise carousel: a throw at the centre is deflected to the thrower’s right', () => {
    // thrower at (1, 0) facing −x; their right is +y
    const f = fictitious(1, [1, 0], [-1, 0])
    expect(f.coriolis[1]).toBeGreaterThan(0)
    const [, y] = rotatingPos({ R: 1, Omega: 1, speed: 1.5, aim: Math.PI }, 0.6)
    expect(y).toBeGreaterThan(0)
  })

  it('with Ω = 0 both views coincide and the path is straight', () => {
    const t0 = { R: 1, Omega: 0, speed: 1, aim: Math.PI }
    const [x, y] = rotatingPos(t0, 0.5)
    expect(x).toBeCloseTo(0.5, 12)
    expect(y).toBeCloseTo(0, 12)
  })
})
