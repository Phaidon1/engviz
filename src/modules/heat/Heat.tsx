import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { CanvasBox, localPoint, setFont, useCanvas } from '../../kit/Canvas'
import { Segmented, Toggle } from '../../kit/controls'
import { EquationCard } from '../../kit/EquationCard'
import { Readout } from '../../kit/Readout'
import { useOnRestart, useSim } from '../../kit/sim'
import { SimLayout } from '../../kit/SimLayout'
import { Tex } from '../../kit/Tex'
import type { TourStep } from '../../kit/Tour'
import { useSimLoop } from '../../lib/hooks'
import { decayRate, heatCoefficients, heatSolution, type Ends } from '../../lib/math/heat'
import { clamp, fmt } from '../../lib/math/util'
import type { SubSimProps } from '../ModuleShell'

const C = { u: 'var(--term-2)', a: 'var(--term-1)', b: 'var(--term-3)', n: 'var(--term-5)' }
const N = 200 // samples
const MODES = 80
const SHOWN = 16 // bars in the mode panel

type Preset = 'spike' | 'step' | 'bumps' | 'drawn'

function presetProfile(p: Exclude<Preset, 'drawn'>) {
  return Float64Array.from({ length: N }, (_, j) => {
    const x = (j + 0.5) / N
    if (p === 'spike') return Math.exp(-(((x - 0.5) / 0.04) ** 2))
    if (p === 'step') return x > 0.2 && x < 0.55 ? 1 : 0
    return 0.9 * Math.exp(-(((x - 0.3) / 0.07) ** 2)) + 0.6 * Math.exp(-(((x - 0.72) / 0.03) ** 2))
  })
}

/** Cold (blue) → hot (orange) for the rod strip. */
function heatColour(v: number, dark: boolean) {
  const t = clamp(v, 0, 1)
  const cold = dark ? [40, 60, 90] : [220, 232, 245]
  const hot = [245, 99, 0]
  const c = cold.map((k, i) => Math.round(k + (hot[i] - k) * Math.pow(t, 0.8)))
  return `rgb(${c[0]},${c[1]},${c[2]})`
}

