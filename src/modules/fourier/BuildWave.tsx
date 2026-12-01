import { useMemo, useRef, useState } from 'react'
import { Segmented, Toggle } from '../../kit/controls'
import { EquationCard } from '../../kit/EquationCard'
import { Readout } from '../../kit/Readout'
import { useSim } from '../../kit/sim'
import { SimLayout } from '../../kit/SimLayout'
import type { TourStep } from '../../kit/Tour'
import { GIBBS_PEAK, partialSum, sineCoefficient, targetWave, type WaveKind } from '../../lib/math/fourier'
import { clamp, fmt } from '../../lib/math/util'
import type { SubSimProps } from '../ModuleShell'

const C = { f: 'var(--term-1)', N: 'var(--term-2)', b: 'var(--term-3)', h: 'var(--term-6)' }
const MAX_N = 99
const BARS = 16
const W = 800
const PLOT_H = 270
const BAR_TOP = 300
const BAR_H = 120
const H = BAR_TOP + BAR_H + 16

type Preset = WaveKind | 'custom'
const presetAmps = (k: WaveKind) => Array.from({ length: MAX_N }, (_, i) => sineCoefficient(k, i + 1))

export function BuildWave({ meta, tabs }: SubSimProps) {
  const sim = useSim<'N'>(
    [{ id: 'N', label: 'Terms', symbol: 'N', min: 1, max: MAX_N, step: 1, default: 5, color: C.N, format: (v) => String(Math.round(v)) }],
    { f: { color: C.f }, b: { color: C.b }, h: { color: C.h } },
  )
  const N = Math.min(MAX_N, Math.max(1, Math.round(sim.values.N)))
  const [preset, setPreset] = useState<Preset>('square')
  const [amps, setAmps] = useState<number[]>(() => presetAmps('square'))
  const [showParts, setShowParts] = useState(true)
  const [zoom, setZoom] = useState(false)
  const svgRef = useRef<SVGSVGElement>(null)
  const dragging = useRef(false)

  const choose = (p: WaveKind) => {
    setPreset(p)
    setAmps(presetAmps(p))
  }

  // Sampling window: two periods, or a close-up of the jump at x = 0.
  const [x0, x1] = zoom ? [-0.6, 0.6] : [-Math.PI, 3 * Math.PI]
  const yMax = 1.5
  const X = (x: number) => 20 + ((x - x0) / (x1 - x0)) * (W - 40)
  const Y = (y: number) => PLOT_H / 2 - (y / yMax) * (PLOT_H / 2 - 12)

  const { sumPath, targetPath, parts, peak } = useMemo(() => {
    const S = 900
    let sp = ''
    let tp = ''
    let pk = -Infinity
    for (let i = 0; i <= S; i++) {
      const x = x0 + ((x1 - x0) * i) / S
      const y = partialSum(amps, x, N)
      pk = Math.max(pk, y)
      sp += `${i ? 'L' : 'M'}${X(x).toFixed(1)},${Y(y).toFixed(1)}`
      if (preset !== 'custom') {
        const t = targetWave(preset, x)
        tp += `${i ? 'L' : 'M'}${X(x).toFixed(1)},${Y(t).toFixed(1)}`
      }
    }
    const ps: string[] = []
    for (let n = 1; n <= Math.min(N, 6); n++) {
      if (Math.abs(amps[n - 1]) < 1e-6) continue
      let d = ''
      for (let i = 0; i <= 400; i++) {
        const x = x0 + ((x1 - x0) * i) / 400
        d += `${i ? 'L' : 'M'}${X(x).toFixed(1)},${Y(amps[n - 1] * Math.sin(n * x)).toFixed(1)}`
      }
      ps.push(d)
    }
    return { sumPath: sp, targetPath: tp, parts: ps, peak: pk }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [amps, N, preset, zoom])

  // Gibbs: overshoot of the peak above the target's max, as a share of the jump (2).
  const hasJump = preset === 'square' || preset === 'sawtooth'
  const overshoot = hasJump ? (peak - 1) / 2 : NaN

  // Bar dragging
  const barW = (W - 40) / BARS
  const barMid = BAR_TOP + BAR_H / 2
  const barScale = (BAR_H / 2 - 6) / 1.4
  const setFromPointer = (e: React.PointerEvent) => {
    const svg = svgRef.current!
    const pt = svg.createSVGPoint()
    pt.x = e.clientX
    pt.y = e.clientY
    const s = pt.matrixTransform(svg.getScreenCTM()!.inverse())
    const i = clamp(Math.floor((s.x - 20) / barW), 0, BARS - 1)
    const v = clamp((barMid - s.y) / barScale, -1.4, 1.4)
    setAmps((a) => {
      const next = [...a]
      next[i] = Math.abs(v) < 0.03 ? 0 : v
      return next
    })
    setPreset('custom')
    if (i + 1 > N) sim.set('N', i + 1)
  }

  const tour: TourStep[] = [
    {
      text: 'One sine wave is already a rough square. This is just the $n = 1$ term.',
      focus: 'N',
      set: { N: 1 },
      onEnter: () => {
        choose('square')
        setZoom(false)
      },
    },
    { text: 'Add $\\sin 3x$ at a third of the height and the corners start to sharpen.', focus: 'N', set: { N: 3 } },
    { text: 'Every odd harmonic you add gets you closer. Watch the green bars: each is one $b_n$.', focus: 'N', term: 'b', set: { N: 15 } },
    {
      text: 'Zoom on the jump: the ripples squeeze inward but the overshoot never drops below about 9%. That is the Gibbs phenomenon.',
      focus: 'N',
      set: { N: 99 },
      onEnter: () => setZoom(true),
    },
    {
      text: 'Now drag any green bar. Every wave on this page is only a stack of sines.',
      term: 'b',
      onEnter: () => setZoom(false),
    },
  ]

  const leftLabelX = X(0)

  return (
    <SimLayout
      meta={{ ...meta, tagline: 'Stack sine waves to build any periodic shape. Watch the corners, and the overshoot that never goes away.' }}
      tabs={tabs}
      sim={sim}
      onTourStart={() => choose('square')}
      onReset={() => {
        choose('square')
        setZoom(false)
      }}
      equation={
        <EquationCard
          tex={String.raw`\term{f}{f_N(x)} \;=\; \sum_{n=1}^{\term{N}{N}} \term{b}{b_n}\,\term{h}{\sin(nx)}`}
          live={
            preset === 'custom'
              ? String.raw`\text{custom } \term{b}{b_n}`
              : preset === 'square'
                ? String.raw`\term{b}{b_n} = \frac{4}{n\pi}\ \ (n \text{ odd}),\qquad \term{N}{N} = ${N}`
                : preset === 'sawtooth'
                  ? String.raw`\term{b}{b_n} = \frac{2(-1)^{n+1}}{n\pi},\qquad \term{N}{N} = ${N}`
                  : String.raw`\term{b}{b_n} = \frac{8(-1)^{(n-1)/2}}{n^2\pi^2}\ \ (n \text{ odd}),\qquad \term{N}{N} = ${N}`
          }
        />
      }
      stage={
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          className="stage-svg"
          role="img"
          aria-label={`Fourier partial sum with ${N} terms`}
          onPointerMove={(e) => dragging.current && setFromPointer(e)}
          onPointerUp={() => {
            dragging.current = false
            sim.setActiveTerm(null)
          }}
        >
          {/* axes */}
          <line x1={20} x2={W - 20} y1={Y(0)} y2={Y(0)} stroke="var(--fill-2)" />
          {!zoom && leftLabelX > 20 && <line x1={leftLabelX} x2={leftLabelX} y1={10} y2={PLOT_H - 10} stroke="var(--fill-2)" />}
          {[1, -1].map((v) => (
            <line key={v} x1={20} x2={W - 20} y1={Y(v)} y2={Y(v)} stroke="var(--hairline)" strokeDasharray="3 5" />
          ))}
          {hasJump && (
            <line x1={20} x2={W - 20} y1={Y(GIBBS_PEAK)} y2={Y(GIBBS_PEAK)} stroke={C.N} strokeOpacity={0.5} strokeDasharray="2 4" />
          )}
          {hasJump && (
            <text x={W - 24} y={Y(GIBBS_PEAK) - 6} textAnchor="end" className="stage-label" fill={C.N}>
              1.179 (Gibbs limit)
            </text>
          )}
          {targetPath && <path d={targetPath} fill="none" stroke="var(--fg-3)" strokeWidth={1.5} strokeDasharray="5 5" />}
          {showParts && parts.map((d, i) => <path key={i} d={d} fill="none" stroke={C.h} strokeOpacity={0.45} strokeWidth={1.5} />)}
          <path d={sumPath} fill="none" stroke={C.f} strokeWidth={2.6} strokeLinejoin="round" />
          {zoom && (
            <text x={30} y={24} className="stage-label">
              Close-up of the jump at x = 0
            </text>
          )}

          {/* harmonic bars */}
          <text x={20} y={BAR_TOP - 6} className="stage-label">
            Harmonic amplitudes b₁…b₁₆, drag to edit
          </text>
          <line x1={20} x2={W - 20} y1={barMid} y2={barMid} stroke="var(--fill-2)" />
          <g
            className="draggable"
            onPointerDown={(e) => {
              ;(e.currentTarget as Element).setPointerCapture?.(e.pointerId)
              dragging.current = true
              sim.setActiveTerm('b')
              setFromPointer(e)
            }}
            onPointerMove={(e) => dragging.current && setFromPointer(e)}
            onPointerUp={() => {
              dragging.current = false
              sim.setActiveTerm(null)
            }}
          >
            <rect x={20} y={BAR_TOP} width={W - 40} height={BAR_H} fill="transparent" />
            {Array.from({ length: BARS }, (_, i) => {
              const v = amps[i]
              const on = i < N
              const h = v * barScale
              return (
                <g key={i}>
                  <rect
                    x={20 + i * barW + barW * 0.2}
                    y={h >= 0 ? barMid - h : barMid}
                    width={barW * 0.6}
                    height={Math.max(1.5, Math.abs(h))}
                    rx={4}
                    fill={on ? C.b : 'var(--fill-2)'}
                  />
                  <text x={20 + (i + 0.5) * barW} y={BAR_TOP + BAR_H + 12} textAnchor="middle" className="stage-tick">
                    {i + 1}
                  </text>
                </g>
              )
            })}
          </g>
        </svg>
      }
      readouts={
        <>
          <Readout label="Terms used" symbol="N" value={String(N)} color={C.N} />
          <Readout
            label={hasJump ? 'Overshoot at jump' : 'Overshoot'}
            value={hasJump ? `${fmt(100 * overshoot, 1)} %` : 'No jump'}
            color={C.N}
          />
          <Readout label="Peak value" value={fmt(peak, 3)} color={C.f} />
        </>
      }
      extraControls={
        <>
          <Segmented<WaveKind | 'custom'>
            label="Target wave"
            value={preset}
            onChange={(v) => v !== 'custom' && choose(v)}
            options={[
              { id: 'square', label: 'Square' },
              { id: 'sawtooth', label: 'Saw' },
              { id: 'triangle', label: 'Triangle' },
            ]}
          />
          <Toggle label="Show individual sines" checked={showParts} onChange={setShowParts} color={C.h} />
        </>
      }
      extraAdvanced={<Toggle label="Zoom on the jump" checked={zoom} onChange={setZoom} color={C.N} />}
      tour={tour}
      predict={{
        question: 'You keep adding terms to the square wave forever. What happens to the overshoot next to the jump?',
        options: [
          { id: 'zero', label: 'It shrinks to zero' },
          { id: 'nine', label: 'It stays near 9%' },
          { id: 'grows', label: 'It grows' },
          { id: 'moves', label: 'It moves away' },
        ],
        answer: 'nine',
        explanation: (
          <>
            The ripples get narrower and crowd the jump, but their height converges to about 9% of the jump (peak
            1.179). The series still converges at every point, just not uniformly.
          </>
        ),
        onReveal: async () => {
          choose('square')
          setZoom(true)
          await sim.animateTo('N', 99, { duration: 2.2 })
          await new Promise((r) => setTimeout(r, 400))
        },
        onReset: () => {
          setZoom(false)
          sim.set('N', 5)
        },
      }}
    />
  )
}
