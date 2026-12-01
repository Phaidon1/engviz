import { describe, expect, it } from 'vitest'
import { decayRate, ftcsStep, heatCoefficients, heatSolution } from './heat'
import { apply, det, eigen } from './linalg'

describe('heat equation', () => {
  const N = 200
  const xs = Array.from({ length: N }, (_, j) => (j + 0.5) / N)

  it('a single sine mode decays exactly at α(nπ)²', () => {
    const alpha = 0.02
    const u0 = xs.map((x) => Math.sin(3 * Math.PI * x))
    const c = heatCoefficients(u0, 10, 'fixed')
    expect(c[3]).toBeCloseTo(1, 6)
    expect(Math.abs(c[1])).toBeLessThan(1e-9)
    const t = 1.3
    const u = heatSolution(c, t, alpha, 'fixed', N)
    const expected = Math.exp(-decayRate(3, alpha) * t)
    expect(u[Math.round(N / 6) - 1] / Math.sin(3 * Math.PI * xs[Math.round(N / 6) - 1])).toBeCloseTo(expected, 6)
  })

  it('higher modes decay n² faster', () => {
    expect(decayRate(3, 0.01) / decayRate(1, 0.01)).toBeCloseTo(9, 12)
  })

  it('spectral solution matches an independent finite-difference solver', () => {
    for (const ends of ['fixed', 'insulated'] as const) {
      const alpha = 0.01
      const u0 = xs.map((x) => (x > 0.3 && x < 0.5 ? 1 : 0) + 0.5 * Math.exp(-(((x - 0.75) / 0.05) ** 2)))
      const c = heatCoefficients(u0, 199, ends)
      const tEnd = 2
      const spectral = heatSolution(c, tEnd, alpha, ends, N)
      const fd = Float64Array.from(u0)
      const dx = 1 / N
      const dt = (0.2 * dx * dx) / alpha
      const steps = Math.round(tEnd / dt)
      for (let i = 0; i < steps; i++) ftcsStep(fd, alpha, tEnd / steps, dx, ends)
      let maxErr = 0
      for (let j = 0; j < N; j++) maxErr = Math.max(maxErr, Math.abs(spectral[j] - fd[j]))
      expect(maxErr).toBeLessThan(2e-3)
    }
  })

  it('insulated ends conserve total heat; fixed ends lose it', () => {
    const u0 = xs.map((x) => (x < 0.4 ? 1 : 0))
    const area = (u: ArrayLike<number>) => Array.from(u).reduce((s, v) => s + v, 0) / N
    const ci = heatCoefficients(u0, 150, 'insulated')
    const cf = heatCoefficients(u0, 150, 'fixed')
    expect(area(heatSolution(ci, 5, 0.02, 'insulated', N))).toBeCloseTo(0.4, 3)
    expect(area(heatSolution(cf, 5, 0.02, 'fixed', N))).toBeLessThan(0.2)
  })
})

describe('2×2 linear maps', () => {
  it('columns of A are the images of î and ĵ', () => {
    const A = { a: 2, b: -1, c: 0.5, d: 3 }
    expect(apply(A, [1, 0])).toEqual([2, 0.5])
    expect(apply(A, [0, 1])).toEqual([-1, 3])
  })

  it('determinant is the signed area of the image of the unit square', () => {
    expect(det({ a: 2, b: 0, c: 0, d: 3 })).toBe(6)
    expect(det({ a: 1, b: 0, c: 0, d: -1 })).toBe(-1)
    expect(det({ a: 1, b: 2, c: 2, d: 4 })).toBe(0)
  })

  it('symmetric [[2,1],[1,2]] has eigenvalues 3, 1 along the diagonals', () => {
    const e = eigen({ a: 2, b: 1, c: 1, d: 2 })
    expect(e.kind).toBe('real')
    expect(e.values[0]).toBeCloseTo(3)
    expect(e.values[1]).toBeCloseTo(1)
    const [v1, v2] = e.vectors
    expect(Math.abs(v1[0] * v1[1])).toBeCloseTo(0.5) // (1,1)/√2
    expect(v2[0] * v2[1]).toBeCloseTo(-0.5) // (1,−1)/√2
  })

  it('every eigenvector satisfies Av = λv', () => {
    for (const A of [
      { a: 3, b: 1, c: 0, d: 2 },
      { a: 1, b: 2, c: 3, d: -1 },
      { a: 0.5, b: -2, c: -0.3, d: 1.7 },
    ]) {
      const e = eigen(A)
      e.vectors.forEach((v, i) => {
        const Av = apply(A, v)
        expect(Av[0]).toBeCloseTo(e.values[i] * v[0], 10)
        expect(Av[1]).toBeCloseTo(e.values[i] * v[1], 10)
      })
    }
  })

  it('a rotation has no real eigenvectors; a shear has one', () => {
    expect(eigen({ a: 0, b: -1, c: 1, d: 0 }).kind).toBe('complex')
    const shear = eigen({ a: 1, b: 1, c: 0, d: 1 })
    expect(shear.kind).toBe('repeated')
    expect(shear.vectors).toHaveLength(1)
    expect(Math.abs(shear.vectors[0][0])).toBeCloseTo(1)
  })
})
