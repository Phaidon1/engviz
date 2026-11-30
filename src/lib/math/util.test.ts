import { describe, expect, it } from 'vitest'
import { decimalsFor, fmt, linspace, niceStep, remap, trapz } from './util'
import { dampingRatio, naturalFrequency } from './oscillator'

describe('util', () => {
  it('linspace includes both endpoints', () => {
    const x = linspace(0, 1, 5)
    expect(Array.from(x)).toEqual([0, 0.25, 0.5, 0.75, 1])
  })

  it('trapz integrates sin over [0, π] to 2', () => {
    const n = 2001
    const x = linspace(0, Math.PI, n)
    expect(trapz(x.map(Math.sin), Math.PI / (n - 1))).toBeCloseTo(2, 5)
  })

  it('remap maps ranges linearly', () => {
    expect(remap(5, 0, 10, 100, 200)).toBe(150)
  })

  it('niceStep and decimalsFor give sensible slider steps', () => {
    expect(niceStep(10)).toBeCloseTo(0.1)
    expect(niceStep(3)).toBeCloseTo(0.02)
    expect(decimalsFor(0.05)).toBe(2)
    expect(decimalsFor(1)).toBe(0)
  })

  it('fmt never prints -0.00', () => {
    expect(fmt(-0.0001)).toBe('0.00')
    expect(fmt(Infinity)).toBe('\\infty')
  })
})

describe('oscillator', () => {
  it('computes ωn and ζ', () => {
    const p = { m: 2, c: 4, k: 8 }
    expect(naturalFrequency(p)).toBe(2)
    expect(dampingRatio(p)).toBe(0.5)
  })
})

import { niceTicks } from './util'
describe('niceTicks', () => {
  it('gives round ticks inside the range', () => {
    expect(niceTicks(0, 10, 5)).toEqual([0, 2, 4, 6, 8, 10])
    expect(niceTicks(-1, 1, 4)).toEqual([-1, -0.5, 0, 0.5, 1])
  })
})
