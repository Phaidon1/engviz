import type { Field2, P2 } from '../lib/math/fields'
import type { ColorFn } from './Canvas'

/** World ↔ screen mapping for a 2D field view centred on the origin. */
export interface View2 {
  w: number
  h: number
  /** half-extent in world units along the shorter side */
  extent: number
}
export const toScreen = (v: View2, [x, y]: P2): P2 => {
  const s = Math.min(v.w, v.h) / (2 * v.extent)
  return [v.w / 2 + x * s, v.h / 2 - y * s]
}
export const toWorld = (v: View2, [px, py]: P2): P2 => {
  const s = Math.min(v.w, v.h) / (2 * v.extent)
  return [(px - v.w / 2) / s, (v.h / 2 - py) / s]
}

/** Arrow grid for a 2D field. Length is capped; strength shows as opacity. */
export function drawField2(ctx: CanvasRenderingContext2D, field: Field2, v: View2, col: ColorFn, spacing = 34, color = 'var(--fg-3)') {
  const s = Math.min(v.w, v.h) / (2 * v.extent)
  const nx = Math.floor(v.w / spacing)
  const ny = Math.floor(v.h / spacing)
  const ox = (v.w - (nx - 1) * spacing) / 2
  const oy = (v.h - (ny - 1) * spacing) / 2
  let maxMag = 1e-9
  const samples: { px: number; py: number; fx: number; fy: number; m: number }[] = []
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < ny; j++) {
      const px = ox + i * spacing
      const py = oy + j * spacing
      const [fx, fy] = field.F((px - v.w / 2) / s, (v.h / 2 - py) / s)
      const m = Math.hypot(fx, fy)
      maxMag = Math.max(maxMag, m)
      samples.push({ px, py, fx, fy, m })
    }
  }
  ctx.strokeStyle = col(color)
  ctx.fillStyle = col(color)
  ctx.lineWidth = 1.4
  for (const { px, py, fx, fy, m } of samples) {
    if (m < 1e-6) continue
    const L = spacing * 0.62 * Math.min(1, 0.35 + (0.65 * m) / maxMag)
    const ux = fx / m
    const uy = -fy / m
    ctx.globalAlpha = 0.25 + 0.6 * (m / maxMag)
    const x0 = px - (ux * L) / 2
    const y0 = py - (uy * L) / 2
    const x1 = px + (ux * L) / 2
    const y1 = py + (uy * L) / 2
    ctx.beginPath()
    ctx.moveTo(x0, y0)
    ctx.lineTo(x1, y1)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(x1, y1)
    ctx.lineTo(x1 - 5 * ux + 3 * uy, y1 - 5 * uy - 3 * ux)
    ctx.lineTo(x1 - 5 * ux - 3 * uy, y1 - 5 * uy + 3 * ux)
    ctx.closePath()
    ctx.fill()
  }
  ctx.globalAlpha = 1
}

/** Polyline in world coordinates. */
export function strokePath(ctx: CanvasRenderingContext2D, v: View2, pts: P2[], closed = false) {
  ctx.beginPath()
  pts.forEach((p, i) => {
    const [x, y] = toScreen(v, p)
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)
  })
  if (closed) ctx.closePath()
}
