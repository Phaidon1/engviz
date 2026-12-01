import { describe, expect, it } from 'vitest'
import {
  areaIntegral,
  ballDivergence,
  FIELDS2,
  lineIntegral,
  patchFlux,
  sphereFlux,
  spline,
  stokesCirculation,
  stokesFlux,
  type P2,
  type Source,
} from './fields'

const circle = (cx: number, cy: number, r: number, n = 400): P2[] =>
  Array.from({ length: n }, (_, i) => [cx + r * Math.cos((2 * Math.PI * i) / n), cy + r * Math.sin((2 * Math.PI * i) / n)])

describe("Green's theorem (both sides computed independently)", () => {
  it('uniform swirl: circulation = 1.2 × area', () => {
    const c = circle(0, 0, 1.5)
    const lhs = lineIntegral(FIELDS2.swirl, c, true)
    const rhs = areaIntegral(FIELDS2.swirl.curl, c)
    expect(lhs).toBeCloseTo(rhs, 8)
    expect(lhs).toBeCloseTo(1.2 * Math.PI * 1.5 * 1.5, 3)
  })

  it('holds on a non-convex spline region for every field', () => {
    const blob = spline([[-1.5, -1], [0.5, -1.6], [2, 0], [0.2, 0.1], [0.8, 1.6], [-1.6, 1.1]], 60, true)
    for (const f of Object.values(FIELDS2)) {
      const lhs = lineIntegral(f, blob, true)
      const rhs = areaIntegral(f.curl, blob)
      expect(Math.abs(lhs - rhs)).toBeLessThan(1e-6)
    }
  })

  it('conservative field: zero circulation, path independence, W = φ(B) − φ(A)', () => {
    const g = FIELDS2.gradient
    expect(Math.abs(lineIntegral(g, circle(0.4, -0.3, 1.2), true))).toBeLessThan(1e-8)
    const A: P2 = [-2, -1]
    const B: P2 = [1.5, 1.2]
    const wiggly = spline([A, [0, 2], [2, -2], B], 80, false)
    const straight = spline([A, B], 80, false)
    const exact = g.potential!(...B) - g.potential!(...A)
    expect(lineIntegral(g, wiggly)).toBeCloseTo(exact, 6)
    expect(lineIntegral(g, straight)).toBeCloseTo(exact, 6)
  })

  it('swirl is not conservative: two paths give different work', () => {
    const A: P2 = [-2, 0]
    const B: P2 = [2, 0]
    const over = spline([A, [0, 2], B], 80, false)
    const under = spline([A, [0, -2], B], 80, false)
    expect(Math.abs(lineIntegral(FIELDS2.swirl, over) - lineIntegral(FIELDS2.swirl, under))).toBeGreaterThan(1)
  })
})

describe("Stokes' theorem", () => {
  it('circulation around the unit circle is 2π', () => {
    expect(stokesCirculation()).toBeCloseTo(2 * Math.PI, 10)
  })

  it('flux of curl F through the dome equals the circulation for any height', () => {
    for (const h of [0, 0.4, 1, 2.2]) expect(stokesFlux(h)).toBeCloseTo(2 * Math.PI, 8)
  })
})

describe('divergence theorem', () => {
  const sources: Source[] = [
    { p: [-0.8, 0.2, 0], q: 1.2 },
    { p: [0.9, 0.5, 0.2], q: 0.8 },
    { p: [0.2, -0.9, -0.1], q: -1.5 },
  ]

  it('outward flux equals the integral of the divergence for many spheres', () => {
    for (const [c, R] of [
      [[0, 0, 0], 1.6],
      [[-0.8, 0.2, 0], 0.7],
      [[0.5, -0.4, 0.3], 1.1],
      [[1.7, 1.2, 0], 0.5],
    ] as const) {
      const flux = sphereFlux(sources, c as [number, number, number], R)
      const vol = ballDivergence(sources, c as [number, number, number], R)
      expect(Math.abs(flux - vol)).toBeLessThan(1e-6)
    }
  })

  it('a big sphere around everything approaches 4π × (net charge), like Gauss’s law', () => {
    const net = sources.reduce((s, x) => s + x.q, 0)
    expect(sphereFlux(sources, [0, 0, 0], 30)).toBeCloseTo(4 * Math.PI * net, 2)
  })

  it('enclosing only the sink gives negative flux, only a source positive', () => {
    expect(sphereFlux(sources, [0.2, -0.9, -0.1], 0.5)).toBeLessThan(0)
    expect(sphereFlux(sources, [-0.8, 0.2, 0], 0.5)).toBeGreaterThan(0)
  })
})

describe('surface flux', () => {
  it('flat horizontal patch in a field with F_z = 1 − 0.15 r² gets the analytic flux', () => {
    // ∬_{[-1,1]²} (1 − 0.15(x²+y²)) dA = 4 − 0.15·(8/3) = 3.6
    expect(patchFlux({ tilt: 0, turn: 0, bend: 0, size: 1 })).toBeCloseTo(3.6, 8)
  })

  it('tilting the patch edge-on drops the flux toward zero', () => {
    expect(Math.abs(patchFlux({ tilt: Math.PI / 2, turn: 0, bend: 0, size: 1 }))).toBeLessThan(0.5)
  })
})
