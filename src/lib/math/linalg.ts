/** 2×2 linear algebra for the linear-maps module. A = [[a, b], [c, d]] acts on column vectors. */

export interface M2 {
  a: number
  b: number
  c: number
  d: number
}
export type V2 = [number, number]

export const apply = (m: M2, [x, y]: V2): V2 => [m.a * x + m.b * y, m.c * x + m.d * y]
export const det = (m: M2) => m.a * m.d - m.b * m.c
export const trace = (m: M2) => m.a + m.d

export interface Eigen {
  /** 'real' (two real eigenvalues), 'repeated', or 'complex' (no real eigenvectors). */
  kind: 'real' | 'repeated' | 'complex'
  values: number[]
  /** Unit eigenvectors for real eigenvalues (one per value; repeated may give one or two). */
  vectors: V2[]
  /** For complex: λ = re ± i·im. */
  re?: number
  im?: number
}

const unit = ([x, y]: V2): V2 => {
  const n = Math.hypot(x, y)
  return n < 1e-12 ? [1, 0] : [x / n, y / n]
}

/** Eigenvector for eigenvalue λ: a null vector of (A − λI). */
function nullVector(m: M2, lam: number): V2 {
  const a = m.a - lam
  const d = m.d - lam
  // choose the better-conditioned row
  if (Math.abs(m.b) + Math.abs(a) >= Math.abs(m.c) + Math.abs(d)) {
    if (Math.abs(m.b) + Math.abs(a) < 1e-12) return [1, 0]
    return unit([-m.b, a])
  }
  return unit([d, -m.c])
}

export function eigen(m: M2): Eigen {
  const T = trace(m)
  const D = det(m)
  const disc = (T * T) / 4 - D
  const scale = Math.max(1, Math.abs(T), Math.abs(D))
  if (disc < -1e-12 * scale) {
    return { kind: 'complex', values: [], vectors: [], re: T / 2, im: Math.sqrt(-disc) }
  }
  if (Math.abs(disc) <= 1e-12 * scale) {
    const lam = T / 2
    // A = λI: every vector is an eigenvector
    if (Math.abs(m.b) < 1e-12 && Math.abs(m.c) < 1e-12) return { kind: 'repeated', values: [lam], vectors: [[1, 0], [0, 1]] }
    return { kind: 'repeated', values: [lam], vectors: [nullVector(m, lam)] }
  }
  const r = Math.sqrt(disc)
  const l1 = T / 2 + r
  const l2 = T / 2 - r
  return { kind: 'real', values: [l1, l2], vectors: [nullVector(m, l1), nullVector(m, l2)] }
}
