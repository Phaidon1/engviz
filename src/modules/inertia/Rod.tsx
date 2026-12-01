import { useRef, useState } from 'react'
import { Toggle } from '../../kit/controls'
import { EquationCard } from '../../kit/EquationCard'
import { Plot } from '../../kit/Plot'
import { Readout } from '../../kit/Readout'
import { useOnRestart, useSim } from '../../kit/sim'
import { SimLayout } from '../../kit/SimLayout'
import type { TourStep } from '../../kit/Tour'
import { useSimLoop } from '../../lib/hooks'
import { clamp, fmt } from '../../lib/math/util'
import type { SubSimProps } from '../ModuleShell'

const C = { tau: 'var(--term-1)', I: 'var(--term-5)', m: 'var(--term-2)', r: 'var(--term-4)', al: 'var(--term-3)', L: 'var(--term-6)' }
const ROD_MASS = 0.2
const HALF_LEN = 1 // m
const I_ROD = (ROD_MASS * (2 * HALF_LEN) ** 2) / 12
const R_REF = 0.3
const W = 800
const H = 330
const SCALE = 135 // px per m
const WINDOW = 8 // s of ω history
const W_MAX = 30 // rad/s: past this both rods are reset to rest and keep going

const inertia = (m: number, r: number) => I_ROD + 2 * m * r * r

