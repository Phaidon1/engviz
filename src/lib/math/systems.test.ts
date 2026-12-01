import { describe, expect, it } from 'vitest'
import {
  convolve,
  convolveAt,
  keSplit,
  magnitude,
  phase,
  resonantFrequency,
  rollingAccel,
  SHAPE_K,
  seriesImpedance,
  simulateDroneStep,
  stepMetrics,
} from './systems'

describe('convolution', () => {
  it('rect * rect = triangle', () => {
    const rect = (x: number) => (Math.abs(x) <= 0.5 ? 1 : 0)
    expect(convolveAt(rect, rect, 0, -2, 2, 4000)).toBeCloseTo(1, 3)
    expect(convolveAt(rect, rect, 0.5, -2, 2, 4000)).toBeCloseTo(0.5, 3)
    expect(convolveAt(rect, rect, 1.2, -2, 2, 4000)).toBeCloseTo(0, 6)
  })

  it('discrete convolve matches the integral and preserves area', () => {
    const dt = 0.01
    const f = Array.from({ length: 100 }, () => 1) // area 1
    const g = Array.from({ length: 50 }, (_, i) => Math.exp(-i * dt)) // area ≈ 1 − e^{−0.5}
    const y = convolve(f, g, dt)
    const area = y.reduce((s, v) => s + v, 0) * dt
    const areaF = 1
    const areaG = g.reduce((s, v) => s + v, 0) * dt
    expect(area).toBeCloseTo(areaF * areaG, 10)
  })
})

describe('AC impedance', () => {
  it('pure elements have the textbook phase', () => {
    const w = 2 * Math.PI * 1000
    expect(phase(seriesImpedance(100, 0, Infinity, w))).toBeCloseTo(0, 12)
    expect(phase(seriesImpedance(0, 0.01, Infinity, w))).toBeCloseTo(Math.PI / 2, 12)
    expect(phase(seriesImpedance(0, 0, 1e-6, w))).toBeCloseTo(-Math.PI / 2, 12)
  })

  it('RLC is purely resistive at resonance', () => {
    const L = 0.01
    const C = 1e-6
    const w0 = 2 * Math.PI * resonantFrequency(L, C)
    const z = seriesImpedance(50, L, C, w0)
    expect(z.im).toBeCloseTo(0, 8)
    expect(magnitude(z)).toBeCloseTo(50, 8)
  })
})

describe('PID drone', () => {
  const p = { m: 1, g: 9.81, c: 0.5, uMax: 30 }

  it('P-only control droops below the setpoint by m g / Kp', () => {
    const kp = 20
    const r = simulateDroneStep({ kp, ki: 0, kd: 4 }, p, 1, 20)
    const m = stepMetrics(r.t, r.x, 1)
    expect(m.steadyStateError).toBeCloseTo((p.m * p.g) / kp, 2)
    expect(Number.isNaN(m.settlingTime)).toBe(true)
  })

  it('adding Ki removes the steady-state error', () => {
    const r = simulateDroneStep({ kp: 20, ki: 15, kd: 6 }, p, 1, 30)
    expect(Math.abs(stepMetrics(r.t, r.x, 1).steadyStateError)).toBeLessThan(1e-3)
  })

  it('without saturation, the PD + gravity-offset loop matches 2nd-order overshoot', () => {
    // Start already hovering: use setpoint relative to equilibrium via Ki = 0 and compare shape
    // e^{−ζπ/√(1−ζ²)} with ωn² = Kp/m, 2ζωn = (Kd + c)/m.
    const kp = 25
    const kd = 2
    const r = simulateDroneStep({ kp, ki: 0, kd }, { ...p, g: 0 }, 1, 20, 0.001, false)
    const wn = Math.sqrt(kp / p.m)
    const z = (kd + p.c) / (2 * wn * p.m)
    const expected = Math.exp((-z * Math.PI) / Math.sqrt(1 - z * z))
    expect(stepMetrics(r.t, r.x, 1).overshoot).toBeCloseTo(expected, 3)
  })

  it('stepMetrics reports settling and rise times', () => {
    const t = Array.from({ length: 1001 }, (_, i) => i * 0.01)
    const x = t.map((s) => 1 - Math.exp(-s))
    const m = stepMetrics(t, x)
    expect(m.overshoot).toBe(0)
    expect(m.settlingTime).toBeCloseTo(-Math.log(0.02), 1)
    expect(m.riseTime).toBeCloseTo(Math.log(9), 1)
  })
})

describe('rolling bodies', () => {
  it('sphere beats disk beats hoop, regardless of mass', () => {
    const th = Math.PI / 6
    const [s, d, h] = [SHAPE_K.sphere, SHAPE_K.disk, SHAPE_K.hoop].map((k) => rollingAccel(k, th))
    expect(s).toBeGreaterThan(d)
    expect(d).toBeGreaterThan(h)
    expect(h).toBeCloseTo(9.81 * 0.5 * 0.5, 10)
  })

  it('a hoop splits KE half and half', () => {
    expect(keSplit(1)).toEqual({ trans: 0.5, rot: 0.5 })
    expect(keSplit(0.4).trans).toBeCloseTo(5 / 7, 12)
  })
})
