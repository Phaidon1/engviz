import { useLayoutEffect, useRef } from 'react'
import { useElementSize, useMediaQuery } from '../lib/hooks'
import { niceTicks } from '../lib/math/util'

export interface Series {
  /** y values. If `x` is omitted they are spread uniformly across xDomain. */
  y: ArrayLike<number>
  x?: ArrayLike<number>
  /** Any CSS colour, including var(--term-1). */
  color: string
  width?: number
  dash?: number[]
  /** Shade between the curve and y = 0. */
  fill?: boolean
  opacity?: number
}

export interface PlotProps {
  xDomain: [number, number]
  yDomain: [number, number]
  series: Series[]
  height?: number
  xLabel?: string
  yLabel?: string
  /** Vertical marker lines (e.g. current time, settling time). */
  vLines?: { x: number; color?: string; dash?: number[]; label?: string }[]
  /** Horizontal reference lines (e.g. setpoint, ±2% band). */
  hLines?: { y: number; color?: string; dash?: number[]; label?: string }[]
  /** Points to dot (e.g. peak overshoot). */
  points?: { x: number; y: number; color?: string; r?: number }[]
  ariaLabel?: string
  showGrid?: boolean
}

/** Resolve var(--x) and friends to a concrete colour the canvas understands. */
function resolver(el: HTMLElement) {
  const cs = getComputedStyle(el)
  const cache = new Map<string, string>()
  return (c: string) => {
    if (!c.startsWith('var(')) return c
    let hit = cache.get(c)
    if (!hit) {
      const name = c.slice(4, -1).split(',')[0].trim()
      hit = cs.getPropertyValue(name).trim() || '#888'
      cache.set(c, hit)
    }
    return hit
  }
}

function fmtTick(v: number, step: number) {
  const d = step >= 1 ? 0 : Math.min(4, Math.ceil(-Math.log10(step)))
  return v.toFixed(d)
}

/**
 * DPR-aware 2D canvas plot. Redraws on every render, which for our sims means
 * at most once per animation frame. Thousands of points are fine.
 */
