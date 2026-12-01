import { useMemo, useRef, useState } from 'react'
import { Segmented, Toggle } from '../../kit/controls'
import { EquationCard } from '../../kit/EquationCard'
import { Readout } from '../../kit/Readout'
import { useOnRestart, useSim } from '../../kit/sim'
import { SimLayout } from '../../kit/SimLayout'
import type { TourStep } from '../../kit/Tour'
import { useSimLoop } from '../../lib/hooks'
import { convolveAt } from '../../lib/math/systems'
import { clamp, fmt } from '../../lib/math/util'
import type { SubSimProps } from '../ModuleShell'

const C = { f: 'var(--term-1)', g: 'var(--term-2)', prod: 'var(--term-3)', y: 'var(--term-5)', t: 'var(--term-4)' }

type ShapeId = 'rect' | 'tri' | 'exp' | 'pulse'
const SHAPES: Record<ShapeId, { label: string; fn: (x: number) => number }> = {
  rect: { label: 'Box', fn: (x) => (x >= 0 && x <= 1 ? 1 : 0) },
  tri: { label: 'Ramp', fn: (x) => (x >= 0 && x <= 1 ? 1 - x : 0) },
  exp: { label: 'Decay', fn: (x) => (x >= 0 ? Math.exp(-2 * x) : 0) },
  pulse: { label: 'Spike', fn: (x) => (x >= 0 && x <= 0.1 ? 10 : 0) },
}
const SHAPE_OPTS = (Object.keys(SHAPES) as ShapeId[]).map((id) => ({ id, label: SHAPES[id].label }))

const T0 = -2
const T1 = 5
const W = 800
const TOP_H = 210
const OUT_TOP = 250
const OUT_H = 150
const H = OUT_TOP + OUT_H + 30
const X = (x: number) => 30 + ((x - T0) / (T1 - T0)) * (W - 60)