export function Heat({ meta, tabs }: SubSimProps) {
  const sim = useSim<'alpha' | 'speed'>(
    [
      { id: 'alpha', label: 'Diffusivity', symbol: '\\alpha', min: 0.001, max: 0.05, step: 0.001, log: true, default: 0.01, unit: '', color: C.a, format: (v) => v.toFixed(3) },
      { id: 'speed', label: 'Playback speed', min: 0.25, max: 4, step: 0.25, default: 1, advanced: true, format: (v) => `${v}×` },
    ],
    { u: { color: C.u }, b: { color: C.b }, n: { color: C.n } },
  )
  const { alpha } = sim.values
  const [preset, setPreset] = useState<Preset>('step')
  const [ends, setEnds] = useState<Ends>('fixed')
  const [u0, setU0] = useState(() => presetProfile('step'))
  const userProfile = useRef<Float64Array | null>(null)
  const t = useRef(0)
  const [, setFrame] = useState(0)
  const drawing = useRef<{ j: number; v: number } | null>(null)
  const cv = useCanvas((w) => (w < 560 ? 460 : Math.max(330, Math.min(400, w * 0.44))))

  const coeffs = useMemo(() => heatCoefficients(u0, MODES, ends), [u0, ends])
  useOnRestart(sim, () => (t.current = 0))

  useSimLoop(
    (dt) => {
      if (!drawing.current) t.current += dt * sim.values.speed
    },
    () => setFrame((f) => (f + 1) % 1e6),
    { running: sim.playing, dt: 1 / 120 },
  )

  const tNow = t.current
  const u = heatSolution(coeffs, tNow, alpha, ends, N)
  const narrow = cv.width < 560

  // Layout: profile plot (left or top) + mode panel (right or bottom)
  const pad = 16
  const plotW = narrow ? cv.width - 2 * pad : cv.width * 0.62 - pad
  const plotH = narrow ? 230 : cv.height - 70
  const plotTop = 22
  const X = (j: number) => pad + ((j + 0.5) / N) * plotW
  const Y = (v: number) => plotTop + (1 - (v + 0.1) / 1.25) * plotH
  const panelX = narrow ? pad : cv.width * 0.62 + 18
  const panelW = narrow ? cv.width - 2 * pad : cv.width - panelX - pad
  const panelTop = narrow ? plotTop + plotH + 70 : 30
  const panelH = narrow ? cv.height - panelTop - 30 : cv.height - 70

  useLayoutEffect(() => cv.paint((ctx, _w, _h, col) => {
    // axes
    ctx.strokeStyle = col('var(--fill-2)')
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(pad, Y(0))
    ctx.lineTo(pad + plotW, Y(0))
    ctx.stroke()
    // initial profile, dashed
    ctx.strokeStyle = col('var(--fg-3)')
    ctx.setLineDash([4, 5])
    ctx.beginPath()
    for (let j = 0; j < N; j++) (j ? ctx.lineTo(X(j), Y(u0[j])) : ctx.moveTo(X(j), Y(u0[j])))
    ctx.stroke()
    ctx.setLineDash([])
    // current profile, filled
    ctx.fillStyle = col(C.u)
    ctx.globalAlpha = 0.14
    ctx.beginPath()
    ctx.moveTo(X(0), Y(0))
    for (let j = 0; j < N; j++) ctx.lineTo(X(j), Y(u[j]))
    ctx.lineTo(X(N - 1), Y(0))
    ctx.fill()
    ctx.globalAlpha = 1
    ctx.strokeStyle = col(C.u)
    ctx.lineWidth = 2.6
    ctx.beginPath()
    for (let j = 0; j < N; j++) (j ? ctx.lineTo(X(j), Y(u[j])) : ctx.moveTo(X(j), Y(u[j])))
    ctx.stroke()
    // the rod itself, coloured by temperature
    const rodY = plotTop + plotH + 14
    for (let j = 0; j < N; j++) {
      ctx.fillStyle = heatColour(u[j], cv.dark)
      ctx.fillRect(X(j) - plotW / N / 2 - 0.5, rodY, plotW / N + 1, 16)
    }
    ctx.fillStyle = col(ends === 'fixed' ? 'var(--term-1)' : 'var(--fg-3)')
    ctx.fillRect(pad - 6, rodY - 4, 5, 24)
    ctx.fillRect(pad + plotW + 1, rodY - 4, 5, 24)
    setFont(ctx, 12)
    ctx.fillStyle = col('var(--fg-3)')
    ctx.fillText(ends === 'fixed' ? 'Ends held at 0°' : 'Ends insulated', pad, rodY + 34)
    ctx.fillText('Drag on the plot to draw a temperature', pad, 14)

    // mode panel: |coefficient| × decay for n = 1..SHOWN
    setFont(ctx, 12, 500)
    ctx.fillStyle = col('var(--fg-2)')
    ctx.fillText('Fourier modes, each decaying at its own rate', panelX, panelTop - 12)
    const maxC = Math.max(1e-6, ...Array.from(coeffs.slice(1, SHOWN + 1), Math.abs))
    const bh = panelH / SHOWN
    for (let n = 1; n <= SHOWN; n++) {
      const y = panelTop + (n - 1) * bh
      const now = Math.abs(coeffs[n]) * Math.exp(-decayRate(n, alpha) * tNow)
      const start = Math.abs(coeffs[n])
      const labelW = 22
      const maxW = panelW - labelW - 4
      ctx.fillStyle = col('var(--fill)')
      ctx.fillRect(panelX + labelW, y + 2, (start / maxC) * maxW, bh - 4)
      ctx.fillStyle = col(C.b)
      ctx.globalAlpha = 0.35 + 0.65 * (n / SHOWN) ** 0.3
      ctx.fillRect(panelX + labelW, y + 2, (now / maxC) * maxW, bh - 4)
      ctx.globalAlpha = 1
      ctx.fillStyle = col('var(--fg-3)')
      setFont(ctx, 11)
      ctx.textAlign = 'right'
      ctx.fillText(String(n), panelX + labelW - 4, y + bh / 2 + 4)
      ctx.textAlign = 'left'
    }
  }))

  const drawAt = (p: { x: number; y: number }) => {
    const j = clamp(Math.round(((p.x - pad) / plotW) * N - 0.5), 0, N - 1)
    // exact inverse of Y(v) = plotTop + (1 − (v + 0.1)/1.25)·plotH
    const v = clamp((1 - (p.y - plotTop) / plotH) * 1.25 - 0.1, 0, 1.1)
    const prev = drawing.current ?? { j, v }
    // Start from what's on screen now, so drawing in Live mode edits the current state.
    const base = drawing.current ? u0 : Float64Array.from(u)
    const next = Float64Array.from(base)
    const [a, b] = prev.j <= j ? [prev, { j, v }] : [{ j, v }, prev]
    for (let i = a.j; i <= b.j; i++) next[i] = b.j === a.j ? v : a.v + ((b.v - a.v) * (i - a.j)) / (b.j - a.j)
    drawing.current = { j, v }
    t.current = 0
    setU0(next)
    setPreset('drawn')
  }

  const choose = (p: Preset) => {
    setPreset(p)
    if (p === 'drawn') setU0(userProfile.current ? Float64Array.from(userProfile.current) : new Float64Array(N))
    else setU0(presetProfile(p))
    t.current = 0
    sim.userEdited()
  }

  const tau1 = 1 / decayRate(1, alpha)
  const totalHeat = u.reduce((s, v) => s + v, 0) / N

  const tour: TourStep[] = [
    {
      text: 'A hot section in a cold rod. Heat flows from hot to cold, so the sharp edges soften first and the whole bump sinks.',
      term: 'u',
      onEnter: () => {
        choose('step')
        setEnds('fixed')
        t.current = 0
      },
    },
    {
      text: 'Every shape is a sum of sine modes, and mode $n$ decays like $e^{-\\alpha n^2\\pi^2 t}$. Watch the green bars: the high ones vanish almost at once.',
      term: 'b',
      onEnter: () => (t.current = 0),
    },
    {
      text: 'That is why corners melt first: sharp features are made of high modes, and those die $n^2$ times faster.',
      term: 'n',
      onEnter: () => {
        choose('bumps')
        t.current = 0
      },
    },
    { text: 'Raise $\\alpha$ (a better conductor) and everything speeds up by the same factor.', focus: 'alpha', set: { alpha: 0.03 } },
    { text: 'Now draw your own temperature on the plot. In Live mode you can redraw while it cools.', term: 'u', set: { alpha: 0.01 } },
  ]

  return (
    <SimLayout
      meta={{ ...meta, tagline: 'Draw a temperature, then watch sharp corners melt first. Each Fourier mode fades at its own rate.' }}
      tabs={tabs}
      sim={sim}
      timed={{ live: 'Live: draw on the plot or change α while it cools.', setup: 'Set up: draw the starting temperature, then press Play.' }}
      onReset={() => {
        choose('step')
        setEnds('fixed')
      }}
      equation={
        <EquationCard
          tex={String.raw`\frac{\partial \term{u}{u}}{\partial t} = \term{alpha}{\alpha}\,\frac{\partial^2 \term{u}{u}}{\partial x^2}`}
          live={
            ends === 'fixed'
              ? String.raw`\term{u}{u(x,t)} = \sum_{\term{n}{n}=1}^{\infty} \term{b}{b_n}\, e^{-\term{alpha}{\alpha}\,\term{n}{n}^2\pi^2 t}\,\sin(\term{n}{n}\pi x)`
              : String.raw`\term{u}{u(x,t)} = \frac{a_0}{2} + \sum_{\term{n}{n}=1}^{\infty} \term{b}{a_n}\, e^{-\term{alpha}{\alpha}\,\term{n}{n}^2\pi^2 t}\,\cos(\term{n}{n}\pi x)`
          }
          caption={<Tex>{String.raw`\text{mode } \term{n}{n} \text{ fades over } \tau_n = \frac{1}{\term{alpha}{\alpha}\term{n}{n}^2\pi^2}:\quad \tau_1 = ${fmt(tau1, 1)}\,\text{s},\ \ \tau_{10} = ${fmt(tau1 / 100, 2)}\,\text{s}`}</Tex>}
        />
      }
      stage={
        <CanvasBox
          c={cv}
          label="Temperature along a rod and its decaying Fourier modes"
          className="draggable-canvas"
          onPointerDown={(e) => {
            const p = localPoint(e, e.currentTarget)
            if (p.x < pad || p.x > pad + plotW || p.y > plotTop + plotH) return
            e.currentTarget.setPointerCapture(e.pointerId)
            drawing.current = null
            drawAt(p)
            sim.setActiveTerm('u')
          }}
          onPointerMove={(e) => drawing.current && drawAt(localPoint(e, e.currentTarget))}
          onPointerUp={() => {
            if (drawing.current) {
              userProfile.current = Float64Array.from(u0)
              sim.userEdited()
            }
            drawing.current = null
            sim.setActiveTerm(null)
          }}
        />
      }
      readouts={
        <>
          <Readout label="Time" symbol="t" value={`${fmt(tNow * 1, 1)} s`} />
          <Readout label="Slowest mode fades in" symbol="\tau_1" value={`${fmt(tau1, 1)} s`} color={C.a} />
          <Readout label="Average temperature" value={fmt(totalHeat, 3)} color={C.u} />
        </>
      }
      extraControls={
        <>
          <Segmented<Preset>
            label="Starting temperature"
            value={preset}
            onChange={choose}
            options={[
              { id: 'step', label: 'Block' },
              { id: 'spike', label: 'Spike' },
              { id: 'bumps', label: 'Bumps' },
              { id: 'drawn', label: 'Yours' },
            ]}
          />
          <Toggle
            label="Insulated ends"
            checked={ends === 'insulated'}
            onChange={(v) => {
              setEnds(v ? 'insulated' : 'fixed')
              t.current = 0
            }}
            color={C.a}
          />
        </>
      }
      tour={tour}
      predict={{
        question: 'Compare Fourier mode 3 with mode 1. How much faster does mode 3 decay?',
        options: [
          { id: '3', label: '3× faster' },
          { id: '9', label: '9× faster' },
          { id: '27', label: '27× faster' },
          { id: 'same', label: 'Same rate' },
        ],
        answer: '9',
        explanation: (
          <>
            Mode n decays as e^(−αn²π²t): the rate scales with n². Mode 3 has 9× the decay rate of mode 1, which is why
            fine detail disappears long before the overall bump does.
          </>
        ),
        onReveal: async () => {
          choose('step')
          t.current = 0
          sim.setPlaying(true)
          sim.setActiveTerm('n')
          await new Promise((r) => setTimeout(r, 2500))
        },
        onReset: () => sim.setActiveTerm(null),
      }}
    />
  )
}
