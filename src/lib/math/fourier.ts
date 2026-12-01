/**
 * Fourier series helpers. Waves have period 2π and unit amplitude:
 *   square:   sign(sin x)
 *   sawtooth: x/π on (−π, π)
 *   triangle: (2/π)·asin(sin x)
 * All three are odd, so only sine coefficients b_n appear.
 */

export type WaveKind = 'square' | 'sawtooth' | 'triangle'

/** Sine coefficient b_n of the named wave. */
export function sineCoefficient(kind: WaveKind, n: number): number {
  switch (kind) {
    case 'square':
      return n % 2 === 1 ? 4 / (n * Math.PI) : 0
    case 'sawtooth':
      return (2 / (n * Math.PI)) * (n % 2 === 1 ? 1 : -1)
    case 'triangle':
      return n % 2 === 1 ? ((8 / (Math.PI * Math.PI * n * n)) * (((n - 1) / 2) % 2 === 0 ? 1 : -1)) : 0
  }
}

/** The exact target wave. */
export function targetWave(kind: WaveKind, x: number): number {
  const u = ((((x + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI // wrap to [−π, π)
  switch (kind) {
    case 'square':
      return u === 0 || u === -Math.PI ? 0 : Math.sign(Math.sin(u))
    case 'sawtooth':
      return u / Math.PI
    case 'triangle':
      return (2 / Math.PI) * Math.asin(Math.sin(u))
  }
}

/** Partial sum Σ_{n=1}^{N} b_n sin(n x) for arbitrary coefficients (b[0] = b_1). */
export function partialSum(b: ArrayLike<number>, x: number, N = b.length): number {
  let s = 0
  for (let n = 1; n <= N; n++) s += b[n - 1] * Math.sin(n * x)
  return s
}

/** Wilbraham–Gibbs constant: lim max of the square-wave partial sum = (2/π)·Si(π). */
export const GIBBS_PEAK = 1.1789797444721672

/**
 * Discrete Fourier transform of a closed path given as complex samples
 * z_j = x_j + i y_j, j = 0..N−1. Returns coefficients c_k for k in
 * [−⌊N/2⌋, ⌈N/2⌉−1] with z(t) = Σ c_k e^{i k t}, t = 2πj/N.
 */
export function pathDft(xs: ArrayLike<number>, ys: ArrayLike<number>) {
  const N = xs.length
  const out: { k: number; re: number; im: number; amp: number; phase: number }[] = []
  const kMin = -Math.floor(N / 2)
  for (let k = kMin; k < kMin + N; k++) {
    let re = 0
    let im = 0
    for (let j = 0; j < N; j++) {
      const a = (-2 * Math.PI * k * j) / N
      const c = Math.cos(a)
      const s = Math.sin(a)
      re += xs[j] * c - ys[j] * s
      im += xs[j] * s + ys[j] * c
    }
    re /= N
    im /= N
    out.push({ k, re, im, amp: Math.hypot(re, im), phase: Math.atan2(im, re) })
  }
  return out
}

/** Order coefficients 0, +1, −1, +2, −2, … (lowest frequency first). */
export function byFrequency<T extends { k: number }>(cs: T[]): T[] {
  return [...cs].sort((a, b) => Math.abs(a.k) - Math.abs(b.k) || b.k - a.k)
}

/** Resample a polyline to N points equally spaced by arc length (closed). */
export function resampleClosed(px: number[], py: number[], N: number) {
  const n = px.length
  const xs = [...px, px[0]]
  const ys = [...py, py[0]]
  const cum = [0]
  for (let i = 1; i <= n; i++) cum.push(cum[i - 1] + Math.hypot(xs[i] - xs[i - 1], ys[i] - ys[i - 1]))
  const L = cum[n]
  const ox = new Float64Array(N)
  const oy = new Float64Array(N)
  let seg = 0
  for (let j = 0; j < N; j++) {
    const s = (L * j) / N
    while (seg < n - 1 && cum[seg + 1] < s) seg++
    const t = cum[seg + 1] === cum[seg] ? 0 : (s - cum[seg]) / (cum[seg + 1] - cum[seg])
    ox[j] = xs[seg] + t * (xs[seg + 1] - xs[seg])
    oy[j] = ys[seg] + t * (ys[seg + 1] - ys[seg])
  }
  return { xs: ox, ys: oy }
}

/** Normalised sinc: sin(πx)/(πx). */
export const sinc = (x: number) => (Math.abs(x) < 1e-12 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x))

/**
 * Pulse train: unit pulse of width τ centred at 0, repeated with period T.
 * Complex Fourier coefficients c_n = (τ/T)·sinc(nτ/T); scaled T·c_n → τ·sinc(fτ) = X(f).
 */
export const pulseTrainCoefficient = (n: number, tau: number, T: number) => (tau / T) * sinc((n * tau) / T)
