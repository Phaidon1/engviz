import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { CanvasBox, localPoint, setFont, useCanvas } from '../../kit/Canvas'
import { Segmented, Toggle } from '../../kit/controls'
import { EquationCard } from '../../kit/EquationCard'
import { drawField2, strokePath, toScreen, toWorld, type View2 } from '../../kit/field2d'
import { Plot } from '../../kit/Plot'
import { Readout } from '../../kit/Readout'
import { useOnRestart, useSim } from '../../kit/sim'
import { SimLayout } from '../../kit/SimLayout'
import type { TourStep } from '../../kit/Tour'
import { useSimLoop } from '../../lib/hooks'
import { cumulativeWork, FIELDS2, lineIntegral, spline, type P2 } from '../../lib/math/fields'
import { clamp, fmt } from '../../lib/math/util'
import type { SubSimProps } from '../ModuleShell'

const C = { F: 'var(--term-1)', path: 'var(--term-5)', W: 'var(--term-2)', pos: 'var(--good)', neg: 'var(--bad)', straight: 'var(--fg-3)' }
const EXTENT = 3.2
type FieldId = 'swirl' | 'whirlpool' | 'shear'
const START: P2[] = [[-2.4, -1.2], [-0.8, 1.6], [0.9, -1.4], [2.3, 1.0]]

