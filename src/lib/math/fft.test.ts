import { describe, expect, it } from 'vitest'
import { amplitudeSpectrum, fft, ifft, isPowerOfTwo, naiveDft, nextPowerOfTwo } from './fft'

function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 2 ** 32 - 0.5
  }
}

describe('fft', () => {
  it('matches the naive DFT on random input', () => {
    const rand = seeded(42)
    const x = Array.from({ length: 64 }, rand)
    const re = Float64Array.from(x)
    const im = new Float64Array(64)
    fft(re, im)
    const ref = naiveDft(x)
    for (let k = 0; k < 64; k++) {
      expect(re[k]).toBeCloseTo(ref.re[k], 10)
      expect(im[k]).toBeCloseTo(ref.im[k], 10)
    }
  })

  it('round-trips through ifft', () => {
    const rand = seeded(7)
    const x = Array.from({ length: 256 }, rand)
    const re = Float64Array.from(x)
    const im = new Float64Array(256)
    fft(re, im)
    ifft(re, im)
    for (let i = 0; i < 256; i++) {
      expect(re[i]).toBeCloseTo(x[i], 12)
      expect(im[i]).toBeCloseTo(0, 12)
    }
  })

  it('satisfies Parseval: Σ|x|² = Σ|X|²/N', () => {
    const rand = seeded(3)
    const n = 128
    const x = Array.from({ length: n }, rand)
    const re = Float64Array.from(x)
    const im = new Float64Array(n)
    fft(re, im)
    const timeE = x.reduce((s, v) => s + v * v, 0)
    let freqE = 0
    for (let k = 0; k < n; k++) freqE += re[k] ** 2 + im[k] ** 2
    expect(freqE / n).toBeCloseTo(timeE, 10)
  })

  it('finds the amplitudes of a two-tone signal exactly on-bin', () => {
    const n = 512
    const sig = Array.from({ length: n }, (_, i) =>
      0.8 * Math.sin((2 * Math.PI * 5 * i) / n) + 0.3 * Math.cos((2 * Math.PI * 40 * i) / n),
    )
    const a = amplitudeSpectrum(sig)
    expect(a[5]).toBeCloseTo(0.8, 10)
    expect(a[40]).toBeCloseTo(0.3, 10)
    expect(a[6]).toBeCloseTo(0, 10)
  })

  it('rejects non power-of-two lengths', () => {
    expect(() => fft(new Float64Array(12), new Float64Array(12))).toThrow()
    expect(isPowerOfTwo(1024)).toBe(true)
    expect(nextPowerOfTwo(1000)).toBe(1024)
  })
})
