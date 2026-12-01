import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { CanvasBox, localPoint, setFont, useCanvas } from '../../kit/Canvas'
import { Segmented, Toggle } from '../../kit/controls'
import { EquationCard } from '../../kit/EquationCard'
import { drawField2, strokePath, toScreen, toWorld, type View2 } from '../../kit/field2d'
import { Readout } from '../../kit/Readout'
import { useOnRestart, useSim } from '../../kit/sim'
import { SimLayout } from '../../kit/SimLayout'
import type { TourStep } from '../../kit/Tour'
import { useSimLoop } from '../../lib/hooks'
import { areaIntegral, FIELDS2, lineIntegral, spline, type P2 } from '../../lib/math/fields'
import { clamp, fmt } from '../../lib/math/util'
import type { SubSimProps } from '../ModuleShell'

const C = { lhs: 'var(--term-1)', rhs: 'var(--term-2)', curl: 'var(--term-5)', F: 'var(--fg-3)' }
const EXTENT = 3.2
type FieldId = 'whirlpool' | 'swirl' | 'shear' | 'gradient'
const START: P2[] = [[-1.6, -1.1], [0.2, -1.7], [1.8, -0.6], [1.5, 1.2], [-0.1, 1.6], [-1.8, 0.7]]

function inside(p: P2, poly: P2[]) {
  let c = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]
    const [xj, yj] = poly[j]
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) c = !c
  }
  return c
}
const signedArea = (poly: P2[]) => poly.reduce((s, [x, y], i) => s + x * poly[(i + 1) % poly.length][1] - poly[(i + 1) % poly.length][0] * y, 0) / 2

