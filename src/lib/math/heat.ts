/**
 * 1D heat equation u_t = α u_xx on 0 ≤ x ≤ L.
 *
 *  - Dirichlet (ends held at 0):   u = Σ b_n e^{−α(nπ/L)² t} sin(nπx/L)
 *  - Neumann (insulated ends):     u = a_0/2 + Σ a_n e^{−α(nπ/L)² t} cos(nπx/L)
 *
 * Solved exactly mode by mode (the spectral solution), which is why each mode
 * decays at its own rate. An explicit finite-difference solver is included as
 * an independent check in the tests.
 */

export type Ends = 'fixed' | 'insulated'

/** Mode coefficients of samples u_j taken at cell centres x_j = (j + ½)L/N. */
export function heatCoefficients(u: ArrayLike<number>, modes: number, ends: Ends, L = 1): Float64Array {
  const N = u.length
  const dx = L / N
  const c = new Float64Array(modes + 1) // index n; c[0] only used for insulated ends
  for (let n = ends === 'fixed' ? 1 : 0; n <= modes; n++) {
    let s = 0
    for (let j = 0; j < N; j++) {
      const x = (j + 0.5) * dx
      s += u[j] * (ends === 'fixed' ? Math.sin((n * Math.PI * x) / L) : Math.cos((n * Math.PI * x) / L))
    }
    c[n] = (2 / L) * s * dx
  }
  return c
}

/** Decay rate λ_n = α(nπ/L)² of mode n. */
export const decayRate = (n: number, alpha: number, L = 1) => alpha * ((n * Math.PI) / L) ** 2

/** Evaluate the series at time t on M points (cell centres). */
export function heatSolution(c: ArrayLike<number>, t: number, alpha: number, ends: Ends, M: number, L = 1): Float64Array {
  const out = new Float64Array(M)
  const modes = c.length - 1
  const decay = new Float64Array(modes + 1)
  for (let n = 0; n <= modes; n++) decay[n] = c[n] * Math.exp(-decayRate(n, alpha, L) * t)
  for (let j = 0; j < M; j++) {
    const x = ((j + 0.5) * L) / M
    let s = ends === 'insulated' ? decay[0] / 2 : 0
    for (let n = 1; n <= modes; n++) {
      s += decay[n] * (ends === 'fixed' ? Math.sin((n * Math.PI * x) / L) : Math.cos((n * Math.PI * x) / L))
    }
    out[j] = s
  }
  return out
}

/**
 * Explicit FTCS finite-difference step, used only to cross-check the spectral
 * solution. Stable for r = αΔt/Δx² ≤ ½.
 */
export function ftcsStep(u: Float64Array, alpha: number, dt: number, dx: number, ends: Ends): void {
  const n = u.length
  const r = (alpha * dt) / (dx * dx)
  const prev = Float64Array.from(u)
  for (let j = 0; j < n; j++) {
    // cell-centred grid: ghost cell mirrors (insulated) or anti-mirrors (fixed at 0) across the wall
    const left = j > 0 ? prev[j - 1] : ends === 'fixed' ? -prev[0] : prev[0]
    const right = j < n - 1 ? prev[j + 1] : ends === 'fixed' ? -prev[n - 1] : prev[n - 1]
    u[j] = prev[j] + r * (left - 2 * prev[j] + right)
  }
}
