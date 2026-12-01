import { useRef, useState } from 'react'
import { Toggle } from '../../kit/controls'
import { EquationCard } from '../../kit/EquationCard'
import { Readout } from '../../kit/Readout'
import { Tex } from '../../kit/Tex'
import { useSim } from '../../kit/sim'
import { SimLayout } from '../../kit/SimLayout'
import type { TourStep } from '../../kit/Tour'
import { pulseTrainCoefficient, sinc } from '../../lib/math/fourier'
import { clamp, fmt } from '../../lib/math/util'
import type { SubSimProps } from '../ModuleShell'

const C = { T: 'var(--term-2)', c: 'var(--term-3)', X: 'var(--term-1)', tau: 'var(--term-5)' }
const W = 800
const TOP_H = 170
const SPEC_TOP = 210
const SPEC_H = 220
const H = SPEC_TOP + SPEC_H + 30
const T_RANGE = 12 // time axis ±
const F_RANGE = 3 // frequency axis ±

export function SeriesToTransform({ meta, tabs }: SubSimProps) {
  const sim = useSim<'T' | 'tau'>(
    [
      { id: 'T', label: 'Period', symbol: 'T', min: 1.2, max: 40, step: 0.05, log: true, default: 3, unit: 's', color: C.T },
      { id: 'tau', label: 'Pulse width', symbol: '\\tau', min: 0.4, max: 2, step: 0.05, default: 1, unit: 's', color: C.tau, advanced: true },
    ],
    { c: { color: C.c }, X: { color: C.X } },
  )
  const { T, tau } = sim.values
  const [scaled, setScaled] = useState(true)
  const svgRef = useRef<SVGSVGElement>(null)
  const dragging = useRef(false)

  const tx = (t: number) => 20 + ((t + T_RANGE) / (2 * T_RANGE)) * (W - 40)
  const ty = (v: number) => TOP_H - 20 - v * (TOP_H - 50)
  const fx = (f: number) => 20 + ((f + F_RANGE) / (2 * F_RANGE)) * (W - 40)
  const yMax = scaled ? tau * 1.1 : Math.max(0.25, (tau / T) * 1.1)
  const fy = (v: number) => SPEC_TOP + SPEC_H * 0.75 - (v / yMax) * SPEC_H * 0.7

  // Pulse train
  let pulse = `M${tx(-T_RANGE)},${ty(0)}`
  for (let k = Math.ceil((-T_RANGE - tau / 2) / T); k * T - tau / 2 < T_RANGE; k++) {
    const a = clamp(k * T - tau / 2, -T_RANGE, T_RANGE)
    const b = clamp(k * T + tau / 2, -T_RANGE, T_RANGE)
    pulse += ` L${tx(a)},${ty(0)} L${tx(a)},${ty(1)} L${tx(b)},${ty(1)} L${tx(b)},${ty(0)}`
  }
  pulse += ` L${tx(T_RANGE)},${ty(0)}`

  // Envelope τ·sinc(fτ) (or divided by T when unscaled)
  let env = ''
  for (let i = 0; i <= 600; i++) {
    const f = -F_RANGE + (2 * F_RANGE * i) / 600
    const v = (tau * sinc(f * tau)) / (scaled ? 1 : T)
    env += `${i ? 'L' : 'M'}${fx(f).toFixed(1)},${fy(v).toFixed(1)}`
  }
  const nMax = Math.floor(F_RANGE * T)
  const stems: { f: number; v: number }[] = []
  for (let n = -nMax; n <= nMax; n++) {
    const c = pulseTrainCoefficient(n, tau, T)
    stems.push({ f: n / T, v: scaled ? T * c : c })
  }

  const onDrag = (e: React.PointerEvent) => {
    const svg = svgRef.current!
    const pt = svg.createSVGPoint()
    pt.x = e.clientX
    pt.y = e.clientY
    const s = pt.matrixTransform(svg.getScreenCTM()!.inverse())
    const t = ((s.x - 20) / (W - 40)) * 2 * T_RANGE - T_RANGE
    sim.set('T', clamp(t, 1.2, 40))
  }

  const tour: TourStep[] = [
    { text: 'A pulse repeated every $T$ seconds has a spectrum of lines spaced $1/T$ apart.', focus: 'T', set: { T: 2 }, onEnter: () => setScaled(true) },
    { text: 'Stretch the period: the pulses spread out and the lines crowd together.', focus: 'T', set: { T: 6 } },
    {
      text: 'As $T \\to \\infty$ only one pulse is left and the lines merge into a smooth curve. That curve is the Fourier transform.',
      focus: 'T',
      term: 'X',
      set: { T: 40 },
    },
    {
      text: 'Without the factor $T$ every line shrinks to zero. That is why the transform is defined from $T\\,c_n$.',
      term: 'c',
      onEnter: () => setScaled(false),
    },
  ]

  return (
    <SimLayout
      meta={{ ...meta, tagline: 'Stretch the period to infinity and the Fourier series becomes the Fourier transform.' }}
      tabs={tabs}
      sim={sim}
      onReset={() => setScaled(true)}
      equation={
        <EquationCard
          tex={String.raw`\term{T}{T}\,\term{c}{c_n} = \int_{-\term{T}{T}/2}^{\term{T}{T}/2} f(t)\,e^{-2\pi i\, n t/\term{T}{T}}\,dt`}
          live={String.raw`\xrightarrow{\;\term{T}{T}\to\infty\;}\quad \term{X}{X(f)} = \int_{-\infty}^{\infty} f(t)\,e^{-2\pi i f t}\,dt`}
          caption={
            <>
              <Tex>{String.raw`\Delta f = 1/\term{T}{T} = ${fmt(1 / T, 3)}\ \text{Hz}`}</Tex>
              <span className="eq-sep" />
              <Tex>{String.raw`\term{X}{X(f)} = \term{tau}{\tau}\,\mathrm{sinc}(f\term{tau}{\tau})`}</Tex>
            </>
          }
        />
      }
      stage={
        <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} className="stage-svg" role="img" aria-label="Pulse train and its line spectrum">
          <text x={20} y={18} className="stage-label">
            Time: one pulse every T seconds (drag the orange pulse)
          </text>
          <line x1={20} x2={W - 20} y1={ty(0)} y2={ty(0)} stroke="var(--fill-2)" />
          <path d={pulse} fill="none" stroke={C.tau} strokeWidth={2.2} strokeLinejoin="round" />
          {T < T_RANGE && (
            <g
              className="draggable"
              onPointerDown={(e) => {
                ;(e.currentTarget as Element).setPointerCapture(e.pointerId)
                dragging.current = true
                sim.setActiveTerm('T')
              }}
              onPointerMove={(e) => dragging.current && onDrag(e)}
              onPointerUp={() => {
                dragging.current = false
                sim.setActiveTerm(null)
              }}
            >
              <rect x={tx(T - tau / 2) - 10} y={ty(1) - 10} width={tx(T + tau / 2) - tx(T - tau / 2) + 20} height={ty(0) - ty(1) + 20} fill="transparent" />
              <rect x={tx(T - tau / 2)} y={ty(1)} width={tx(T + tau / 2) - tx(T - tau / 2)} height={ty(0) - ty(1)} rx={3} fill={C.T} opacity={0.35} />
              <path d={`M${tx(T - tau / 2)},${ty(0)} V${ty(1)} H${tx(T + tau / 2)} V${ty(0)}`} fill="none" stroke={C.T} strokeWidth={2.6} />
            </g>
          )}
          <line x1={tx(0)} x2={tx(Math.min(T, T_RANGE))} y1={ty(0) + 14} y2={ty(0) + 14} stroke={C.T} strokeWidth={2} />
          <text x={(tx(0) + tx(Math.min(T, T_RANGE))) / 2} y={ty(0) + 30} textAnchor="middle" className="stage-label" fill={C.T}>
            T = {fmt(T, 1)} s
          </text>

          <text x={20} y={SPEC_TOP - 6} className="stage-label">
            Frequency: {scaled ? 'T·cₙ' : 'cₙ'} at f = n/T
          </text>
          <line x1={20} x2={W - 20} y1={fy(0)} y2={fy(0)} stroke="var(--fill-2)" />
          <line x1={fx(0)} x2={fx(0)} y1={SPEC_TOP + 4} y2={SPEC_TOP + SPEC_H} stroke="var(--fill-2)" />
          <path d={env} fill="none" stroke={C.X} strokeWidth={2} strokeDasharray="5 5" opacity={0.8} />
          {stems.map((s, i) => (
            <g key={i}>
              <line x1={fx(s.f)} x2={fx(s.f)} y1={fy(0)} y2={fy(s.v)} stroke={C.c} strokeWidth={stems.length > 120 ? 1.2 : 2.2} />
              {stems.length <= 120 && <circle cx={fx(s.f)} cy={fy(s.v)} r={3.2} fill={C.c} />}
            </g>
          ))}
          {[-2, -1, 1, 2].map((f) => (
            <text key={f} x={fx(f)} y={SPEC_TOP + SPEC_H + 18} textAnchor="middle" className="stage-tick">
              {f} Hz
            </text>
          ))}
        </svg>
      }
      readouts={
        <>
          <Readout label="Line spacing" symbol="1/T" value={`${fmt(1 / T, 3)} Hz`} color={C.T} />
          <Readout label="Lines in view" value={String(stems.length)} color={C.c} />
          <Readout label="First zero" symbol="1/\tau" value={`${fmt(1 / tau, 2)} Hz`} color={C.tau} />
        </>
      }
      extraControls={<Toggle label="Scale lines by T" checked={scaled} onChange={setScaled} color={C.c} />}
      tour={tour}
      predict={{
        question: 'You double the period $T$. What happens to the spacing between spectral lines?',
        options: [
          { id: 'double', label: 'It doubles' },
          { id: 'same', label: 'No change' },
          { id: 'half', label: 'It halves' },
          { id: 'quarter', label: 'It quarters' },
        ],
        answer: 'half',
        explanation: <>The lines sit at multiples of the fundamental 1/T, so doubling T halves the spacing. The envelope, set by the pulse width, does not move.</>,
        onReveal: async () => {
          sim.set('T', 3)
          setScaled(true)
          await new Promise((r) => setTimeout(r, 500))
          await sim.animateTo('T', 6, { duration: 1.4 })
          await new Promise((r) => setTimeout(r, 400))
        },
        onReset: () => sim.set('T', 3),
      }}
    />
  )
}
