/**
 * Vector-field engine for the vector-calculus modules (2D and 3D).
 * Every field carries its analytic curl / divergence so that both sides of
 * Green's, Stokes' and the divergence theorem can be computed independently.
 */

export type P2 = [number, number]
export type P3 = [number, number, number]

/* ───────────────────────────── 2D ───────────────────────────── */

export interface Field2 {
  id: string
  label: string
  F: (x: number, y: number) => P2
  /** Scalar curl ∂Q/∂x − ∂P/∂y. */
  curl: (x: number, y: number) => number
  /** Potential φ with F = ∇φ, when the field is conservative. */
  potential?: (x: number, y: number) => number
}

export const FIELDS2: Record<string, Field2> = {
  swirl: {
    id: 'swirl',
    label: 'Swirl',
    F: (x, y) => [-0.6 * y, 0.6 * x],
    curl: () => 1.2,
  },
  whirlpool: {
    id: 'whirlpool',
    label: 'Whirlpool',
    // F = g(r)·(−y, x) with g = 1.5 e^{−r²/4}: curl = g(2 − r²/2), positive inside r = 2, negative outside
    F: (x, y) => {
      const g = 1.5 * Math.exp(-(x * x + y * y) / 4)
      return [-g * y, g * x]
    },
    curl: (x, y) => {
      const r2 = x * x + y * y
      return 1.5 * Math.exp(-r2 / 4) * (2 - r2 / 2)
    },
  },
  gradient: {
    id: 'gradient',
    label: 'Hills (conservative)',
    // φ = 0.8 sin x cos(0.8y) + 0.08 x²
    F: (x, y) => [0.8 * Math.cos(x) * Math.cos(0.8 * y) + 0.16 * x, -0.64 * Math.sin(x) * Math.sin(0.8 * y)],
    curl: () => 0,
    potential: (x, y) => 0.8 * Math.sin(x) * Math.cos(0.8 * y) + 0.08 * x * x,
  },
  shear: {
    id: 'shear',
    label: 'River (shear)',
    F: (x, y) => [0.5 * y + 0.6, 0.15 * Math.sin(x)],
    curl: (x) => 0.15 * Math.cos(x) - 0.5,
  },
}

/** 5-point Gauss–Legendre on [0, 1]. */
const GL_X = [0.04691007703066802, 0.23076534494715845, 0.5, 0.7692346550528415, 0.9530899229693319]
const GL_W = [0.11846344252809454, 0.23931433524968324, 0.28444444444444444, 0.23931433524968324, 0.11846344252809454]

/** ∫ F·dr along a polyline (Gauss–Legendre on each straight segment). */
export function lineIntegral(field: Field2, pts: P2[], closed = false): number {
  let s = 0
  const n = pts.length
  const segs = closed ? n : n - 1
  for (let i = 0; i < segs; i++) {
    const [x0, y0] = pts[i]
    const [x1, y1] = pts[(i + 1) % n]
    const dx = x1 - x0
    const dy = y1 - y0
    for (let k = 0; k < 5; k++) {
      const [P, Q] = field.F(x0 + GL_X[k] * dx, y0 + GL_X[k] * dy)
      s += GL_W[k] * (P * dx + Q * dy)
    }
  }
  return s
}

/** Running ∫ F·dr from the start to each vertex (for the "work so far" plot). */
export function cumulativeWork(field: Field2, pts: P2[]): Float64Array {
  const out = new Float64Array(pts.length)
  for (let i = 1; i < pts.length; i++) out[i] = out[i - 1] + lineIntegral(field, [pts[i - 1], pts[i]])
  return out
}

/* 7-point Dunavant rule on the reference triangle (exact for degree 5). */
const TRI = (() => {
  const a1 = 0.059715871789770, b1 = 0.470142064105115
  const a2 = 0.797426985353087, b2 = 0.101286507323456
  const w0 = 0.225, w1 = 0.132394152788506, w2 = 0.125939180544827
  return [
    [1 / 3, 1 / 3, w0],
    [a1, b1, w1], [b1, a1, w1], [b1, b1, w1],
    [a2, b2, w2], [b2, a2, w2], [b2, b2, w2],
  ] as const
})()