export function LineIntegral({ meta, tabs }: SubSimProps) {
  const sim = useSim<'speed'>(
    [{ id: 'speed', label: 'Bead speed', min: 0.1, max: 1, step: 0.05, default: 0.3, advanced: true, format: (v) => `${v.toFixed(2)}×` }],
    { F: { color: C.F }, path: { color: C.path }, W: { color: C.W } },
  )
  const [fieldId, setFieldId] = useState<FieldId>('swirl')
  const [conservative, setConservative] = useState(false)
  const [ctrl, setCtrl] = useState<P2[]>(START)
  const s = useRef(0) // bead position along the path, 0..1
  const [, setFrame] = useState(0)
  const drag = useRef<number | null>(null)
  const cv = useCanvas((w) => Math.max(340, Math.min(460, w * 0.56)))
  const field = conservative ? FIELDS2.gradient : FIELDS2[fieldId]

  const path = useMemo(() => spline(ctrl, 60, false), [ctrl])
  const straight = useMemo(() => spline([ctrl[0], ctrl[ctrl.length - 1]], 60, false), [ctrl])
  const work = useMemo(() => cumulativeWork(field, path), [field, path])
  const W = work[work.length - 1]
  const Wstraight = useMemo(() => lineIntegral(field, straight), [field, straight])
  const A = ctrl[0]
  const B = ctrl[ctrl.length - 1]
  const dPhi = field.potential ? field.potential(...B) - field.potential(...A) : NaN

  useOnRestart(sim, () => (s.current = 0))
  useSimLoop(
    (dt) => {
      s.current += dt * sim.values.speed * 0.25
      if (s.current > 1) s.current = 0
    },
    () => setFrame((f) => (f + 1) % 1e6),
    { running: sim.playing },
  )
  const idx = Math.min(path.length - 1, Math.round(s.current * (path.length - 1)))
  const bead = path[idx]
  const workSoFar = work[idx]

  const view: View2 = { w: cv.width, h: cv.height, extent: EXTENT }
  useLayoutEffect(() => cv.paint((ctx, _w, _h, col) => {
    drawField2(ctx, field, view, col)
    // straight comparison path
    ctx.strokeStyle = col(C.straight)
    ctx.setLineDash([6, 6])
    ctx.lineWidth = 2
    strokePath(ctx, view, straight)
    ctx.stroke()
    ctx.setLineDash([])
    // your path, coloured by sign of F·T (helping / fighting)
    ctx.lineWidth = 4.5
    ctx.lineCap = 'round'
    for (let i = 0; i < path.length - 1; i++) {
      const [x0, y0] = path[i]
      const [x1, y1] = path[i + 1]
      const [P, Q] = field.F((x0 + x1) / 2, (y0 + y1) / 2)
      const dot = P * (x1 - x0) + Q * (y1 - y0)
      ctx.strokeStyle = col(dot >= 0 ? C.pos : C.neg)
      ctx.globalAlpha = i <= idx ? 1 : 0.35
      const a = toScreen(view, path[i])
      const b = toScreen(view, path[i + 1])
      ctx.beginPath()
      ctx.moveTo(a[0], a[1])
      ctx.lineTo(b[0], b[1])
      ctx.stroke()
    }
    ctx.globalAlpha = 1
    // bead + force arrow
    const [bx, by] = toScreen(view, bead)
    const [Fx, Fy] = field.F(...bead)
    const sc = 26
    ctx.strokeStyle = col(C.F)
    ctx.fillStyle = col(C.F)
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.moveTo(bx, by)
    ctx.lineTo(bx + Fx * sc, by - Fy * sc)
    ctx.stroke()
    ctx.fillStyle = col(C.W)
    ctx.beginPath()
    ctx.arc(bx, by, 8, 0, 2 * Math.PI)
    ctx.fill()
    // handles
    ctrl.forEach((p, i) => {
      const [x, y] = toScreen(view, p)
      const end = i === 0 || i === ctrl.length - 1
      ctx.fillStyle = col(end ? C.path : 'var(--bg-elev)')
      ctx.strokeStyle = col(C.path)
      ctx.lineWidth = 2.5
      ctx.beginPath()
      ctx.arc(x, y, end ? 10 : 8, 0, 2 * Math.PI)
      ctx.fill()
      ctx.stroke()
      if (end) {
        setFont(ctx, 14, 600)
        ctx.fillStyle = col(C.path)
        ctx.fillText(i === 0 ? 'A' : 'B', x + 13, y - 10)
      }
    })
    setFont(ctx, 12)
    ctx.fillStyle = col('var(--fg-3)')
    ctx.fillText('Green: the field helps you. Red: it fights you. Drag A, B or the waypoints.', 12, cv.height - 12)
  }))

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
    sim.setActiveTerm('path')
  }
  const onMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (drag.current === null) return
    const w = toWorld(view, [localPoint(e, e.currentTarget).x, localPoint(e, e.currentTarget).y])
    const lim = EXTENT * Math.max(1, cv.width / cv.height) - 0.2
    const next = [...ctrl]
    next[drag.current] = [clamp(w[0], -lim, lim), clamp(w[1], -EXTENT + 0.2, EXTENT - 0.2)]
    setCtrl(next)
  }

  const plotS = Array.from(work, (_, i) => i / (work.length - 1))
  const tour: TourStep[] = [
    {
      text: 'A bead travels from A to B through a swirling force field. Work is $\\int \\mathbf F\\cdot d\\mathbf r$: it grows where the path goes with the field (green) and shrinks where it fights it (red).',
      term: 'W',
      onEnter: () => {
        setConservative(false)
        setFieldId('swirl')
        setCtrl(START)
        s.current = 0
      },
    },
    {
      text: 'The dashed straight line from A to B gives a different answer. In a swirl, the route matters.',
      term: 'path',
    },
    {
      text: 'Switch to a conservative field: it is the slope of a landscape, $\\mathbf F = \\nabla\\varphi$. Now both routes give exactly the same work.',
      term: 'F',
      onEnter: () => setConservative(true),
    },
    {
      text: 'Drag the waypoints anywhere: the work only depends on the endpoints, $W = \\varphi(B) - \\varphi(A)$. That is path independence.',
      term: 'path',
      onEnter: () => setCtrl([[-2.4, -1.2], [-1.5, 2.4], [2.6, -2.2], [2.3, 1.0]]),
    },
  ]

  return (
    <SimLayout
      meta={{ ...meta, tagline: 'Push a bead through a force field and add up the work, piece by piece.' }}
      tabs={tabs}
      sim={sim}
      timed={{ live: 'Live: drag the path while the bead runs.', setup: 'Set up: shape the path, then press Play.' }}
      onReset={() => {
        setCtrl(START)
        setConservative(false)
        setFieldId('swirl')
      }}
      equation={
        <EquationCard
          tex={
            conservative
              ? String.raw`\term{W}{W} = \int_{\term{path}{C}} \term{F}{\mathbf F}\cdot d\mathbf r = \varphi(B) - \varphi(A)\quad\text{when } \term{F}{\mathbf F} = \nabla\varphi`
              : String.raw`\term{W}{W} = \int_{\term{path}{C}} \term{F}{\mathbf F}\cdot d\mathbf r = \int_0^1 \term{F}{\mathbf F}(\mathbf r(t))\cdot \mathbf r'(t)\,dt`
          }
          live={String.raw`\term{W}{W_{\text{so far}}} = ${fmt(workSoFar, 3)},\qquad \term{W}{W_{\text{your path}}} = ${fmt(W, 3)},\qquad W_{\text{straight}} = ${fmt(Wstraight, 3)}`}
        />
      }
      stage={
        <div>
          <CanvasBox c={cv} label="Path through a vector field" className="draggable-canvas" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={() => { drag.current = null; sim.setActiveTerm(null); sim.userEdited() }} />
          <Plot
            height={130}
            xDomain={[0, 1]}
            yDomain={[Math.min(-0.5, ...work) * 1.1, Math.max(0.5, ...work) * 1.1]}
            series={[{ x: plotS, y: work, color: C.W, width: 2.4 }]}
            points={[{ x: s.current, y: workSoFar, color: C.W, r: 5 }]}
            hLines={[{ y: Wstraight, color: C.straight, dash: [6, 6] }]}
            xLabel="fraction of the way from A to B"
            yLabel="work"
            ariaLabel="Work accumulated along the path"
          />
        </div>
      }
      readouts={
        <>
          <Readout label="Work, your path" symbol="W" value={fmt(W, 4)} color={C.W} />
          <Readout label="Work, straight path" value={fmt(Wstraight, 4)} />
          {conservative ? (
            <Readout label="φ(B) − φ(A)" value={fmt(dPhi, 4)} color={C.F} />
          ) : (
            <Readout label="Difference" value={fmt(W - Wstraight, 4)} color={Math.abs(W - Wstraight) > 1e-3 ? C.W : undefined} />
          )}
        </>
      }
      extraControls={
        <>
          {!conservative && (
            <Segmented<FieldId>
              label="Field"
              value={fieldId}
              onChange={setFieldId}
              options={[
                { id: 'swirl', label: 'Swirl' },
                { id: 'whirlpool', label: 'Whirlpool' },
                { id: 'shear', label: 'River' },
              ]}
            />
          )}
          <Toggle label="Conservative field (F = ∇φ)" checked={conservative} onChange={setConservative} color={C.F} />
        </>
      }
      tour={tour}
      predict={{
        question: 'In the conservative field, you drag the waypoints so the path makes a huge detour. The work from A to B…',
        options: [
          { id: 'more', label: 'Goes up' },
          { id: 'same', label: 'Stays exactly the same' },
          { id: 'less', label: 'Goes down' },
          { id: 'zero', label: 'Becomes zero' },
        ],
        answer: 'same',
        explanation: (
          <>
            For F = ∇φ, F·dr is the change in φ along each step, so the steps add up to φ(B) − φ(A) whatever the route.
            Only the endpoints matter, and a closed loop gives zero.
          </>
        ),
        onReveal: async () => {
          setConservative(true)
          setCtrl([[-2.4, -1.2], [-2.2, 2.6], [2.8, -2.6], [2.3, 1.0]])
          s.current = 0
          await new Promise((r) => setTimeout(r, 2200))
        },
        onReset: () => setCtrl(START),
      }}
    />
  )
}