export function Plot({
  xDomain,
  yDomain,
  series,
  height = 220,
  xLabel,
  yLabel,
  vLines = [],
  hLines = [],
  points = [],
  ariaLabel,
  showGrid = true,
}: PlotProps) {
  const [wrapRef, size] = useElementSize<HTMLDivElement>()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const dark = useMediaQuery('(prefers-color-scheme: dark)')

  useLayoutEffect(() => {
    const canvas = canvasRef.current
    const wrap = wrapRef.current
    if (!canvas || !wrap || size.width === 0) return
    const dpr = Math.min(window.devicePixelRatio || 1, 3)
    const W = size.width
    const H = height
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
      canvas.width = Math.round(W * dpr)
      canvas.height = Math.round(H * dpr)
    }
    const ctx = canvas.getContext('2d')!
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, W, H)
    const col = resolver(wrap)
    const fg3 = col('var(--fg-3)')
    const grid = col('var(--hairline)')

    const padL = yLabel ? 46 : 36
    const padR = 12
    const padT = 10
    const padB = xLabel ? 36 : 24
    const pw = W - padL - padR
    const ph = H - padT - padB
    const [x0, x1] = xDomain
    const [y0, y1] = yDomain
    const X = (x: number) => padL + ((x - x0) / (x1 - x0)) * pw
    const Y = (y: number) => padT + (1 - (y - y0) / (y1 - y0)) * ph

    ctx.font = '11px ' + getComputedStyle(document.body).fontFamily
    ctx.fillStyle = fg3
    ctx.lineWidth = 1

    // Grid + tick labels
    const xt = niceTicks(x0, x1, Math.max(3, Math.round(pw / 90)))
    const yt = niceTicks(y0, y1, Math.max(3, Math.round(ph / 50)))
    const xs = xt.length > 1 ? xt[1] - xt[0] : 1
    const ys = yt.length > 1 ? yt[1] - yt[0] : 1
    ctx.textAlign = 'center'
    ctx.textBaseline = 'top'
    for (const t of xt) {
      if (showGrid) {
        ctx.strokeStyle = grid
        ctx.beginPath()
        ctx.moveTo(Math.round(X(t)) + 0.5, padT)
        ctx.lineTo(Math.round(X(t)) + 0.5, padT + ph)
        ctx.stroke()
      }
      ctx.fillText(fmtTick(t, xs), X(t), padT + ph + 6)
    }
    ctx.textAlign = 'right'
    ctx.textBaseline = 'middle'
    for (const t of yt) {
      if (showGrid) {
        ctx.strokeStyle = grid
        ctx.beginPath()
        ctx.moveTo(padL, Math.round(Y(t)) + 0.5)
        ctx.lineTo(padL + pw, Math.round(Y(t)) + 0.5)
        ctx.stroke()
      }
      ctx.fillText(fmtTick(t, ys), padL - 8, Y(t))
    }
    // Axes through zero, slightly stronger
    ctx.strokeStyle = col('var(--fill-2)')
    if (y0 < 0 && y1 > 0) {
      ctx.beginPath()
      ctx.moveTo(padL, Math.round(Y(0)) + 0.5)
      ctx.lineTo(padL + pw, Math.round(Y(0)) + 0.5)
      ctx.stroke()
    }

    if (xLabel) {
      ctx.textAlign = 'center'
      ctx.textBaseline = 'bottom'
      ctx.fillText(xLabel, padL + pw / 2, H - 2)
    }
    if (yLabel) {
      ctx.save()
      ctx.translate(10, padT + ph / 2)
      ctx.rotate(-Math.PI / 2)
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(yLabel, 0, 0)
      ctx.restore()
    }

    ctx.save()
    ctx.beginPath()
    ctx.rect(padL, padT - 2, pw, ph + 4)
    ctx.clip()

    for (const h of hLines) {
      ctx.strokeStyle = col(h.color ?? 'var(--fg-3)')
      ctx.setLineDash(h.dash ?? [4, 4])
      ctx.beginPath()
      ctx.moveTo(padL, Y(h.y))
      ctx.lineTo(padL + pw, Y(h.y))
      ctx.stroke()
    }
    for (const v of vLines) {
      ctx.strokeStyle = col(v.color ?? 'var(--fg-3)')
      ctx.setLineDash(v.dash ?? [4, 4])
      ctx.beginPath()
      ctx.moveTo(X(v.x), padT)
      ctx.lineTo(X(v.x), padT + ph)
      ctx.stroke()
    }
    ctx.setLineDash([])

    // Series
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'
    for (const s of series) {
      const n = s.y.length
      if (n < 2) continue
      const xAt = (i: number) => (s.x ? s.x[i] : x0 + ((x1 - x0) * i) / (n - 1))
      const c = col(s.color)
      ctx.globalAlpha = s.opacity ?? 1
      ctx.beginPath()
      ctx.moveTo(X(xAt(0)), Y(s.y[0]))
      for (let i = 1; i < n; i++) ctx.lineTo(X(xAt(i)), Y(s.y[i]))
      if (s.fill) {
        ctx.save()
        ctx.lineTo(X(xAt(n - 1)), Y(0))
        ctx.lineTo(X(xAt(0)), Y(0))
        ctx.closePath()
        ctx.globalAlpha = (s.opacity ?? 1) * 0.18
        ctx.fillStyle = c
        ctx.fill()
        ctx.restore()
        ctx.beginPath()
        ctx.moveTo(X(xAt(0)), Y(s.y[0]))
        for (let i = 1; i < n; i++) ctx.lineTo(X(xAt(i)), Y(s.y[i]))
      }
      ctx.strokeStyle = c
      ctx.lineWidth = s.width ?? 2
      ctx.setLineDash(s.dash ?? [])
      ctx.stroke()
    }
    ctx.globalAlpha = 1
    ctx.setLineDash([])

    for (const p of points) {
      ctx.fillStyle = col(p.color ?? 'var(--fg)')
      ctx.beginPath()
      ctx.arc(X(p.x), Y(p.y), p.r ?? 4, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()
  })

  // `dark` is read so the canvas repaints when the colour scheme flips.
  void dark

  return (
    <div ref={wrapRef} className="plot" style={{ height }}>
      <canvas ref={canvasRef} role="img" aria-label={ariaLabel} style={{ width: '100%', height }} />
    </div>
  )
}
