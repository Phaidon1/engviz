import { describe, expect, it } from 'vitest'
import { rk4Solve, rk4Step, symplecticEulerStep, velocityVerletStep } from './integrators'
import { energy, oscAccel, underdampedX } from './oscillator'

describe('rk4', () => {
  it('solves exponential decay y\' = -y to ~1e-10 with h = 0.01', () => {
    const { y } = rk4Solve((_t, y, out) => { out[0] = -y[0] }, [1], 0, 2, 0.01)
    expect(y[y.length - 1][0]).toBeCloseTo(Math.exp(-2), 9)
  })

  it('is fourth order: halving h cuts the error ~16x', () => {
    const f = (_t: number, y: ArrayLike<number>, out: Float64Array) => { out[0] = y[0] * Math.cos(_t) }
    const exact = Math.exp(Math.sin(3))
    const err = (h: number) => {
      const { y } = rk4Solve(f, [1], 0, 3, h)
      return Math.abs(y[y.length - 1][0] - exact)
    }
    const ratio = err(0.1) / err(0.05)
    expect(ratio).toBeGreaterThan(14)
    expect(ratio).toBeLessThan(18)
  })

  it('matches the closed-form damped oscillator', () => {
    const p = { m: 1.5, c: 0.6, k: 12 }
    const y = Float64Array.from([1, 0])
    const f = (_t: number, s: ArrayLike<number>, out: Float64Array) => {
      out[0] = s[1]
      out[1] = (-p.c * s[1] - p.k * s[0]) / p.m
    }
    const h = 1e-3
    for (let i = 0; i < 4000; i++) rk4Step(f, i * h, y, h)
    expect(y[0]).toBeCloseTo(underdampedX(p, 1, 4), 8)
  })
})

describe('symplectic integrators', () => {
  const p = { m: 1, c: 0, k: 4 }
  const a = oscAccel(p)

  it('velocity Verlet keeps energy bounded over 10 000 periods', () => {
    const x = Float64Array.from([1])
    const v = Float64Array.from([0])
    const e0 = energy(p, 1, 0)
    const h = 0.05
    const stepsPerPeriod = Math.round(Math.PI / h) // ω = 2 → T = π
    const total = 10000 * stepsPerPeriod
    let earlyMax = 0
    let lateMax = 0
    for (let i = 0; i < total; i++) {
      velocityVerletStep(a, i * h, x, v, h)
      const err = Math.abs(energy(p, x[0], v[0]) - e0) / e0
      if (i < 100 * stepsPerPeriod) earlyMax = Math.max(earlyMax, err)
      if (i >= total - 100 * stepsPerPeriod) lateMax = Math.max(lateMax, err)
    }
    // Theory: relative energy error oscillates with amplitude (ωh)²/4 and never grows.
    const bound = (2 * h) ** 2 / 4
    expect(earlyMax).toBeLessThan(bound * 1.01)
    expect(lateMax).toBeLessThan(bound * 1.01)
    expect(Math.abs(lateMax - earlyMax)).toBeLessThan(bound * 0.05)
  })

  it('symplectic Euler does not blow up where explicit Euler would', () => {
    const x = Float64Array.from([1])
    const v = Float64Array.from([0])
    const h = 0.1
    for (let i = 0; i < 100000; i++) symplecticEulerStep(a, i * h, x, v, h)
    expect(Math.abs(x[0])).toBeLessThan(1.2)
  })

  it('RK4 drifts in energy where Verlet does not (why we pick per-module)', () => {
    const y = Float64Array.from([1, 0])
    const f = (_t: number, s: ArrayLike<number>, out: Float64Array) => {
      out[0] = s[1]
      out[1] = -p.k * s[0]
    }
    const h = 0.2
    for (let i = 0; i < 200000; i++) rk4Step(f, i * h, y, h)
    const drift = Math.abs(energy(p, y[0], y[1]) - 2) / 2
    expect(drift).toBeGreaterThan(1e-3)
  })
})
