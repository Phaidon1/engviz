import { describe, expect, it } from 'vitest'
import {
  GIBBS_PEAK,
  byFrequency,
  partialSum,
  pathDft,
  pulseTrainCoefficient,
  resampleClosed,
  sinc,
  sineCoefficient,
  targetWave,
  type WaveKind,
} from './fourier'

const coeffs = (kind: WaveKind, N: number) => Array.from({ length: N }, (_, i) => sineCoefficient(kind, i + 1))

describe('Fourier series', () => {
  it.each(['square', 'sawtooth', 'triangle'] as WaveKind[])('%s partial sums converge away from jumps', (kind) => {
    const b = coeffs(kind, 2000)
    for (const x of [0.4, 1.2, 2.0, -1.0]) expect(partialSum(b, x)).toBeCloseTo(targetWave(kind, x), 2)
  })

  it('coefficients match the analytic integrals (numerical check)', () => {
    for (const kind of ['square', 'sawtooth', 'triangle'] as WaveKind[]) {
      for (let n = 1; n <= 6; n++) {
        const M = 20000
        let s = 0
        for (let j = 0; j < M; j++) {
          const x = -Math.PI + ((j + 0.5) * 2 * Math.PI) / M
          s += targetWave(kind, x) * Math.sin(n * x)
        }
        expect(s * (2 / M)).toBeCloseTo(sineCoefficient(kind, n), 4)
      }
    }
  })

  it('Gibbs: square-wave peak tends to 1.1790, not 1', () => {
    for (const N of [51, 201]) {
      const b = coeffs('square', N)
      let peak = 0
      for (let x = 0; x < 0.2; x += 1e-5) peak = Math.max(peak, partialSum(b, x))
      expect(peak).toBeGreaterThan(1.17)
      expect(peak).toBeLessThan(GIBBS_PEAK + 0.005)
    }
  })
})

describe('path DFT (epicycles)', () => {
  it('a unit circle is a single k = 1 coefficient', () => {
    const N = 64
    const xs = Array.from({ length: N }, (_, j) => Math.cos((2 * Math.PI * j) / N))
    const ys = Array.from({ length: N }, (_, j) => Math.sin((2 * Math.PI * j) / N))
    const cs = pathDft(xs, ys)
    const c1 = cs.find((c) => c.k === 1)!
    expect(c1.amp).toBeCloseTo(1, 10)
    for (const c of cs) if (c.k !== 1) expect(c.amp).toBeLessThan(1e-10)
  })

  it('reconstructs the samples exactly from all coefficients', () => {
    const N = 40
    const xs = Array.from({ length: N }, (_, j) => Math.cos(j) + 0.3 * j)
    const ys = Array.from({ length: N }, (_, j) => Math.sin(2 * j))
    const cs = pathDft(xs, ys)
    for (const j of [0, 7, 23]) {
      const t = (2 * Math.PI * j) / N
      let re = 0
      let im = 0
      for (const c of cs) {
        re += c.re * Math.cos(c.k * t) - c.im * Math.sin(c.k * t)
        im += c.re * Math.sin(c.k * t) + c.im * Math.cos(c.k * t)
      }
      expect(re).toBeCloseTo(xs[j], 9)
      expect(im).toBeCloseTo(ys[j], 9)
    }
  })

  it('orders by frequency 0, +1, −1, +2, …', () => {
    expect(byFrequency([{ k: -1 }, { k: 2 }, { k: 0 }, { k: 1 }, { k: -2 }]).map((c) => c.k)).toEqual([0, 1, -1, 2, -2])
  })

  it('resamples a square path to equal arc-length spacing', () => {
    const r = resampleClosed([0, 1, 1, 0], [0, 0, 1, 1], 8)
    expect(Array.from(r.xs)).toEqual([0, 0.5, 1, 1, 1, 0.5, 0, 0])
  })
})

describe('series → transform', () => {
  it('T·c_n equals the sampled transform τ·sinc(fτ) at f = n/T', () => {
    const tau = 1
    for (const T of [2, 8, 50]) for (const n of [0, 1, 3]) {
      expect(T * pulseTrainCoefficient(n, tau, T)).toBeCloseTo(tau * sinc((n / T) * tau), 12)
    }
    expect(sinc(0)).toBe(1)
    expect(sinc(1)).toBeCloseTo(0, 12)
  })
})
