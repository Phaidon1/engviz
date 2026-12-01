import { useRef, useState } from 'react'
import { arrow, CanvasBox, localPoint, setFont, useCanvas } from '../../kit/Canvas'
import { Segmented } from '../../kit/controls'
import { EquationCard } from '../../kit/EquationCard'
import { Readout } from '../../kit/Readout'
import { useOnRestart, useSim } from '../../kit/sim'
import { SimLayout } from '../../kit/SimLayout'
import type { TourStep } from '../../kit/Tour'
import { useSimLoop } from '../../lib/hooks'
import { magnitude, phase, resonantFrequency, seriesImpedance } from '../../lib/math/systems'
import { clamp, fmt } from '../../lib/math/util'
import type { SubSimProps } from '../ModuleShell'

const C = { V: 'var(--term-1)', I: 'var(--term-2)', R: 'var(--term-3)', X: 'var(--term-5)', phi: 'var(--term-4)', f: 'var(--term-6)' }
const VM = 10 // source amplitude, V
const DISPLAY_HZ = 0.25 // phasors are slowed to this many turns per second so you can follow them

type Circuit = 'R' | 'L' | 'C' | 'RLC'

export function Phasors({ meta, tabs }: SubSimProps) {
  const sim = useSim<'f' | 'R' | 'L' | 'C'>(
    [
      { id: 'f', label: 'Frequency', symbol: 'f', min: 10, max: 10000, step: 1, log: true, default: 159, unit: 'Hz', color: C.f, format: (v) => (v >= 1000 ? `${fmt(v / 1000, 2)} k` : fmt(v, 0)) },
      { id: 'R', label: 'Resistance', symbol: 'R', min: 1, max: 200, step: 1, default: 50, unit: 'Ω', color: C.R },
      { id: 'L', label: 'Inductance', symbol: 'L', min: 1, max: 200, step: 1, default: 50, unit: 'mH', color: C.X },
      { id: 'C', label: 'Capacitance', symbol: 'C', min: 1, max: 100, step: 0.5, default: 10, unit: 'µF', color: C.X },
    ],
    { V: { color: C.V }, I: { color: C.I }, X: { color: C.X }, phi: { color: C.phi }, Z: { color: 'var(--fg)' } },
  )
  const { f, R, L, C: Cuf } = sim.values
  const [circuit, setCircuit] = useState<Circuit>('RLC')
  const w = 2 * Math.PI * f
  const Lh = L / 1000
  const Cf = Cuf * 1e-6
  const Z = seriesImpedance(
    circuit === 'L' || circuit === 'C' ? 0 : R,
    circuit === 'L' || circuit === 'RLC' ? Lh : 0,
    circuit === 'C' || circuit === 'RLC' ? Cf : Infinity,
    w,
  )
  const Zmag = magnitude(Z)
  const phi = phase(Z) // voltage leads current by φ
  const Iamp = VM / Zmag
  const f0 = resonantFrequency(Lh, Cf)
  const XL = w * Lh
  const XC = 1 / (w * Cf)

  const th = useRef(0)
  const cv = useCanvas((wd) => Math.max(400, Math.min(470, wd * 0.58)))
  const dragR = useRef(false)
  const triBox = useRef({ x0: 0, y0: 0, s: 1 })
  const live = useRef({ phi, Iamp })
  live.current = { phi, Iamp }

  useSimLoop(
    (dt) => {
      th.current += 2 * Math.PI * DISPLAY_HZ * dt
    },
    () =>
      cv.paint((ctx, W, H, col) => {
        const { phi, Iamp } = live.current
        const topH = H * 0.6
        const r = Math.min(topH / 2 - 18, W * 0.2)
        const cx = r + 24
        const cy = topH / 2
        const a = th.current
        const iScale = clamp(Iamp / (VM / 50), 0.08, 1.15) // relative to 50 Ω
        // axes + circle
        ctx.strokeStyle = col('var(--fill-2)')
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.arc(cx, cy, r, 0, 2 * Math.PI)
        ctx.moveTo(cx - r - 8, cy)
        ctx.lineTo(cx + r + 8, cy)
        ctx.moveTo(cx, cy - r - 8)
        ctx.lineTo(cx, cy + r + 8)
        ctx.stroke()
        // phasors (counter-clockwise; canvas y is down)
        const vx = cx + r * Math.cos(a)
        const vy = cy - r * Math.sin(a)
        const ix = cx + r * iScale * Math.cos(a - phi)
        const iy = cy - r * iScale * Math.sin(a - phi)
        // phase arc
        if (Math.abs(phi) > 0.02) {
          ctx.strokeStyle = col(C.phi)
          ctx.lineWidth = 2
          ctx.beginPath()
          ctx.arc(cx, cy, r * 0.28, -a, -(a - phi), phi < 0)
          ctx.stroke()
        }
        // I underneath and thicker, V on top and thinner, so both stay visible when in phase
        ctx.lineWidth = 6
        ctx.strokeStyle = col(C.I)
        arrow(ctx, cx, cy, ix, iy, 13)
        ctx.lineWidth = 2.5
        ctx.strokeStyle = col(C.V)
        arrow(ctx, cx, cy, vx, vy, 10)
        // projections to waveforms
        const wx0 = cx + r + 40
        const wx1 = W - 16
        ctx.setLineDash([3, 4])
        ctx.lineWidth = 1
        ctx.strokeStyle = col(C.V)
        ctx.beginPath()
        ctx.moveTo(vx, vy)
        ctx.lineTo(wx0, vy)
        ctx.stroke()
        ctx.strokeStyle = col(C.I)
        ctx.beginPath()
        ctx.moveTo(ix, iy)
        ctx.lineTo(wx0, iy)
        ctx.stroke()
        ctx.setLineDash([])
        // waveforms: newest sample at the left edge, older to the right
        const span = wx1 - wx0
        const samples = 2 // cycles visible
        ctx.strokeStyle = col('var(--fill-2)')
        ctx.beginPath()
        ctx.moveTo(wx0, cy)
        ctx.lineTo(wx1, cy)
        ctx.stroke()
        for (const [amp, off, c, lw] of [
          [iScale, phi, C.I, 5],
          [1, 0, C.V, 2.2],
        ] as const) {
          ctx.strokeStyle = col(c)
          ctx.lineWidth = lw
          ctx.beginPath()
          for (let i = 0; i <= 200; i++) {
            const x = wx0 + (span * i) / 200
            const ang = a - off - (2 * Math.PI * samples * i) / 200
            const y = cy - r * amp * Math.sin(ang)
            i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)
          }
          ctx.stroke()
        }
        setFont(ctx, 12)
        ctx.fillStyle = col(C.V)
        ctx.fillText('v(t)', wx1 - 34, 18)
        ctx.fillStyle = col(C.I)
        ctx.fillText('i(t)', wx1 - 34, 34)
        ctx.fillStyle = col('var(--fg-3)')
        ctx.fillText(`slowed to ${DISPLAY_HZ} turns/s`, 14, 18)

        // impedance triangle
        const by = topH + 20
        const bh = H - by - 22
        const Rv = Z.re
        const Xv = Z.im
        const s = Math.min((W * 0.42) / Math.max(Rv, 1e-9), bh / Math.max(Math.abs(Xv), 1e-9), 1e9)
        const sc = Number.isFinite(s) ? s : 1
        const x0 = 40
        const y0 = Xv >= 0 ? by + bh : by
        triBox.current = { x0, y0, s: sc }
        const pR = { x: x0 + Rv * sc, y: y0 }
        const pZ = { x: pR.x, y: y0 - Xv * sc }
        ctx.lineWidth = 3
        ctx.strokeStyle = col(C.R)
        ctx.beginPath()
        ctx.moveTo(x0, y0)
        ctx.lineTo(pR.x, pR.y)
        ctx.stroke()
        ctx.strokeStyle = col(C.X)
        ctx.beginPath()
        ctx.moveTo(pR.x, pR.y)
        ctx.lineTo(pZ.x, pZ.y)
        ctx.stroke()
        ctx.strokeStyle = col('var(--fg)')
        ctx.beginPath()
        ctx.moveTo(x0, y0)
        ctx.lineTo(pZ.x, pZ.y)
        ctx.stroke()
        if (Rv > 0 && circuit !== 'L' && circuit !== 'C') {
          ctx.fillStyle = col(C.R)
          ctx.beginPath()
          ctx.arc(pR.x, pR.y, 7, 0, 2 * Math.PI)
          ctx.fill()
        }
        setFont(ctx, 13, 500)
        ctx.fillStyle = col(C.R)
        ctx.fillText(`R = ${fmt(Rv, 0)} Ω`, x0 + 4, Xv >= 0 ? y0 + 16 : y0 - 8)
        ctx.fillStyle = col(C.X)
        ctx.fillText(`X = ${fmt(Xv, 0)} Ω`, pR.x + 10, (pR.y + pZ.y) / 2 + 4)
        ctx.fillStyle = col('var(--fg)')
        ctx.fillText(`|Z| = ${fmt(Zmag, 0)} Ω`, W * 0.55, by + 18)
        ctx.fillStyle = col(C.phi)
        ctx.fillText(`φ = ${fmt((phi * 180) / Math.PI, 1)}°`, W * 0.55, by + 38)
        setFont(ctx, 12)
        ctx.fillStyle = col('var(--fg-3)')
        ctx.fillText('Impedance triangle', W * 0.55, by + 60)
      }),
    { running: sim.playing },
  )
  useOnRestart(sim, () => (th.current = 0))

  const onDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (circuit === 'L' || circuit === 'C') return
    const p = localPoint(e, e.currentTarget)
    const { x0, y0 } = triBox.current
    if (Math.abs(p.y - y0) < 24 && p.x > x0) {
      e.currentTarget.setPointerCapture(e.pointerId)
      dragR.current = true
      sim.setActiveTerm('R')
    }
  }
  const onMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragR.current) return
    const p = localPoint(e, e.currentTarget)
    const { x0, s } = triBox.current
    sim.set('R', Math.round(clamp((p.x - x0) / s, 1, 200)))
  }

  const hide = circuit === 'R' ? ['L', 'C'] : circuit === 'L' ? ['R', 'C'] : circuit === 'C' ? ['R', 'L'] : []
  const lagLead = Math.abs(phi) < 0.01 ? 'In phase' : phi > 0 ? `I lags V by ${fmt((phi * 180) / Math.PI, 0)}°` : `I leads V by ${fmt((-phi * 180) / Math.PI, 0)}°`

  const zTex =
    circuit === 'R'
      ? String.raw`Z = \term{R}{R}`
      : circuit === 'L'
        ? String.raw`Z = j\,\term{X}{\omega L}`
        : circuit === 'C'
          ? String.raw`Z = \frac{1}{j\,\term{X}{\omega C}} = -j\,\frac{1}{\term{X}{\omega C}}`
          : String.raw`Z = \term{R}{R} + j\Big(\term{X}{\omega L - \tfrac{1}{\omega C}}\Big)`

  const tour: TourStep[] = [
    {
      text: 'A resistor: current and voltage rise and fall together. The two arrows spin as one and $\\varphi = 0$.',
      term: 'R',
      set: { f: 159 },
      onEnter: () => setCircuit('R'),
    },
    {
      text: 'An inductor fights changes in current, so current lags voltage by a quarter turn: $90°$.',
      term: 'X',
      onEnter: () => setCircuit('L'),
    },
    {
      text: 'Raise the frequency and $X_L = \\omega L$ grows. Less current flows (shorter orange arrow), but the lag stays $90°$.',
      focus: 'f',
      set: { f: 2000 },
    },
    {
      text: 'In series RLC, $X_L$ and $X_C$ pull opposite ways. At resonance they cancel, the triangle goes flat, and current is back in phase.',
      focus: 'f',
      set: { f: 225 },
      onEnter: () => setCircuit('RLC'),
    },
  ]

  return (
    <SimLayout
      meta={{ ...meta, tagline: 'Rotating arrows turn calculus into geometry. Watch the phase between voltage and current.' }}
      tabs={tabs}
      sim={sim}
      hide={hide}
      timed={{ live: 'Live: change f, R, L or C and the phase responds instantly.', setup: 'Set up: choose the circuit, then press Play.' }}
      onReset={() => setCircuit('RLC')}
      equation={
        <EquationCard
          tex={String.raw`\term{V}{\tilde V} = \term{I}{\tilde I}\,Z,\qquad ${zTex},\qquad \term{phi}{\varphi} = \arg Z`}
          live={String.raw`|Z| = ${fmt(Zmag, 1)}\ \Omega,\quad \term{phi}{\varphi} = ${fmt((phi * 180) / Math.PI, 1)}^\circ,\quad |\term{I}{\tilde I}| = \frac{${VM}}{${fmt(Zmag, 1)}} = ${fmt(Iamp * 1000, 1)}\ \text{mA}`}
        />
      }
      stage={<CanvasBox c={cv} label={`Voltage and current phasors, ${lagLead}`} className="draggable-canvas" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={() => { dragR.current = false; sim.setActiveTerm(null) }} />}
      readouts={
        <>
          <Readout label="Phase" value={lagLead} color={C.phi} />
          <Readout label="Reactance" symbol="X" value={`${fmt(Z.im, 1)} Ω`} color={C.X} />
          {circuit === 'RLC' ? (
            <Readout label="Resonance" symbol="f_0" value={`${fmt(f0, 0)} Hz`} color={C.f} />
          ) : (
            <Readout label="Current" symbol="|I|" value={`${fmt(Iamp * 1000, 1)} mA`} color={C.I} />
          )}
          {circuit === 'RLC' && <Readout label="X_L vs X_C" value={`${fmt(XL, 0)} / ${fmt(XC, 0)} Ω`} color={C.X} />}
        </>
      }
      extraControls={
        <Segmented<Circuit>
          label="Circuit"
          value={circuit}
          onChange={setCircuit}
          options={[
            { id: 'R', label: 'R' },
            { id: 'L', label: 'L' },
            { id: 'C', label: 'C' },
            { id: 'RLC', label: 'RLC' },
          ]}
        />
      }
      tour={tour}
      predict={{
        question: 'In a capacitor driven by a sine wave, the current…',
        options: [
          { id: 'lead', label: 'Leads V by 90°' },
          { id: 'lag', label: 'Lags V by 90°' },
          { id: 'phase', label: 'Is in phase with V' },
          { id: 'lead45', label: 'Leads V by 45°' },
        ],
        answer: 'lead',
        explanation: (
          <>
            For a capacitor <em>i = C dv/dt</em>, and the derivative of a sine is a quarter-turn ahead. Current peaks
            while the voltage is still rising through zero.
          </>
        ),
        onReveal: async () => {
          setCircuit('C')
          sim.setActiveTerm('phi')
          await new Promise((r) => setTimeout(r, 3000))
        },
        onReset: () => {
          sim.setActiveTerm(null)
          setCircuit('RLC')
        },
      }}
    />
  )
}
