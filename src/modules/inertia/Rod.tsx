import { useRef, useState } from 'react'
import { EquationCard } from '../../kit/EquationCard'
import { Readout } from '../../kit/Readout'
import { useSim } from '../../kit/sim'
import { SimLayout } from '../../kit/SimLayout'
import type { TourStep } from '../../kit/Tour'
import { useSimLoop } from '../../lib/hooks'
import { clamp, fmt } from '../../lib/math/util'
import type { SubSimProps } from '../ModuleShell'

const C = { tau: 'var(--term-1)', I: 'var(--term-5)', m: 'var(--term-2)', r: 'var(--term-4)', al: 'var(--term-3)' }
const ROD_MASS = 0.2
const HALF_LEN = 1 // m
const I_ROD = (ROD_MASS * (2 * HALF_LEN) ** 2) / 12
const R_REF = 0.3
const TORQUE_TIME = 2
const W = 800
const H = 360
const SCALE = 140 // px per m

const inertia = (m: number, r: number) => I_ROD + 2 * m * r * r

export function Rod({ meta, tabs }: SubSimProps) {
  const sim = useSim<'r' | 'm' | 'tau'>(
    [
      { id: 'r', label: 'Weight radius', symbol: 'r', min: 0.1, max: 0.95, step: 0.01, default: 0.6, unit: 'm', color: C.r },
      { id: 'm', label: 'Each weight', symbol: 'm', min: 0.1, max: 2, step: 0.05, default: 0.5, unit: 'kg', color: C.m },
      { id: 'tau', label: 'Torque', symbol: '\\tau', min: 0.1, max: 2, step: 0.05, default: 0.5, unit: 'N·m', color: C.tau, advanced: true },
    ],
    { I: { color: C.I }, al: { color: C.al } },
  )
  const { r, m, tau } = sim.values
  const I = inertia(m, r)
  const Iref = inertia(m, R_REF)
  const state = useRef({ thA: 0, wA: 0, thB: 0, wB: 0, left: 0 })
  const [, setFrame] = useState(0)
  const svgRef = useRef<SVGSVGElement>(null)
  const drag = useRef(false)
  const live = useRef({ I, Iref, tau })
  live.current = { I, Iref, tau }

  useSimLoop(
    (dt) => {
      const s = state.current
      const on = s.left > 0
      if (on) s.left -= dt
      const { I, Iref, tau } = live.current
      if (on) {
        s.wA += (tau / Iref) * dt
        s.wB += (tau / I) * dt
      }
      s.thA += s.wA * dt
      s.thB += s.wB * dt
    },
    () => setFrame((f) => (f + 1) % 1e6),
  )

  const spin = () => {
    state.current = { thA: 0, wA: 0, thB: 0, wB: 0, left: TORQUE_TIME }
  }
  const stop = () => {
    state.current = { thA: 0, wA: 0, thB: 0, wB: 0, left: 0 }
  }
  const s = state.current
  const applying = s.left > 0

  const centers = [
    { cx: W * 0.27, th: s.thA, w: s.wA, rr: R_REF, label: `Reference: weights at ${R_REF} m`, I: Iref },
    { cx: W * 0.73, th: s.thB, w: s.wB, rr: r, label: `Yours: weights at ${fmt(r, 2)} m`, I },
  ]
  const cy = H / 2 + 6

  const onDrag = (e: React.PointerEvent) => {
    const svg = svgRef.current!
    const pt = svg.createSVGPoint()
    pt.x = e.clientX
    pt.y = e.clientY
    const p = pt.matrixTransform(svg.getScreenCTM()!.inverse())
    const c = centers[1]
    const d = Math.hypot(p.x - c.cx, p.y - cy) / SCALE
    sim.set('r', Math.round(clamp(d, 0.1, 0.95) * 100) / 100)
  }

  const tour: TourStep[] = [
    {
      text: 'Both rods get the same torque for 2 s. With the weights at the same radius they would match exactly.',
      focus: 'r',
      set: { r: R_REF },
      onEnter: () => setTimeout(spin, 600),
    },
    {
      text: 'Slide your weights out to 0.6 m. Same torque, but your rod barely spins up. The mass hasn’t changed, only where it sits.',
      focus: 'r',
      term: 'r',
      set: { r: 0.6 },
      onEnter: () => setTimeout(spin, 900),
    },
    {
      text: 'Radius enters squared: $I = \\sum m r^2$. Doubling $r$ roughly quadruples $I$, and quarters the angular acceleration.',
      term: 'r',
      onEnter: () => setTimeout(spin, 300),
    },
    { text: 'Drag your weights along the rod and spin again. Heavier weights scale $I$ linearly; distance scales it as the square.', focus: 'm', term: 'm' },
  ]

  return (
    <SimLayout
      meta={{ ...meta, tagline: 'Same torque, same mass, different spin-up. Where the mass sits matters more than how much there is.' }}
      tabs={tabs}
      sim={sim}
      onReset={stop}
      equation={
        <EquationCard
          tex={String.raw`\term{tau}{\tau} = \term{I}{I}\,\term{al}{\alpha},\qquad \term{I}{I} = I_{\text{rod}} + \sum \term{m}{m}\,\term{r}{r^{2}}`}
          live={String.raw`\term{I}{I} = ${fmt(I_ROD, 3)} + 2(\term{m}{${fmt(m, 2)}})(\term{r}{${fmt(r, 2)}})^{2} = \term{I}{${fmt(I, 3)}}\ \text{kg·m}^2`}
        />
      }
      stage={
        <div>
          <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} className="stage-svg" role="img" aria-label="Two rods spun by equal torques">
            {centers.map((c, i) => {
              const ex = Math.cos(c.th) * HALF_LEN * SCALE
              const ey = Math.sin(c.th) * HALF_LEN * SCALE
              const wx = Math.cos(c.th) * c.rr * SCALE
              const wy = Math.sin(c.th) * c.rr * SCALE
              const wr = 9 + 9 * Math.sqrt(m)
              const mine = i === 1
              return (
                <g key={i}>
                  <circle cx={c.cx} cy={cy} r={HALF_LEN * SCALE + 4} fill="none" stroke="var(--hairline)" strokeDasharray="3 6" />
                  <line x1={c.cx - ex} y1={cy - ey} x2={c.cx + ex} y2={cy + ey} stroke="var(--fg-3)" strokeWidth={6} strokeLinecap="round" />
                  {mine && (
                    <line x1={c.cx} y1={cy} x2={c.cx + wx} y2={cy + wy} stroke={C.r} strokeWidth={3} strokeLinecap="round" />
                  )}
                  {[1, -1].map((sgn) => (
                    <circle
                      key={sgn}
                      cx={c.cx + sgn * wx}
                      cy={cy + sgn * wy}
                      r={wr}
                      fill={C.m}
                      className={mine ? 'draggable' : undefined}
                      onPointerDown={
                        mine
                          ? (e) => {
                              ;(e.currentTarget as Element).setPointerCapture(e.pointerId)
                              drag.current = true
                              sim.setActiveTerm('r')
                            }
                          : undefined
                      }
                      onPointerMove={mine ? (e) => drag.current && onDrag(e) : undefined}
                      onPointerUp={
                        mine
                          ? () => {
                              drag.current = false
                              sim.setActiveTerm(null)
                            }
                          : undefined
                      }
                    />
                  ))}
                  <circle cx={c.cx} cy={cy} r={7} fill="var(--bg-elev)" stroke="var(--fg-3)" strokeWidth={2} />
                  {applying && (
                    <path
                      d={`M${c.cx + 26},${cy} A26,26 0 1,1 ${c.cx},${cy - 26}`}
                      fill="none"
                      stroke={C.tau}
                      strokeWidth={3}
                      markerEnd=""
                    />
                  )}
                  <text x={c.cx} y={24} textAnchor="middle" className="stage-label" fill={mine ? C.r : undefined}>
                    {c.label}
                  </text>
                  <text x={c.cx} y={H - 12} textAnchor="middle" className="stage-label">
                    ω = {fmt(c.w, 2)} rad/s
                  </text>
                </g>
              )
            })}
          </svg>
          <div className="stage-actions">
            <button className="btn btn-primary" onClick={spin} disabled={applying}>
              {applying ? 'Applying torque…' : `Apply torque for ${TORQUE_TIME} s`}
            </button>
            <button className="btn btn-quiet" onClick={stop}>
              Stop
            </button>
          </div>
        </div>
      }
      readouts={
        <>
          <Readout label="Your inertia" symbol="I" value={`${fmt(I, 3)} kg·m²`} color={C.I} />
          <Readout label="Your angular accel." symbol="\alpha" value={`${fmt(tau / I, 2)} rad/s²`} color={C.al} />
          <Readout label="Reference spins faster by" value={`${fmt(I / Iref, 2)}×`} color={C.r} />
        </>
      }
      tour={tour}
      predict={{
        question: 'Your weights move from 0.3 m to 0.6 m from the axle. Under the same torque, angular acceleration becomes about…',
        options: [
          { id: 'half', label: 'Half' },
          { id: 'quarter', label: 'A quarter' },
          { id: 'same', label: 'The same' },
          { id: 'double', label: 'Double' },
        ],
        answer: 'quarter',
        explanation: (
          <>
            The weights contribute m r², so doubling r makes their part 4× bigger. The rod’s own inertia stays put,
            which is why it comes out a little under 4× here ({fmt(inertia(m, 0.6) / inertia(m, 0.3), 2)}×).
          </>
        ),
        onReveal: async () => {
          sim.set('r', R_REF)
          await new Promise((r) => setTimeout(r, 300))
          await sim.animateTo('r', 0.6, { duration: 0.8 })
          spin()
          await new Promise((r) => setTimeout(r, 2400))
        },
        onReset: () => {
          sim.set('r', 0.6)
          stop()
        },
      }}
    />
  )
}
