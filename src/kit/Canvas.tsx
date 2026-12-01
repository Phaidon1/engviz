import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { useMediaQuery } from '../lib/hooks'

export type ColorFn = (c: string) => string
export type DrawFn = (ctx: CanvasRenderingContext2D, w: number, h: number, col: ColorFn) => void

/**
 * Imperative, DPR-aware 2D canvas. Sims call `paint(fn)` from their animation
 * loop without re-rendering React. Colours may be CSS vars: col('var(--term-1)').
 */
export function useCanvas(height: number | ((width: number) => number)) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [width, setWidth] = useState(0)
  const dark = useMediaQuery('(prefers-color-scheme: dark)')
  const colCache = useRef(new Map<string, string>())
  const h = typeof height === 'function' ? height(width) : height

  useLayoutEffect(() => {
    const el = wrapRef.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  useLayoutEffect(() => {
    colCache.current.clear()
  }, [dark])

  const col: ColorFn = useCallback((c: string) => {
    if (!c.startsWith('var(')) return c
    let hit = colCache.current.get(c)
    if (!hit && wrapRef.current) {
      hit = getComputedStyle(wrapRef.current).getPropertyValue(c.slice(4, -1).trim()).trim() || '#888'
      colCache.current.set(c, hit)
    }
    return hit ?? '#888'
  }, [])

  const paint = useCallback(
    (fn: DrawFn) => {
      const cv = canvasRef.current
      if (!cv || width === 0) return
      const dpr = Math.min(window.devicePixelRatio || 1, 3)
      const W = Math.round(width * dpr)
      const H = Math.round(h * dpr)
      if (cv.width !== W || cv.height !== H) {
        cv.width = W
        cv.height = H
      }
      const ctx = cv.getContext('2d')!
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, width, h)
      fn(ctx, width, h, col)
    },
    [width, h, col],
  )

  return { wrapRef, canvasRef, width, height: h, paint, dark }
}

export function CanvasBox({
  c,
  label,
  className = '',
  ...pointer
}: {
  c: ReturnType<typeof useCanvas>
  label: string
  className?: string
} & Pick<
  React.HTMLAttributes<HTMLCanvasElement>,
  'onPointerDown' | 'onPointerMove' | 'onPointerUp' | 'onPointerLeave' | 'onPointerCancel'
>) {
  return (
    <div ref={c.wrapRef} className={`canvas-box ${className}`} style={{ height: c.height }}>
      <canvas ref={c.canvasRef} role="img" aria-label={label} style={{ width: '100%', height: c.height }} {...pointer} />
    </div>
  )
}

/** Pointer position relative to the element, in CSS px. */
export function localPoint(e: React.PointerEvent | PointerEvent, el: Element) {
  const r = el.getBoundingClientRect()
  return { x: e.clientX - r.left, y: e.clientY - r.top }
}

/** Arrow helper for canvas. */
export function arrow(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, head = 9) {
  const a = Math.atan2(y1 - y0, x1 - x0)
  const len = Math.hypot(x1 - x0, y1 - y0)
  ctx.beginPath()
  ctx.moveTo(x0, y0)
  ctx.lineTo(x1, y1)
  ctx.stroke()
  if (len < 2) return
  const hh = Math.min(head, len * 0.6)
  ctx.beginPath()
  ctx.moveTo(x1, y1)
  ctx.lineTo(x1 - hh * Math.cos(a - 0.45), y1 - hh * Math.sin(a - 0.45))
  ctx.lineTo(x1 - hh * Math.cos(a + 0.45), y1 - hh * Math.sin(a + 0.45))
  ctx.closePath()
  ctx.fillStyle = ctx.strokeStyle
  ctx.fill()
}

export function setFont(ctx: CanvasRenderingContext2D, size = 12, weight = 400) {
  ctx.font = `${weight} ${size}px ${getComputedStyle(document.body).fontFamily}`
}