export function Rod({ meta, tabs }: SubSimProps) {
  const sim = useSim<'r' | 'm' | 'tau'>(
    [
      { id: 'r', label: 'Weight radius', symbol: 'r', min: 0.1, max: 0.95, step: 0.01, default: 0.6, unit: 'm', color: C.r },
      { id: 'm', label: 'Each weight', symbol: 'm', min: 0.1, max: 2, step: 0.05, default: 0.5, unit: 'kg', color: C.m },
      { id: 'tau', label: 'Torque', symbol: '\\tau', min: 0, max: 2, step: 0.05, default: 0.5, unit: 'N·m', color: C.tau, advanced: true },
    ],
    { I: { color: C.I }, al: { color: C.al }, L: { color: C.L } },
  )
  const { r, m, tau } = sim.values
  const I = inertia(m, r)
  const Iref = inertia(m, R_REF)
  const [torqueOn, setTorqueOn] = useState(true)
  const state = useRef({ t: 0, thA: 0, wA: 0, thB: 0, wB: 0, lastI: I, lastIref: Iref })
  const hist = useRef<{ t: number[]; a: number[]; b: number[] }>({ t: [], a: [], b: [] })
  const [, setFrame] = useState(0)
  const svgRef = useRef<SVGSVGElement>(null)
  const drag = useRef(false)
  const live = useRef({ I, Iref, tau, torqueOn })
  live.current = { I, Iref, tau, torqueOn }

  const rest = () => {
    state.current = { t: 0, thA: 0, wA: 0, thB: 0, wB: 0, lastI: live.current.I, lastIref: live.current.Iref }
    hist.current = { t: [], a: [], b: [] }
  }
  useOnRestart(sim, rest)

  useSimLoop(
    (dt) => {
      const s = state.current
      const { I, Iref, tau, torqueOn } = live.current
      // Weights slid along a spinning rod: nothing outside twists it, so L = Iω is conserved.
      if (I !== s.lastI) {
        s.wB *= s.lastI / I
        s.lastI = I
      }
      if (Iref !== s.lastIref) {
        s.wA *= s.lastIref / Iref
        s.lastIref = Iref
      }
      if (torqueOn) {
        s.wA += (tau / Iref) * dt
        s.wB += (tau / I) * dt
      }
      s.thA += s.wA * dt
      s.thB += s.wB * dt
      s.t += dt
      if (Math.max(Math.abs(s.wA), Math.abs(s.wB)) > W_MAX) {
        s.wA = s.wB = 0
        hist.current = { t: [], a: [], b: [] }
      }
    },
    () => {
      const s = state.current
      const H_ = hist.current
      if (!H_.t.length || H_.t[H_.t.length - 1] !== s.t) {
        H_.t.push(s.t)
        H_.a.push(s.wA)
        H_.b.push(s.wB)
        while (H_.t[0] < s.t - WINDOW) (H_.t.shift(), H_.a.shift(), H_.b.shift())
      }
      setFrame((f) => (f + 1) % 1e6)
    },
    { running: sim.playing },
  )

  const s = state.current
  const centers = [
    { cx: W * 0.26, th: s.thA, w: s.wA, rr: R_REF, label: `Reference: weights fixed at ${R_REF} m` },
    { cx: W * 0.74, th: s.thB, w: s.wB, rr: r, label: `Yours: weights at ${fmt(r, 2)} m (drag them)` },
  ]
  const cy = H / 2 + 4

  const onDrag = (e: React.PointerEvent) => {
    const svg = svgRef.current!
    const pt = svg.createSVGPoint()
    pt.x = e.clientX
    pt.y = e.clientY
    const p = pt.matrixTransform(svg.getScreenCTM()!.inverse())
    const d = Math.hypot(p.x - centers[1].cx, p.y - cy) / SCALE
    sim.set('r', Math.round(clamp(d, 0.1, 0.95) * 100) / 100)
  }

  const tStart = Math.max(0, s.t - WINDOW)
  const wTop = Math.max(5, ...hist.current.a, ...hist.current.b) * 1.1

  const tour: TourStep[] = [
    {
      text: 'Both rods get the same steady torque. Weights at the same radius: identical spin-up, identical lines on the plot.',
      focus: 'r',
      set: { r: R_REF },
      onEnter: () => {
        setTorqueOn(true)
        rest()
      },
    },
    {
      text: 'Slide your weights out to 0.6 m while it spins. Two things happen at once: it slows immediately, and its line gets shallower.',
      focus: 'r',
      term: 'r',
      set: { r: 0.6 },
    },
    {
      text: 'The slope of each line is $\\alpha = \\tau / I$. Radius enters squared, $I = \\sum m r^2$, so doubling $r$ roughly quarters the slope.',
      term: 'al',
    },
    {
      text: 'Switch the torque off and slide the weights in and out: with no torque, $L = I\\omega$ stays fixed, so $\\omega$ jumps up and down like a figure skater.',
      term: 'L',
      onEnter: () => setTorqueOn(false),
    },
  ]

  return (
    <SimLayout
      meta={{ ...meta, tagline: 'Same torque, same mass, different spin-up. Where the mass sits matters more than how much there is.' }}
      tabs={tabs}
      sim={sim}
      timed={{ live: 'Live: drag the orange weights while it spins.', setup: 'Set up: place the weights, then press Play.' }}
      onReset={() => setTorqueOn(true)}
      equation={
        <EquationCard
          tex={String.raw`\term{tau}{\tau} = \term{I}{I}\,\term{al}{\alpha},\qquad \term{I}{I} = I_{\text{rod}} + \sum \term{m}{m}\,\term{r}{r^{2}},\qquad \term{L}{L} = \term{I}{I}\,\omega`}
          live={String.raw`\term{I}{I} = ${fmt(I_ROD, 3)} + 2(\term{m}{${fmt(m, 2)}})(\term{r}{${fmt(r, 2)}})^{2} = \term{I}{${fmt(I, 3)}},\quad \term{al}{\alpha} = \frac{\term{tau}{${fmt(torqueOn ? tau : 0, 2)}}}{\term{I}{${fmt(I, 3)}}} = \term{al}{${fmt(torqueOn ? tau / I : 0, 2)}}`}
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
                  {mine && <line x1={c.cx} y1={cy} x2={c.cx + wx} y2={cy + wy} stroke={C.r} strokeWidth={3} strokeLinecap="round" />}
                  {[1, -1].map((sgn) => (
                    <circle
                      key={sgn}
                      cx={c.cx + sgn * wx}
                      cy={cy + sgn * wy}
                      r={mine ? wr + 4 : wr}
                      fill={C.m}
                      opacity={mine ? 1 : 0.55}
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
                              sim.userEdited()
                            }
                          : undefined
                      }
                    />
                  ))}
                  <circle cx={c.cx} cy={cy} r={7} fill="var(--bg-elev)" stroke="var(--fg-3)" strokeWidth={2} />
                  {torqueOn && tau > 0 && (
                    <path d={`M${c.cx + 26},${cy} A26,26 0 1,1 ${c.cx},${cy - 26}`} fill="none" stroke={C.tau} strokeWidth={3} />
                  )}
                  <text x={c.cx} y={22} textAnchor="middle" className="stage-label" fill={mine ? C.r : undefined}>
                    {c.label}
                  </text>
                  <text x={c.cx} y={H - 8} textAnchor="middle" className="stage-label">
                    ω = {fmt(c.w, 2)} rad/s
                  </text>
                </g>
              )
            })}
          </svg>
          <Plot
            height={170}
            xDomain={[tStart, Math.max(WINDOW, s.t)]}
            yDomain={[0, wTop]}
            series={[
              { x: hist.current.t, y: hist.current.a, color: 'var(--fg-3)', width: 2, dash: [5, 4] },
              { x: hist.current.t, y: hist.current.b, color: C.r, width: 2.6 },
            ]}
            xLabel="t (s)"
            yLabel="ω (rad/s)"
            ariaLabel="Angular velocity of both rods over time; slope is angular acceleration"
          />
        </div>
      }
      readouts={
        <>
          <Readout label="Your inertia" symbol="I" value={`${fmt(I, 3)} kg·m²`} color={C.I} />
          <Readout label="Your angular accel." symbol="\alpha" value={`${fmt(torqueOn ? tau / I : 0, 2)} rad/s²`} color={C.al} />
          <Readout label="Your angular momentum" symbol="L" value={`${fmt(I * s.wB, 2)} kg·m²/s`} color={C.L} />
          <Readout label="Reference spins up faster by" value={`${fmt(I / Iref, 2)}×`} color={C.r} />
        </>
      }
      extraControls={<Toggle label="Torque on" checked={torqueOn} onChange={setTorqueOn} color={C.tau} />}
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
            The weights contribute m r², so doubling r makes their part 4× bigger. The rod’s own inertia stays put, which is
            why it comes out a little under 4× here ({fmt(inertia(m, 0.6) / inertia(m, 0.3), 2)}×): compare the slopes.
          </>
        ),
        onReveal: async () => {
          setTorqueOn(true)
          sim.set('r', 0.6)
          rest()
          await new Promise((res) => setTimeout(res, 3000))
        },
        onReset: () => {
          sim.set('r', 0.6)
          rest()
        },
      }}
    />
  )
}
