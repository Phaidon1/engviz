import { useMemo, useRef, useState } from 'react'
import { Toggle } from '../../kit/controls'
import { EquationCard } from '../../kit/EquationCard'
import { Plot } from '../../kit/Plot'
import { Readout } from '../../kit/Readout'
import { useSim } from '../../kit/sim'
import { SimLayout } from '../../kit/SimLayout'
import type { TourStep } from '../../kit/Tour'
import { useSimLoop } from '../../lib/hooks'
import { simulateDroneStep, stepMetrics } from '../../lib/math/systems'
import { clamp, fmt } from '../../lib/math/util'
import type { SubSimProps } from '../ModuleShell'

const C = { kp: 'var(--term-1)', ki: 'var(--term-3)', kd: 'var(--term-2)', u: 'var(--term-5)', r: 'var(--term-4)', x: 'var(--term-6)' }
const G = 9.81
const DRAG = 0.5
const T_END = 10
const H = 340
const W = 260
const GROUND = H - 34
const PX_PER_M = (H - 80) / 1.6

export function Pid({ meta, tabs }: SubSimProps) {
  const sim = useSim<'kp' | 'ki' | 'kd' | 'm'>(
    [
      { id: 'kp', label: 'Proportional', symbol: 'K_p', min: 0, max: 60, step: 0.5, default: 20, color: C.kp },
      { id: 'ki', label: 'Integral', symbol: 'K_i', min: 0, max: 40, step: 0.5, default: 10, color: C.ki },
      { id: 'kd', label: 'Derivative', symbol: 'K_d', min: 0, max: 20, step: 0.1, default: 6, color: C.kd },
      { id: 'm', label: 'Drone mass', symbol: 'm', min: 0.5, max: 3, step: 0.1, default: 1, unit: 'kg', advanced: true },
    ],
    { u: { color: C.u }, r: { color: C.r }, x: { color: C.x } },
  )
  const { kp, ki, kd, m } = sim.values
  const [setpoint, setSetpoint] = useState(1)
  const [saturate, setSaturate] = useState(true)
  const replay = useRef(0)
  const [, setFrame] = useState(0)
  const svgRef = useRef<SVGSVGElement>(null)
  const drag = useRef(false)

  const params = { m, g: G, c: DRAG, uMax: 2.5 * m * G }
  const run = useMemo(
    () => simulateDroneStep({ kp, ki, kd }, params, setpoint, T_END, 0.005, saturate),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [kp, ki, kd, m, setpoint, saturate],
  )
  const met = useMemo(() => stepMetrics(run.t, run.x, setpoint), [run, setpoint])

  useSimLoop(
    (dt) => {
      replay.current += dt
      if (replay.current > T_END + 1) replay.current = 0
    },
    () => setFrame((f) => (f + 1) % 1e6),
  )
  const tNow = Math.min(replay.current, T_END)
  const idx = Math.min(run.t.length - 1, Math.round((tNow / T_END) * (run.t.length - 1)))
  const xNow = run.x[idx]
  const uNow = run.u[idx]

  // Downsample for the plot
  const step = Math.ceil(run.t.length / 600)
  const pt: number[] = []
  const px: number[] = []
  for (let i = 0; i < run.t.length; i += step) (pt.push(run.t[i]), px.push(run.x[i]))

  const yOf = (alt: number) => GROUND - alt * PX_PER_M
  const droneY = yOf(clamp(xNow, -0.1, 1.75))
  const thrustLen = clamp((uNow / (m * G)) * 26, 0, 70)

  const onDrag = (e: React.PointerEvent) => {
    const svg = svgRef.current!
    const p0 = svg.createSVGPoint()
    p0.x = e.clientX
    p0.y = e.clientY
    const p = p0.matrixTransform(svg.getScreenCTM()!.inverse())
    setSetpoint(Math.round(clamp((GROUND - p.y) / PX_PER_M, 0.2, 1.5) * 20) / 20)
    replay.current = 0
  }

  const settle = Number.isFinite(met.settlingTime) ? `${fmt(met.settlingTime, 2)} s` : 'never'
  const tour: TourStep[] = [
    {
      text: 'P only: thrust is proportional to the error. It bounces, then hangs below the target: some error must remain to hold the drone up.',
      focus: 'kp',
      set: { kp: 20, ki: 0, kd: 0 },
      onEnter: () => (replay.current = 0),
    },
    {
      text: 'Add derivative: it opposes vertical speed like a shock absorber, so the bounce dies away.',
      focus: 'kd',
      set: { kd: 6 },
      onEnter: () => (replay.current = 0),
    },
    {
      text: 'The droop is still there: $e_{ss} = mg/K_p$. Raising $K_p$ shrinks it but never removes it.',
      focus: 'kp',
      set: { kp: 45 },
      onEnter: () => (replay.current = 0),
    },
    {
      text: 'Integral adds up leftover error until the thrust exactly cancels gravity. Droop gone, at the price of some overshoot.',
      focus: 'ki',
      set: { kp: 20, ki: 15 },
      onEnter: () => (replay.current = 0),
    },
    { text: 'Your turn: get under 10% overshoot and settle within 3 s. Drag the pink target to change the step.', term: 'r', onEnter: () => (replay.current = 0) },
  ]

  return (
    <SimLayout
      meta={{ ...meta, tagline: 'Three gains between wobbling, drooping and holding steady. Tune a hovering drone.' }}
      tabs={tabs}
      sim={sim}
      onReset={() => {
        setSetpoint(1)
        setSaturate(true)
        replay.current = 0
      }}
      equation={
        <EquationCard
          tex={String.raw`\term{u}{u(t)} = \term{kp}{K_p}\,e(t) + \term{ki}{K_i}\!\int_0^t e\,d\tau + \term{kd}{K_d}\,\frac{de}{dt}`}
          live={String.raw`e = \term{r}{r} - \term{x}{x},\qquad m\ddot{\term{x}{x}} = \term{u}{u} - mg - c\dot{\term{x}{x}},\qquad \term{u}{u} \in [0,\ 2.5\,mg]`}
          caption={<span className="muted">The derivative acts on the measured height, so a step in the target doesn’t kick the thrust.</span>}
        />
      }
      stage={
        <div className="pid-stage">
          <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} className="stage-svg" role="img" aria-label={`Drone at ${fmt(xNow, 2)} m, target ${fmt(setpoint, 2)} m`}>
            <line x1={20} x2={W - 20} y1={GROUND + 1} y2={GROUND + 1} stroke="var(--fill-2)" strokeWidth={2} />
            {[0, 0.5, 1, 1.5].map((h) => (
              <text key={h} x={14} y={yOf(h) + 4} className="stage-tick">
                {h} m
              </text>
            ))}
            {/* setpoint, draggable */}
            <g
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
            >
              <rect x={40} y={yOf(setpoint) - 14} width={W - 50} height={28} fill="transparent" />
              <line x1={50} x2={W - 16} y1={yOf(setpoint)} y2={yOf(setpoint)} stroke={C.r} strokeWidth={2} strokeDasharray="6 5" />
              <circle cx={W - 16} cy={yOf(setpoint)} r={8} fill={C.r} />
            </g>
            {/* drone */}
            <g transform={`translate(${W / 2 + 10}, ${droneY})`}>
              {thrustLen > 1 && (
                <g stroke={C.u} fill={C.u}>
                  <line x1={0} y1={-16} x2={0} y2={-16 - thrustLen} strokeWidth={3} strokeLinecap="round" />
                  <path d={`M0,${-20 - thrustLen} l-6,8 h12 z`} />
                </g>
              )}
              <rect x={-34} y={-8} width={68} height={12} rx={6} fill={C.x} />
              {[-1, 1].map((s) => (
                <g key={s}>
                  <line x1={s * 30} y1={-8} x2={s * 30} y2={-16} stroke="var(--fg-3)" strokeWidth={2} />
                  <ellipse cx={s * 30} cy={-17} rx={18 * (0.4 + 0.6 * Math.abs(Math.sin(replay.current * 40 + s)))} ry={2.5} fill="var(--fg-3)" opacity={0.6} />
                </g>
              ))}
            </g>
            <text x={W / 2 + 10} y={H - 10} textAnchor="middle" className="stage-label">
              t = {fmt(tNow, 1)} s
            </text>
          </svg>
          <div className="pid-plot">
            <Plot
              height={300}
              xDomain={[0, T_END]}
              yDomain={[0, Math.max(1.6, setpoint * 1.7)]}
              series={[{ x: pt, y: px, color: C.x, width: 2.5 }]}
              hLines={[
                { y: setpoint, color: C.r, dash: [6, 5] },
                { y: setpoint * 1.02, color: 'var(--fill-2)', dash: [2, 3] },
                { y: setpoint * 0.98, color: 'var(--fill-2)', dash: [2, 3] },
              ]}
              vLines={[
                { x: tNow, color: 'var(--fg-3)', dash: [1, 0] },
                ...(Number.isFinite(met.settlingTime) ? [{ x: met.settlingTime, color: C.ki, dash: [4, 4] }] : []),
              ]}
              points={met.overshoot > 0.002 ? [{ x: met.peakTime, y: setpoint * (1 + met.overshoot), color: C.kd, r: 5 }] : []}
              xLabel="t (s)"
              yLabel="height (m)"
              ariaLabel="Step response"
            />
          </div>
        </div>
      }
      readouts={
        <>
          <Readout label="Overshoot" value={`${fmt(100 * met.overshoot, 1)} %`} color={met.overshoot <= 0.1 ? 'var(--good)' : C.kd} />
          <Readout label="Settling (2%)" value={settle} color={Number.isFinite(met.settlingTime) && met.settlingTime <= 3 ? 'var(--good)' : C.ki} />
          <Readout label="Steady-state error" symbol="e_{ss}" value={`${fmt(100 * met.steadyStateError, 1)} cm`} color={C.kp} />
          <Readout label="Rise time" value={Number.isFinite(met.riseTime) ? `${fmt(met.riseTime, 2)} s` : '—'} />
        </>
      }
      extraAdvanced={<Toggle label="Thrust limits (0 to 2.5 mg)" checked={saturate} onChange={setSaturate} color={C.u} />}
      tour={tour}
      predict={{
        question: 'With only proportional control (Ki = Kd = 0), where does the drone end up?',
        options: [
          { id: 'below', label: 'Below the target' },
          { id: 'on', label: 'Right on it' },
          { id: 'above', label: 'Above the target' },
          { id: 'ground', label: 'Back on the ground' },
        ],
        answer: 'below',
        explanation: (
          <>
            With zero error there would be zero thrust, and gravity would win. It ends up oscillating about the height where K<sub>p</sub>·e just
            balances mg, so e = mg/K<sub>p</sub> ≈ {fmt((m * G) / 20, 2)} m low at K<sub>p</sub> = 20.
          </>
        ),
        onReveal: async () => {
          sim.set('kp', 20)
          sim.set('ki', 0)
          sim.set('kd', 0)
          setSetpoint(1)
          replay.current = 0
          await new Promise((r) => setTimeout(r, 4500))
        },
        onReset: () => sim.reset(),
      }}
    />
  )
}