/**
 * ∬_R f dA over the region bounded by a closed polygon, by a signed fan of
 * triangles from the first vertex. Signed areas make this exact for any simple
 * polygon, convex or not; each triangle is subdivided for accuracy.
 */
export function areaIntegral(f: (x: number, y: number) => number, poly: P2[], sub = 2): number {
  let s = 0
  const [ox, oy] = poly[0]
  for (let i = 1; i < poly.length - 1; i++) {
    const [ax, ay] = poly[i]
    const [bx, by] = poly[i + 1]
    s += triIntegral(f, ox, oy, ax, ay, bx, by, sub)
  }
  return s
}

function triIntegral(f: (x: number, y: number) => number, x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, sub: number): number {
  if (sub > 0) {
    const mx01 = (x0 + x1) / 2, my01 = (y0 + y1) / 2
    const mx12 = (x1 + x2) / 2, my12 = (y1 + y2) / 2
    const mx20 = (x2 + x0) / 2, my20 = (y2 + y0) / 2
    return (
      triIntegral(f, x0, y0, mx01, my01, mx20, my20, sub - 1) +
      triIntegral(f, mx01, my01, x1, y1, mx12, my12, sub - 1) +
      triIntegral(f, mx20, my20, mx12, my12, x2, y2, sub - 1) +
      triIntegral(f, mx01, my01, mx12, my12, mx20, my20, sub - 1)
    )
  }
  const area2 = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0) // signed, ×2
  let s = 0
  for (const [u, v, w] of TRI) s += w * f(x0 + u * (x1 - x0) + v * (x2 - x0), y0 + u * (y1 - y0) + v * (y2 - y0))
  return 0.5 * area2 * s
}

/** Closed or open Catmull–Rom spline through control points, sampled densely. */
export function spline(ctrl: P2[], perSeg: number, closed: boolean): P2[] {
  const n = ctrl.length
  const get = (i: number) => (closed ? ctrl[((i % n) + n) % n] : ctrl[Math.max(0, Math.min(n - 1, i))])
  const out: P2[] = []
  const segs = closed ? n : n - 1
  for (let i = 0; i < segs; i++) {
    const p0 = get(i - 1), p1 = get(i), p2 = get(i + 1), p3 = get(i + 2)
    for (let k = 0; k < perSeg; k++) {
      const t = k / perSeg
      const t2 = t * t, t3 = t2 * t
      const f = (a: number, b: number, c: number, d: number) =>
        0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3)
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])])
    }
  }
  if (!closed) out.push(ctrl[n - 1])
  return out
}

/* ───────────────────────────── 3D ───────────────────────────── */

/** Field used for Stokes: F = (z − y, x + z², x y), curl F = (x − 2z, 1 − y, 2). */
export const stokesField = {
  F: ([x, y, z]: P3): P3 => [z - y, x + z * z, x * y],
  curl: ([x, y, z]: P3): P3 => [x - 2 * z, 1 - y, 2],
}

/** Circulation of the Stokes field around the unit circle in z = 0 (counter-clockwise). */
export function stokesCirculation(n = 400): number {
  let s = 0
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 5; k++) {
      const th = ((i + GL_X[k]) / n) * 2 * Math.PI
      const p: P3 = [Math.cos(th), Math.sin(th), 0]
      const F = stokesField.F(p)
      s += GL_W[k] * (F[0] * -Math.sin(th) + F[1] * Math.cos(th)) * ((2 * Math.PI) / n)
    }
  }
  return s
}

/** Dome z = h(1 − r²) over the unit disk: position and (unnormalised) upward normal r_u × r_v in polar params. */
export function domePoint(r: number, th: number, h: number): P3 {
  return [r * Math.cos(th), r * Math.sin(th), h * (1 - r * r)]
}
export function domeNormal(r: number, th: number, h: number): P3 {
  // r_r = (cos, sin, −2hr), r_θ = (−r sin, r cos, 0); n = r_r × r_θ
  const c = Math.cos(th), s = Math.sin(th)
  return [2 * h * r * r * c, 2 * h * r * r * s, r]
}