export function Green({ meta, tabs }: SubSimProps) {
  const sim = useSim<'spacing'>(
    [{ id: 'spacing', label: 'Paddle wheel spacing', min: 0.35, max: 1, step: 0.05, default: 0.55, advanced: true }],
    { lhs: { color: C.lhs }, rhs: { color: C.rhs }, curl: { color: C.curl } },
  )
  const [fieldId, setFieldId] = useState<FieldId>('whirlpool')
  const [ctrl, setCtrl] = useState<P2[]>(START)
  const [showCurl, setShowCurl] = useState(true)
  const angles = useRef(new Map<string, number>())
  const flow = useRef(0)
  const [, setFrame] = useState(0)
  const drag = useRef<number | null>(null)
  const cv = useCanvas((w) => Math.max(360, Math.min(480, w * 0.58)))
  const field = FIELDS2[fieldId]

  // Closed boundary, always traversed counter-clockwise (positive orientation)
  const boundary = useMemo(() => {
    const b = spline(ctrl, 80, true)
    return signedArea(b) < 0 ? b.reverse() : b
  }, [ctrl])
  const lhs = useMemo(() => lineIntegral(field, boundary, true), [field, boundary])
  const rhs = useMemo(() => areaIntegral(field.curl, boundary), [field, boundary])
  const area = Math.abs(signedArea(boundary))

  // paddle-wheel sites inside the region
  const sp = sim.values.spacing
  const wheels = useMemo(() => {
    const out: P2[] = []
    for (let x = -EXTENT * 2; x <= EXTENT * 2; x += sp)
      for (let y = -EXTENT; y <= EXTENT; y += sp) if (inside([x, y], boundary)) out.push([x, y])
    return out
  }, [boundary, sp])

  useOnRestart(sim, () => {
    angles.current.clear()
    flow.current = 0
  })
  useSimLoop(
    (dt) => {
      // a small paddle wheel turns at half the local curl (fluid angular velocity)
      for (const [x, y] of wheels) {
        const k = `${x.toFixed(2)},${y.toFixed(2)}`
        angles.current.set(k, (angles.current.get(k) ?? 0) + 0.5 * field.curl(x, y) * dt)
      }
      flow.current += dt
    },
    () => setFrame((f) => (f + 1) % 1e6),
    { running: sim.playing },
  )

  const view: View2 = { w: cv.width, h: cv.height, extent: EXTENT }
  useLayoutEffect(() =>
    cv.paint((ctx, w, h, col) => {
      // curl shading inside the region
      if (showCurl) {
        const step = 8
        const maxC = 1.6
        ctx.save()
        strokePath(ctx, view, boundary, true)
        ctx.clip()
        for (let px = 0; px < w; px += step) {
          for (let py = 0; py < h; py += step) {
            const [x, y] = toWorld(view, [px + step / 2, py + step / 2])
            const c = field.curl(x, y)
            ctx.fillStyle = col(c >= 0 ? C.rhs : C.lhs)
            ctx.globalAlpha = Math.min(0.35, (Math.abs(c) / maxC) * 0.35)
            ctx.fillRect(px, py, step, step)
          }
        }
        ctx.restore()
        ctx.globalAlpha = 1
      }
      drawField2(ctx, field, view, col, 36)
      // boundary with moving dashes showing direction of travel
      ctx.strokeStyle = col(C.lhs)
      ctx.lineWidth = 3.5
      ctx.setLineDash([14, 8])
      ctx.lineDashOffset = -flow.current * 30
      strokePath(ctx, view, boundary, true)
      ctx.stroke()
      ctx.setLineDash([])
      // paddle wheels
      const r = Math.max(7, Math.min(13, (sp * Math.min(w, h)) / (2 * EXTENT) * 0.32))
      for (const [x, y] of wheels) {
        const [px, py] = toScreen(view, [x, y])
        const a = angles.current.get(`${x.toFixed(2)},${y.toFixed(2)}`) ?? 0
        const c = field.curl(x, y)
        ctx.strokeStyle = col(Math.abs(c) < 1e-6 ? 'var(--fg-3)' : c > 0 ? C.rhs : C.lhs)
        ctx.lineWidth = 2
        for (let k = 0; k < 4; k++) {
          const t = -a + (k * Math.PI) / 2
          ctx.beginPath()
          ctx.moveTo(px, py)
          ctx.lineTo(px + r * Math.cos(t), py + r * Math.sin(t))
          ctx.stroke()
        }
      }
      // handles
      ctrl.forEach((p) => {
        const [x, y] = toScreen(view, p)
        ctx.fillStyle = col('var(--bg-elev)')
        ctx.strokeStyle = col(C.lhs)
        ctx.lineWidth = 2.5
        ctx.beginPath()
        ctx.arc(x, y, 8, 0, 2 * Math.PI)
        ctx.fill()
        ctx.stroke()
      })
      setFont(ctx, 12)
      ctx.fillStyle = col('var(--fg-3)')
      ctx.fillText('Paddle wheels spin with the local curl. Drag the white handles to reshape the region.', 12, h - 12)
    }),
  )

  const onDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const p = localPoint(e, e.currentTarget)
    let best = -1
    let bd = 22
    ctrl.forEach((c, i) => {
      const [x, y] = toScreen(view, c)
      const d = Math.hypot(x - p.x, y - p.y)
      if (d < bd) ((bd = d), (best = i))
    })
    if (best < 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = best
    sim.setActiveTerm('lhs')
  }
  const onMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (drag.current === null) return
    const lp = localPoint(e, e.currentTarget)
    const wp = toWorld(view, [lp.x, lp.y])
    const lim = EXTENT * Math.max(1, cv.width / cv.height) - 0.2
    const next = [...ctrl]
    next[drag.current] = [clamp(wp[0], -lim, lim), clamp(wp[1], -EXTENT + 0.2, EXTENT - 0.2)]
    setCtrl(next)
  }

  const tour: TourStep[] = [
    {
      text: 'Walk once around the blue boundary and add up $\\mathbf F\\cdot d\\mathbf r$: that is the circulation, the left-hand side.',
      term: 'lhs',
      onEnter: () => {
        setFieldId('whirlpool')
        setCtrl(START)
      },
    },
    {
      text: 'Inside, each paddle wheel spins at the local curl. Orange spins anticlockwise, blue clockwise. Add up all that spin over the area: the right-hand side.',
      term: 'rhs',
    },
    {
      text: 'Why equal? Neighbouring wheels’ edges touch and turn in opposite directions, so every interior edge cancels. Only the outer boundary is left over.',
      term: 'curl',
    },
    {
      text: 'Reshape the region however you like (even a dent) and the two numbers stay equal. A conservative field has zero curl everywhere, so both sides are zero.',
      term: 'lhs',
      onEnter: () => setCtrl([[-1.6, -1.1], [0.2, -1.7], [1.8, -0.6], [0.2, 0.1], [0.4, 1.9], [-1.8, 0.7]]),
    },
  ]

  return (
    <SimLayout
      meta={{ ...meta, tagline: 'Circulation around the edge equals the total spin inside. The interior cancels itself out.' }}
      tabs={tabs}
      sim={sim}
      timed={{ live: 'Live: reshape the region while the wheels spin.', setup: 'Set up: shape the region, then press Play.' }}
      onReset={() => {
        setCtrl(START)
        setFieldId('whirlpool')
      }}
      equation={
        <EquationCard
          tex={String.raw`\term{lhs}{\oint_{\partial R} \mathbf F\cdot d\mathbf r} \;=\; \term{rhs}{\iint_R \Big(\frac{\partial Q}{\partial x} - \frac{\partial P}{\partial y}\Big)\, dA}`}
          live={String.raw`\term{lhs}{${fmt(lhs, 4)}} \;=\; \term{rhs}{${fmt(rhs, 4)}}`}
        />
      }
      stage={<CanvasBox c={cv} label="Green's theorem: region, boundary and paddle wheels" className="draggable-canvas" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={() => { drag.current = null; sim.setActiveTerm(null) }} />}
      readouts={
        <>
          <Readout label="Circulation (LHS)" symbol="\oint \mathbf F\cdot d\mathbf r" value={fmt(lhs, 4)} color={C.lhs} />
          <Readout label="Total curl (RHS)" symbol="\iint \mathrm{curl}\, dA" value={fmt(rhs, 4)} color={C.rhs} />
          <Readout label="Area" value={fmt(area, 3)} />
        </>
      }
      extraControls={
        <>
          <Segmented<FieldId>
            label="Field"
            value={fieldId}
            onChange={setFieldId}
            options={[
              { id: 'whirlpool', label: 'Whirlpool' },
              { id: 'swirl', label: 'Swirl' },
              { id: 'shear', label: 'River' },
              { id: 'gradient', label: 'Hills' },
            ]}
          />
          <Toggle label="Shade by curl" checked={showCurl} onChange={setShowCurl} color={C.curl} />
        </>
      }
      tour={tour}
      predict={{
        question: 'In the Whirlpool field, curl is positive near the centre and negative further out. You stretch the region to include much more of the outer part. The circulation…',
        options: [
          { id: 'up', label: 'Goes up' },
          { id: 'down', label: 'Goes down' },
          { id: 'same', label: 'Stays the same' },
          { id: 'zero', label: 'Must be zero' },
        ],
        answer: 'down',
        explanation: (
          <>
            The circulation equals the total curl inside. Adding area where the curl is negative (blue wheels) lowers the
            total, so the boundary integral drops by exactly the same amount.
          </>
        ),
        onReveal: async () => {
          setFieldId('whirlpool')
          setCtrl(START)
          await new Promise((r) => setTimeout(r, 600))
          setCtrl([[-3.2, -2.6], [0.2, -2.9], [3.6, -2.2], [3.4, 2.5], [-0.1, 2.9], [-3.6, 2.2]])
          await new Promise((r) => setTimeout(r, 1500))
        },
        onReset: () => setCtrl(START),
      }}
    />
  )
}