export function Convolution({ meta, tabs }: SubSimProps) {
  const sim = useSim<'t'>([{ id: 't', label: 'Shift', symbol: 't', min: -1.5, max: 4.5, step: 0.01, default: -1, unit: 's', color: C.t }], {
    f: { color: C.f },
    g: { color: C.g },
    prod: { color: C.prod },
    y: { color: C.y },
  }, { playing: false })
  const t = sim.values.t
  const [fId, setF] = useState<ShapeId>('rect')
  const [gId, setG] = useState<ShapeId>('exp')
  const [showFlip, setShowFlip] = useState(true)
  const svgRef = useRef<SVGSVGElement>(null)
  const drag = useRef(false)
  const f = SHAPES[fId].fn
  const g = SHAPES[gId].fn

  // Whole output curve, computed once per shape pair
  const out = useMemo(() => {
    const ts: number[] = []
    const ys: number[] = []
    for (let i = 0; i <= 300; i++) {
      const tt = -1.5 + (6 * i) / 300
      ts.push(tt)
      ys.push(convolveAt(f, g, tt, -1, 6, 1400))
    }
    return { ts, ys, max: Math.max(1, ...ys) }
  }, [f, g])
  const yNow = convolveAt(f, g, t, -1, 6, 1400)

  // Play = auto-slide g across f. Restart = back to the start, paused.
  const tRef = useRef(t)
  tRef.current = t
  const pending = useRef<number | null>(null)
  useSimLoop(
    (dt) => {
      const next = (pending.current ?? tRef.current) + dt * 0.8
      pending.current = next > 4.5 ? -1.5 : next
    },
    () => {
      if (pending.current !== null) {
        sim.set('t', pending.current)
        pending.current = null
      }
    },
    { dt: 1 / 60, running: sim.playing },
  )
  useOnRestart(sim, () => sim.set('t', -1.5))

  const sigMax = Math.max(1.05, fId === 'pulse' || gId === 'pulse' ? 10.5 : 1.05)
  const Y = (v: number) => TOP_H - 20 - (v / sigMax) * (TOP_H - 50)
  const OY = (v: number) => OUT_TOP + OUT_H - 10 - (v / (out.max * 1.1)) * (OUT_H - 20)

  const curve = (fn: (x: number) => number) => {
    let d = ''
    for (let i = 0; i <= 700; i++) {
      const x = T0 + ((T1 - T0) * i) / 700
      d += `${i ? 'L' : 'M'}${X(x).toFixed(1)},${Y(fn(x)).toFixed(1)}`
    }
    return d
  }
  const gFlipped = (tau: number) => g(t - tau)
  let prodArea = `M${X(T0)},${Y(0)}`
  for (let i = 0; i <= 700; i++) {
    const x = T0 + ((T1 - T0) * i) / 700
    prodArea += ` L${X(x).toFixed(1)},${Y(f(x) * gFlipped(x)).toFixed(1)}`
  }
  prodArea += ` L${X(T1)},${Y(0)} Z`

  let outFull = ''
  let outSoFar = ''
  out.ts.forEach((tt, i) => {
    const seg = `${i ? 'L' : 'M'}${X(tt).toFixed(1)},${OY(out.ys[i]).toFixed(1)}`
    outFull += seg
    if (tt <= t) outSoFar += seg
  })

  const onDrag = (e: React.PointerEvent) => {
    const svg = svgRef.current!
    const pt = svg.createSVGPoint()
    pt.x = e.clientX
    pt.y = e.clientY
    const p = pt.matrixTransform(svg.getScreenCTM()!.inverse())
    sim.set('t', clamp(T0 + ((p.x - 30) / (W - 60)) * (T1 - T0), -1.5, 4.5))
  }

  const tour: TourStep[] = [
    {
      play: false,
      text: 'Two signals: an input $f$ (a box) and a system’s impulse response $g$ (a decay, like an RC circuit).',
      term: 'f',
      set: { t: -1 },
      onEnter: () => {
        setF('rect')
        setG('exp')
        setShowFlip(true)
        sim.setPlaying(false)
      },
    },
    { play: false, text: 'Flip $g$ left to right, $g(-\\tau)$, then slide it to position $t$. Here it hasn’t reached $f$ yet, so $y(t)=0$.', term: 'g', focus: 't', set: { t: -0.4 } },
    { play: false, text: 'Where they overlap, multiply them. The green area is the integral, and that single number is $y(t)$.', term: 'prod', focus: 't', set: { t: 0.6 } },
    { play: false, text: 'Keep sliding and the output traces the box going through the RC circuit: charge up, then decay.', term: 'y', focus: 't', set: { t: 3.5 } },
  ]

  return (
    <SimLayout
      meta={{ ...meta, tagline: 'Flip one signal, slide it across the other, and measure the overlap. That is the whole idea.' }}
      tabs={tabs}
      sim={sim}
      onReset={() => {
        setF('rect')
        setG('exp')
        sim.setPlaying(false)
      }}
      equation={
        <EquationCard
          tex={String.raw`\term{y}{y(\term{t}{t})} = \int_{-\infty}^{\infty} \term{f}{f(\tau)}\;\term{g}{g(\term{t}{t}-\tau)}\;d\tau`}
          live={String.raw`\term{y}{y(\term{t}{${fmt(t, 2)}})} = \term{prod}{\text{green area}} = \term{y}{${fmt(yNow, 3)}}`}
        />
      }
      stage={
        <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} className="stage-svg" role="img" aria-label={`Convolution at t = ${fmt(t, 2)}, output ${fmt(yNow, 3)}`}>
          <text x={30} y={18} className="stage-label">
            f(τ) and the flipped, shifted g(t − τ): drag the orange curve
          </text>
          <line x1={30} x2={W - 30} y1={Y(0)} y2={Y(0)} stroke="var(--fill-2)" />
          <line x1={X(0)} x2={X(0)} y1={28} y2={Y(0) + 6} stroke="var(--fill-2)" />
          <path d={prodArea} fill={C.prod} opacity={0.35} />
          {showFlip && <path d={curve(g)} fill="none" stroke={C.g} strokeWidth={1.5} strokeDasharray="3 5" opacity={0.5} />}
          <path d={curve(f)} fill="none" stroke={C.f} strokeWidth={2.6} strokeLinejoin="round" />
          <g
            className="draggable"
            onPointerDown={(e) => {
              ;(e.currentTarget as Element).setPointerCapture(e.pointerId)
              drag.current = true
              sim.setPlaying(false)
              sim.setActiveTerm('t')
            }}
            onPointerMove={(e) => drag.current && onDrag(e)}
            onPointerUp={() => {
              drag.current = false
              sim.setActiveTerm(null)
            }}
          >
            <rect x={30} y={28} width={W - 60} height={TOP_H - 40} fill="transparent" />
            <path d={curve(gFlipped)} fill="none" stroke={C.g} strokeWidth={2.6} strokeLinejoin="round" />
          </g>
          <line x1={X(t)} x2={X(t)} y1={30} y2={OUT_TOP + OUT_H} stroke={C.t} strokeWidth={1.5} strokeDasharray="4 4" />
          <text x={X(t) + 6} y={40} className="stage-label" fill={C.t}>
            τ = t
          </text>
          {showFlip && (
            <text x={X(0.5)} y={TOP_H - 4} textAnchor="middle" className="stage-tick">
              dashed: g(τ) before flipping
            </text>
          )}

          <text x={30} y={OUT_TOP - 6} className="stage-label">
            Output y(t) = (f ∗ g)(t)
          </text>
          <line x1={30} x2={W - 30} y1={OY(0)} y2={OY(0)} stroke="var(--fill-2)" />
          <path d={outFull} fill="none" stroke={C.y} strokeWidth={1.5} strokeDasharray="4 5" opacity={0.35} />
          <path d={outSoFar} fill="none" stroke={C.y} strokeWidth={2.8} strokeLinejoin="round" />
          <circle cx={X(t)} cy={OY(yNow)} r={6} fill={C.y} />
          {[-1, 0, 1, 2, 3, 4].map((v) => (
            <text key={v} x={X(v)} y={OUT_TOP + OUT_H + 18} textAnchor="middle" className="stage-tick">
              {v}
            </text>
          ))}
        </svg>
      }
      readouts={
        <>
          <Readout label="Shift" symbol="t" value={`${fmt(t, 2)} s`} color={C.t} />
          <Readout label="Overlap area" symbol="y(t)" value={fmt(yNow, 3)} color={C.y} />
          <Readout label="Output peak" value={fmt(out.max, 3)} color={C.y} />
        </>
      }
      extraControls={
        <>
          <Segmented<ShapeId> showLabel label="Input f(τ)" value={fId} onChange={setF} options={SHAPE_OPTS} />
          <Segmented<ShapeId> showLabel label="Impulse response g(τ)" value={gId} onChange={setG} options={SHAPE_OPTS} />
        </>
      }
      extraAdvanced={<Toggle label="Show g before flipping" checked={showFlip} onChange={setShowFlip} color={C.g} />}
      tour={tour}
      predict={{
        question: 'Convolve a box with an identical box. What shape comes out?',
        options: [
          { id: 'box', label: 'Another box' },
          { id: 'tri', label: 'A triangle' },
          { id: 'bell', label: 'A smooth bell' },
          { id: 'spike', label: 'A spike' },
        ],
        answer: 'tri',
        explanation: (
          <>
            As one box slides over the other, the overlap grows linearly, peaks when they line up, then shrinks linearly. A
            linearly rising and falling area is a triangle, twice as wide as each box.
          </>
        ),
        onReveal: async () => {
          sim.setPlaying(false)
          setF('rect')
          setG('rect')
          sim.set('t', -1)
          await new Promise((r) => setTimeout(r, 300))
          await sim.animateTo('t', 2.6, { duration: 2.8 })
        },
        onReset: () => {
          setG('exp')
          sim.set('t', -1)
        },
      }}
    />
  )
}
