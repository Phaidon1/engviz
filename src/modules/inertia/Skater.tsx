import { useRef, useState } from 'react'
import { EquationCard } from '../../kit/EquationCard'
import { Plot } from '../../kit/Plot'
import { Readout } from '../../kit/Readout'
import { useOnRestart, useSim } from '../../kit/sim'
import { SimLayout } from '../../kit/SimLayout'
import type { TourStep } from '../../kit/Tour'
import { useSimLoop } from '../../lib/hooks'
import { clamp, fmt } from '../../lib/math/util'
import type { SubSimProps } from '../ModuleShell'

const C = { L: 'var(--term-1)', I: 'var(--term-5)', w: 'var(--term-2)', r: 'var(--term-4)', ke: 'var(--term-3)' }
const I_BODY = 1.0 // kg·m², torso + legs about the vertical axis
const M_ARM = 4 // kg, effective arm + hand mass each side
const W = 440
const H = 340
const SCALE = 140
const inertia = (r: number) => I_BODY + 2 * M_ARM * r * r

export function Skater({ meta, tabs }: SubSimProps) {
  const sim = useSim<'r' | 'L'>(
    [
      { id: 'r', label: 'Arm reach', symbol: 'r', min: 0.15, max: 0.85, step: 0.01, default: 0.8, unit: 'm', color: C.r },
      { id: 'L', label: 'Angular momentum', symbol: 'L', min: 2, max: 12, step: 0.1, default: 6, unit: 'kg·m²/s', color: C.L, advanced: true },
    ],
    { I: { color: C.I }, w: { color: C.w }, ke: { color: C.ke } },
  )
  const { r, L } = sim.values
  const I = inertia(r)
  const w = L / I
  const KE = (L * L) / (2 * I)
  const angle = useRef(0)
  const svgRef = useRef<SVGSVGElement>(null)
  const drag = useRef(false)
  const [, setFrame] = useState(0)
  const live = useRef(w)
  live.current = w

  useSimLoop(
    (dt) => {
      angle.current += live.current * dt
    },
    () => setFrame((f) => (f + 1) % 1e6),
    { running: sim.playing },
  )
  useOnRestart(sim, () => (angle.current = 0))

  // ω and KE across the full range of reach, for the side plot
  const rs = Array.from({ length: 60 }, (_, i) => 0.15 + (0.7 * i) / 59)
  const ws = rs.map((x) => L / inertia(x))

  const cx = W / 2
  const cy = H / 2
  const a = angle.current
  const hand = (sgn: number) => ({ x: cx + sgn * Math.cos(a) * r * SCALE, y: cy + sgn * Math.sin(a) * r * SCALE * 0.9 })

  const onDrag = (e: React.PointerEvent) => {
    const svg = svgRef.current!
    const pt = svg.createSVGPoint()
    pt.x = e.clientX
    pt.y = e.clientY
    const p = pt.matrixTransform(svg.getScreenCTM()!.inverse())
    sim.set('r', Math.round(clamp(Math.hypot(p.x - cx, (p.y - cy) / 0.9) / SCALE, 0.15, 0.85) * 100) / 100)
  }

  const tour: TourStep[] = [
    { text: 'Arms out, slow spin. Nothing outside can twist her, so angular momentum $L$ stays fixed.', focus: 'r', set: { r: 0.8 } },
    {
      text: 'Pull the arms in: $I$ drops, and since $L = I\\omega$ stays the same, $\\omega$ has to rise.',
      focus: 'r',
      term: 'w',
      set: { r: 0.2 },
    },
    {
      text: 'Kinetic energy $L^2/2I$ goes up too. That extra energy is the work her muscles did pulling the arms inward.',
      term: 'ke',
    },
    { text: 'Drag a hand in and out yourself and watch the spin follow.', focus: 'r', set: { r: 0.6 } },
  ]

  return (
    <SimLayout
      meta={{ ...meta, tagline: 'Pull the arms in, spin faster. Angular momentum stays put while inertia changes.' }}
      tabs={tabs}
      sim={sim}
      timed={{ live: 'Live: drag a hand in or out while she spins.', setup: 'Set up: choose L and arm reach, then press Play.' }}
      equation={
        <EquationCard
          tex={String.raw`\term{L}{L} = \term{I}{I}\,\term{w}{\omega} = \text{const},\qquad \term{I}{I} = I_{\text{body}} + 2\,m_{\text{arm}}\,\term{r}{r^{2}}`}
          live={String.raw`\term{w}{\omega} = \frac{\term{L}{${fmt(L, 1)}}}{\term{I}{${fmt(I, 2)}}} = \term{w}{${fmt(w, 2)}}\ \text{rad/s},\qquad \term{ke}{K} = \frac{\term{L}{L}^2}{2\term{I}{I}} = \term{ke}{${fmt(KE, 1)}}\ \text{J}`}
        />
      }
      stage={
        <div className="skater-stage">
          <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} className="stage-svg" role="img" aria-label={`Skater spinning at ${fmt(w, 2)} rad/s`}>
            <text x={24} y={26} className="stage-label">
              Top view
            </text>
            <ellipse cx={cx} cy={cy} rx={SCALE * 0.95} ry={SCALE * 0.95 * 0.9} fill="none" stroke="var(--hairline)" strokeDasharray="3 6" />
            {[1, -1].map((sgn) => {
              const h = hand(sgn)
              return (
                <g key={sgn}>
                  <line x1={cx} y1={cy} x2={h.x} y2={h.y} stroke={C.r} strokeWidth={8} strokeLinecap="round" opacity={0.7} />
                  <circle
                    cx={h.x}
                    cy={h.y}
                    r={14}
                    fill={C.r}
                    className="draggable"
                    onPointerDown={(e) => {
                      ;(e.currentTarget as Element).setPointerCapture(e.pointerId)
                      drag.current = true
                      sim.setActiveTerm('r')
                    }}
                    onPointerMove={(e) => drag.current && onDrag(e)}
                    onPointerUp={() => {
                      drag.current = false
                      sim.setActiveTerm(null)
                    }}
                  />
                </g>
              )
            })}
            <ellipse cx={cx} cy={cy} rx={30} ry={22} fill={C.I} transform={`rotate(${(a * 180) / Math.PI} ${cx} ${cy})`} />
            <circle cx={cx + Math.cos(a + Math.PI / 2) * 10} cy={cy + Math.sin(a + Math.PI / 2) * 10} r={4} fill="var(--bg-elev)" />
            {/* L arrow (out of the page) shown as a fixed-size marker: it never changes */}
            <g transform={`translate(${cx}, ${cy})`}>
              <circle r={8} fill="none" stroke={C.L} strokeWidth={2.5} />
              <circle r={2.5} fill={C.L} />
            </g>
            <text x={cx} y={H - 12} textAnchor="middle" className="stage-label" fill={C.L}>
              ⊙ L, out of the screen: never changes
            </text>
          </svg>
          <div className="skater-plot">
            <Plot
              height={220}
              xDomain={[0.15, 0.85]}
              yDomain={[0, Math.ceil(L / inertia(0.15) + 1)]}
              series={[{ x: rs, y: ws, color: C.w, width: 2.4 }]}
              points={[{ x: r, y: w, color: C.w, r: 6 }]}
              xLabel="arm reach r (m)"
              yLabel="ω (rad/s)"
              ariaLabel="Spin rate against arm reach"
            />
          </div>
        </div>
      }
      readouts={
        <>
          <Readout label="Spin rate" symbol="\omega" value={`${fmt(w / (2 * Math.PI), 2)} rev/s`} color={C.w} />
          <Readout label="Moment of inertia" symbol="I" value={`${fmt(I, 2)} kg·m²`} color={C.I} />
          <Readout label="Kinetic energy" symbol="K" value={`${fmt(KE, 1)} J`} color={C.ke} />
        </>
      }
      tour={tour}
      predict={{
        question: 'She pulls her arms in and spins faster. Her rotational kinetic energy…',
        options: [
          { id: 'same', label: 'Stays the same' },
          { id: 'up', label: 'Goes up' },
          { id: 'down', label: 'Goes down' },
          { id: 'zero', label: 'Drops to zero' },
        ],
        answer: 'up',
        explanation: (
          <>
            L is conserved, not energy. K = L²/2I, so when I falls K rises. Here it goes from {fmt((L * L) / (2 * inertia(0.8)), 1)} J
            to {fmt((L * L) / (2 * inertia(0.2)), 1)} J, paid for by the work her arms do against the outward pull.
          </>
        ),
        onReveal: async () => {
          sim.set('r', 0.8)
          await new Promise((res) => setTimeout(res, 300))
          sim.setActiveTerm('ke')
          await sim.animateTo('r', 0.2, { duration: 1.6 })
          await new Promise((res) => setTimeout(res, 500))
        },
        onReset: () => {
          sim.setActiveTerm(null)
          sim.set('r', 0.8)
        },
      }}
    />
  )
}