/** ∬ (∇×F)·n dS over the dome, Gauss–Legendre in r and θ. */
export function stokesFlux(h: number, nr = 24, nth = 48): number {
  let s = 0
  for (let i = 0; i < nr; i++) {
    for (let a = 0; a < 5; a++) {
      const r = (i + GL_X[a]) / nr
      for (let j = 0; j < nth; j++) {
        for (let b = 0; b < 5; b++) {
          const th = ((j + GL_X[b]) / nth) * 2 * Math.PI
          const cF = stokesField.curl(domePoint(r, th, h))
          const n = domeNormal(r, th, h)
          s += GL_W[a] * GL_W[b] * (cF[0] * n[0] + cF[1] * n[1] + cF[2] * n[2])
        }
      }
    }
  }
  return (s * (2 * Math.PI)) / (nr * nth)
}

/*
 * Divergence: softened point sources (Plummer), F = Σ q_i (r − r_i) / (|r − r_i|² + ε²)^{3/2}.
 * ∇·F = Σ 3 q_i ε² / (|r − r_i|² + ε²)^{5/2} — smooth, one-signed around each source, and the
 * flux out of a sphere that encloses a source tends to 4πq as the sphere grows (like Gauss's law).
 */
export interface Source {
  p: P3
  q: number
}
export const SOFT = 0.35

export function sourceField(sources: Source[], [x, y, z]: P3): P3 {
  let fx = 0, fy = 0, fz = 0
  for (const { p, q } of sources) {
    const dx = x - p[0], dy = y - p[1], dz = z - p[2]
    const d2 = dx * dx + dy * dy + dz * dz + SOFT * SOFT
    const g = q / (d2 * Math.sqrt(d2))
    fx += g * dx
    fy += g * dy
    fz += g * dz
  }
  return [fx, fy, fz]
}

export function sourceDiv(sources: Source[], [x, y, z]: P3): number {
  let d = 0
  for (const { p, q } of sources) {
    const d2 = (x - p[0]) ** 2 + (y - p[1]) ** 2 + (z - p[2]) ** 2 + SOFT * SOFT
    d += (3 * q * SOFT * SOFT) / (d2 * d2 * Math.sqrt(d2))
  }
  return d
}

/** Outward flux through a sphere (centre c, radius R): Gauss–Legendre in cos θ and φ. */
export function sphereFlux(sources: Source[], c: P3, R: number, nu = 24, nph = 48): number {
  let s = 0
  for (let i = 0; i < nu; i++) {
    for (let a = 0; a < 5; a++) {
      const u = -1 + (2 * (i + GL_X[a])) / nu // u = cos θ
      const sn = Math.sqrt(1 - u * u)
      for (let j = 0; j < nph; j++) {
        for (let b = 0; b < 5; b++) {
          const ph = ((j + GL_X[b]) / nph) * 2 * Math.PI
          const n: P3 = [sn * Math.cos(ph), sn * Math.sin(ph), u]
          const F = sourceField(sources, [c[0] + R * n[0], c[1] + R * n[1], c[2] + R * n[2]])
          s += GL_W[a] * GL_W[b] * (F[0] * n[0] + F[1] * n[1] + F[2] * n[2])
        }
      }
    }
  }
  return s * R * R * (2 / nu) * ((2 * Math.PI) / nph)
}

/**
 * ∭ ∇·F dV over the ball B(c, R), computed independently of the surface flux.
 *
 * Each source's divergence is radially symmetric about the source, so integrate
 * it in shells of radius ρ centred on the source: ∫ div(ρ)·A(ρ) dρ, where A(ρ) is
 * the exact area of that shell lying inside the ball (a spherical cap). This
 * stays accurate even when a source sits right next to the surface, where a
 * brute-force 3D grid struggles.
 */
