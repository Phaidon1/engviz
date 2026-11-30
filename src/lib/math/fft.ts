/**
 * Iterative radix-2 Cooley–Tukey FFT, in place on separate real/imag arrays.
 * Length must be a power of two. Convention: X[k] = Σ x[n] e^{-2πi kn/N}.
 * The inverse divides by N so ifft(fft(x)) = x.
 */

export function isPowerOfTwo(n: number): boolean {
  return n > 0 && (n & (n - 1)) === 0
}

export function nextPowerOfTwo(n: number): number {
  let p = 1
  while (p < n) p <<= 1
  return p
}

function transform(re: Float64Array, im: Float64Array, inverse: boolean): void {
  const n = re.length
  if (im.length !== n) throw new Error('re and im must have equal length')
  if (!isPowerOfTwo(n)) throw new Error(`FFT length must be a power of two, got ${n}`)

  // Bit-reversal permutation
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i < j) {
      let t = re[i]; re[i] = re[j]; re[j] = t
      t = im[i]; im[i] = im[j]; im[j] = t
    }
  }

  const sign = inverse ? 1 : -1
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (sign * 2 * Math.PI) / len
    const wRe = Math.cos(ang)
    const wIm = Math.sin(ang)
    const half = len >> 1
    for (let i = 0; i < n; i += len) {
      let curRe = 1
      let curIm = 0
      for (let k = 0; k < half; k++) {
        const aRe = re[i + k]
        const aIm = im[i + k]
        const bRe = re[i + k + half] * curRe - im[i + k + half] * curIm
        const bIm = re[i + k + half] * curIm + im[i + k + half] * curRe
        re[i + k] = aRe + bRe
        im[i + k] = aIm + bIm
        re[i + k + half] = aRe - bRe
        im[i + k + half] = aIm - bIm
        const nRe = curRe * wRe - curIm * wIm
        curIm = curRe * wIm + curIm * wRe
        curRe = nRe
      }
    }
  }

  if (inverse) {
    for (let i = 0; i < n; i++) {
      re[i] /= n
      im[i] /= n
    }
  }
}

export function fft(re: Float64Array, im: Float64Array): void {
  transform(re, im, false)
}

export function ifft(re: Float64Array, im: Float64Array): void {
  transform(re, im, true)
}

/** Reference O(N²) DFT, used only by tests and for non-power-of-two sanity checks. */
export function naiveDft(x: ArrayLike<number>): { re: Float64Array; im: Float64Array } {
  const n = x.length
  const re = new Float64Array(n)
  const im = new Float64Array(n)
  for (let k = 0; k < n; k++) {
    let sr = 0
    let si = 0
    for (let j = 0; j < n; j++) {
      const a = (-2 * Math.PI * k * j) / n
      sr += x[j] * Math.cos(a)
      si += x[j] * Math.sin(a)
    }
    re[k] = sr
    im[k] = si
  }
  return { re, im }
}

/** Single-sided amplitude spectrum of a real signal: |X[k]|·2/N for 0<k<N/2. */
export function amplitudeSpectrum(signal: ArrayLike<number>): Float64Array {
  const n = signal.length
  const re = Float64Array.from(signal)
  const im = new Float64Array(n)
  fft(re, im)
  const half = n >> 1
  const out = new Float64Array(half + 1)
  for (let k = 0; k <= half; k++) {
    const mag = Math.hypot(re[k], im[k]) / n
    out[k] = k === 0 || k === half ? mag : 2 * mag
  }
  return out
}