export function ballDivergence(sources: Source[], c: P3, R: number, panels = 80): number {
  let total = 0
  for (const { p, q } of sources) {
    const d = Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2])
    const divAt = (rho: number) => {
      const d2 = rho * rho + SOFT * SOFT
      return (3 * q * SOFT * SOFT) / (d2 * d2 * Math.sqrt(d2))
    }
    const areaInside = (rho: number) => {
      if (rho <= 0) return 0
      if (d < 1e-12) return rho <= R ? 4 * Math.PI * rho * rho : 0
      const k = (rho * rho + d * d - R * R) / (2 * rho * d) // cos of the cap's half-angle
      if (k <= -1) return 4 * Math.PI * rho * rho
      if (k >= 1) return 0
      return 2 * Math.PI * rho * rho * (1 - k)
    }
    // A(ρ) has kinks at |R − d| and R + d: integrate each smooth piece separately,
    // with panels graded toward ρ = 0 where the divergence is concentrated.
    const breaks = [0, Math.abs(R - d), R + d].sort((x, y) => x - y)
    for (let seg = 0; seg < breaks.length - 1; seg++) {
      const lo = breaks[seg]
      const hi = breaks[seg + 1]
      if (hi - lo < 1e-14) continue
      for (let i = 0; i < panels; i++) {
        // quadratic grading: finer near lo
        const a0 = lo + (hi - lo) * (i / panels) ** 2
        const a1 = lo + (hi - lo) * ((i + 1) / panels) ** 2
        for (let k = 0; k < 5; k++) {
          const rho = a0 + GL_X[k] * (a1 - a0)
          total += GL_W[k] * (a1 - a0) * divAt(rho) * areaInside(rho)
        }
      }
    }
  }
  return total
}

/* Flux through a tilted, bendable square patch (line & surface integrals module). */
export const fluxField = (p: P3): P3 => [0.35 * p[0], 0.35 * p[1], 1 - 0.15 * (p[0] * p[0] + p[1] * p[1])]

export interface Patch {
  tilt: number // rotation about x (rad)
  turn: number // rotation about z (rad)
  bend: number // bulge along the normal
  size: number // half-width
}

/** Point and unnormalised normal on the patch at (u, v) ∈ [−1, 1]². */
export function patchPoint(pt: Patch, u: number, v: number): { p: P3; n: P3 } {
  const s = pt.size
  // flat frame: e1 = x, e2 = y, normal = z, then bulge along z: w = bend·(1 − u²)(1 − v²)
  const w = pt.bend * (1 - u * u) * (1 - v * v)
  const lp: P3 = [s * u, s * v, w]
  // ∂/∂u = (s, 0, −2bend·u(1−v²)), ∂/∂v = (0, s, −2bend·v(1−u²))
  const ru: P3 = [s, 0, -2 * pt.bend * u * (1 - v * v)]
  const rv: P3 = [0, s, -2 * pt.bend * v * (1 - u * u)]
  const ln: P3 = [ru[1] * rv[2] - ru[2] * rv[1], ru[2] * rv[0] - ru[0] * rv[2], ru[0] * rv[1] - ru[1] * rv[0]]
  return { p: rotate(lp, pt), n: rotate(ln, pt) }
}

function rotate([x, y, z]: P3, { tilt, turn }: Patch): P3 {
  // tilt about x, then turn about z
  const y1 = y * Math.cos(tilt) - z * Math.sin(tilt)
  const z1 = y * Math.sin(tilt) + z * Math.cos(tilt)
  return [x * Math.cos(turn) - y1 * Math.sin(turn), x * Math.sin(turn) + y1 * Math.cos(turn), z1]
}

/** Φ = ∬ F·n dS through the patch (the normal already carries the area element). */
export function patchFlux(pt: Patch, n = 12): number {
  let s = 0
  for (let i = 0; i < n; i++) {
    for (let a = 0; a < 5; a++) {
      const u = -1 + (2 * (i + GL_X[a])) / n
      for (let j = 0; j < n; j++) {
        for (let b = 0; b < 5; b++) {
          const v = -1 + (2 * (j + GL_X[b])) / n
          const { p, n: nn } = patchPoint(pt, u, v)
          const F = fluxField(p)
          s += GL_W[a] * GL_W[b] * (F[0] * nn[0] + F[1] * nn[1] + F[2] * nn[2])
        }
      }
    }
  }
  return s * (2 / n) * (2 / n)
}
