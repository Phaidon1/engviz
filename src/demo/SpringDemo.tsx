import { useCallback, useEffect, useRef, useState } from 'react'
import { Toggle } from '../kit/controls'
import { Readout } from '../kit/Readout'
import { EquationCard } from '../kit/EquationCard'
import { Plot, type Series } from '../kit/Plot'
import { useOnRestart, useSim } from '../kit/sim'
import { SimLayout } from '../kit/SimLayout'
import { Tex } from '../kit/Tex'
import type { TourStep } from '../kit/Tour'
import { useMediaQuery, useSimLoop } from '../lib/hooks'
import { rk4Solve, velocityVerletStep } from '../lib/math/integrators'
import { dampingRatio, naturalFrequency, oscAccel } from '../lib/math/oscillator'
import { clamp, fmt } from '../lib/math/util'

/*
 * Component-kit preview: damped spring–mass, m ẍ + c ẋ + k x = 0.
 * Colour map: k → spring (blue), m → block (orange), c → damper (green), x → displacement (violet).
 */

const C = { k: 'var(--term-1)', m: 'var(--term-2)', c: 'var(--term-3)', x: 'var(--term-5)' }

const VIEW_W = 800
const VIEW_H = 260
const WALL = 56
const EQ = 430 // equilibrium x of the block centre (px)
const PX_PER_M = 170
const FLOOR = 214
const WINDOW = 10 // seconds of history in the plot
const X_MAX = 1.4

export function SpringDemo() {
  const sim = useSim<'m' | 'c' | 'k' | 'x0' | 'speed'>(
    [
      { id: 'm', label: 'Mass', symbol: 'm', min: 0.5, max: 5, step: 0.05, default: 1, unit: 'kg', color: C.m },
      { id: 'k', label: 'Stiffness', symbol: 'k', min: 2, max: 60, step: 0.5, default: 10, unit: 'N/m', color: C.k },
      { id: 'c', label: 'Damping', symbol: 'c', min: 0, max: 30, step: 0.1, default: 0.4, unit: 'N·s/m', color: C.c },
      { id: 'x0', label: 'Start position', symbol: 'x_0', min: -1.4, max: 1.4, step: 0.05, default: 1, unit: 'm', color: C.x, term: 'x' },
      {
        id: 'speed',
        label: 'Playback speed',
        min: 0.1,
        max: 1,
        step: 0.05,
        default: 1,
        advanced: true,
        format: (v) => `${v.toFixed(2)}×`,
      },
    ],
    { x: { color: C.x, label: 'displacement' } },
  )
  const { m, c, k, speed } = sim.values
  const narrow = useMediaQuery('(max-width: 600px)')
  const params = useRef({ m, c, k })
  params.current = { m, c, k }

  // Physics state lives in refs; React re-renders once per frame for drawing.
  const x = useRef(Float64Array.from([1]))
  const v = useRef(Float64Array.from([0]))
  const t = useRef(0)
  const releaseT = useRef(0)
  const x0 = useRef(1)
  const dragging = useRef(false)
  const hist = useRef<{ t: number[]; x: number[] }>({ t: [], x: [] })
  const [, setFrame] = useState(0)
  const [showEnvelope, setShowEnvelope] = useState(true)
  const [ghost, setGhost] = useState<{ t: number[]; x: number[] } | null>(null)

  /** Start a fresh experiment: clock and plot restart at t = 0. */
  const release = useCallback((from: number) => {
    x.current[0] = from
    v.current[0] = 0
    x0.current = from
    t.current = 0
    releaseT.current = 0
    hist.current = { t: [], x: [] }
  }, [])

  // Restart = back to x0 at rest, paused, with a clean plot.
  useOnRestart(sim, () => {
    setGhost(null)
    release(sim.values.x0)
  })
  // In live mode, moving the start-position slider re-releases the block from there.
  useEffect(() => {
    if (sim.edit === 'live' && !dragging.current) release(sim.values.x0)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sim.values.x0])

  useSimLoop(
    (dt) => {
      const h = dt * speed
      t.current += h
      if (!dragging.current) velocityVerletStep(oscAccel(params.current), t.current, x.current, v.current, h)
    },
    () => {
      const H = hist.current
      if (H.t.length && H.t[H.t.length - 1] === t.current) {
        setFrame((f) => (f + 1) % 1e6)
        return
      }
      H.t.push(t.current)
      H.x.push(x.current[0])
      while (H.t.length && H.t[0] < t.current - WINDOW) {
        H.t.shift()
        H.x.shift()
      }
      setFrame((f) => (f + 1) % 1e6)
    },
    { running: sim.playing },
  )

  // Dragging the block sets the initial displacement.
  const svgRef = useRef<SVGSVGElement>(null)
  const toModel = (e: React.PointerEvent) => {
    const svg = svgRef.current!
    const p = svg.createSVGPoint()
    p.x = e.clientX
    p.y = e.clientY
    const s = p.matrixTransform(svg.getScreenCTM()!.inverse())
    return clamp((s.x - EQ) / PX_PER_M, -X_MAX, X_MAX)
  }

  // Derived quantities
  const p = { m, c, k }
  const wn = naturalFrequency(p)
  const z = dampingRatio(p)
  const regime = z < 0.995 ? 'Underdamped' : z <= 1.005 ? 'Critically damped' : 'Overdamped'
  const wd = z < 1 ? wn * Math.sqrt(1 - z * z) : NaN

  // Geometry
  const side = 56 + 26 * Math.cbrt(m) // block grows with mass (volume ∝ m)
  const bx = EQ + x.current[0] * PX_PER_M
  const left = bx - side / 2
  const springY = FLOOR - side * 0.68
  const damperY = FLOOR - side * 0.24
  const coils = 12
  let spring = `M${WALL},${springY} h14`
  const span = left - WALL - 28
  for (let i = 0; i < coils; i++) {
    const sx = WALL + 14 + (span * (i + 0.5)) / coils
    spring += ` L${sx},${springY + (i % 2 ? 11 : -11)}`
  }
  spring += ` L${left - 14},${springY} H${left}`
  const cylEnd = WALL + 150
  const pistonX = Math.max(WALL + 40, Math.min(left - 30, cylEnd - 8))

  // Plot
  const H = hist.current
  const tNow = t.current
  const series: Series[] = []
  if (ghost) series.push({ x: ghost.t, y: ghost.x, color: 'var(--fg-3)', width: 2, dash: [5, 5] })
  if (showEnvelope && z < 1 && !dragging.current) {
    const et: number[] = []
    const ep: number[] = []
    for (let s = Math.max(releaseT.current, tNow - WINDOW, 0); s <= tNow; s += 0.05) {
      et.push(s)
      ep.push(Math.abs(x0.current) * Math.exp(-z * wn * (s - releaseT.current)))
    }
    series.push({ x: et, y: ep, color: C.c, width: 1.5, dash: [3, 4], opacity: 0.8 })
    series.push({ x: et, y: ep.map((e) => -e), color: C.c, width: 1.5, dash: [3, 4], opacity: 0.8 })
  }
  series.push({ x: H.t, y: H.x, color: C.x, width: 2.4 })

  // Tour
  const tour: TourStep[] = [
    {
      text: 'Pull the block and let go: the spring pulls it back, it overshoots, and it rings.',
      term: 'x',
      onEnter: () => {
        sim.set('x0', 1)
        release(1)
      },
    },
    {
      text: 'A stiffer spring $k$ pulls harder at the same stretch, so it oscillates faster: $\\omega_n = \\sqrt{k/m}$.',
      focus: 'k',
      set: { k: 40 },
      onEnter: () => {
        sim.set('x0', 1)
        release(1)
      },
    },
    {
      text: 'More mass $m$ is harder to accelerate, which slows it back down.',
      focus: 'm',
      set: { m: 4 },
      onEnter: () => {
        sim.set('x0', 1)
        release(1)
      },
    },
    {
      text: 'Damping $c$ bleeds energy each cycle. At $\\zeta = 1$ it returns without overshooting at all.',
      focus: 'c',
      set: { c: 2 * Math.sqrt(4 * 40) }, // ζ = 1 exactly
      onEnter: () => {
        sim.set('x0', 1)
        release(1)
      },
    },
  ]

  const predictReveal = async () => {
    sim.reset()
    await new Promise((r) => setTimeout(r, 50))
    const base = { m: 1, c: 0.4, k: 10 }
    const sol = rk4Solve(
      (_t, y, out) => {
        out[0] = y[1]
        out[1] = (-base.c * y[1] - base.k * y[0]) / base.m
      },
      [1, 0],
      0,
      WINDOW,
      1 / 60,
    )
    setGhost({ t: Array.from(sol.t), x: sol.y.map((y) => y[0]) })
    sim.set('m', 2)
    release(1)
    await new Promise((r) => setTimeout(r, 4500 / speed))
  }

  const T1 = (2 * Math.PI) / Math.sqrt(10 / 1)
  const T2 = (2 * Math.PI) / Math.sqrt(10 / 2)

  return (
    <SimLayout
      meta={{
        title: 'Component kit',
        subjects: ['Mechanics'],
        courses: ['MAE 2030', 'MAE 3260'],
        tagline: 'A spring, a mass and a damper, built from the shared kit every module uses.',
      }}
      sim={sim}
      timed={{ live: 'Live: change m, k or c mid-swing and watch it respond.', setup: 'Set up: drag the block or set x₀, then press Play.' }}
      onTourStart={() => {
        sim.reset()
        release(1)
      }}
      onReset={() => {
        setGhost(null)
        release(1)
      }}
      equation={
        <EquationCard
          tex={String.raw`\term{m}{m}\,\term{x}{\ddot{x}} \;+\; \term{c}{c}\,\term{x}{\dot{x}} \;+\; \term{k}{k}\,\term{x}{x} \;=\; 0`}
          live={String.raw`\term{m}{${fmt(m)}}\,\ddot{x} \;+\; \term{c}{${fmt(c)}}\,\dot{x} \;+\; \term{k}{${fmt(k, 1)}}\,x \;=\; 0`}
          caption={
            <>
              <Tex>{String.raw`\omega_n = \sqrt{\term{k}{k}/\term{m}{m}}`}</Tex>
              <span className="eq-sep" />
              <Tex>{String.raw`\zeta = \dfrac{\term{c}{c}}{2\sqrt{\term{k}{k}\,\term{m}{m}}}`}</Tex>
            </>
          }
        />
      }
      stage={
        <div className="spring-stage">
          <svg
            ref={svgRef}
            viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
            className="stage-svg"
            role="img"
            aria-label={`Spring-mass system, displacement ${fmt(x.current[0])} metres`}
          >
            {/* wall + floor */}
            <rect x={WALL - 14} y={40} width={14} height={FLOOR - 40} rx={3} fill="var(--fill-2)" />
            <line x1={WALL - 14} y1={FLOOR + 1} x2={VIEW_W - 20} y2={FLOOR + 1} stroke="var(--fill-2)" strokeWidth={2} />
            {/* equilibrium tick */}
            <line x1={EQ} y1={FLOOR + 6} x2={EQ} y2={FLOOR + 14} stroke="var(--fg-3)" strokeWidth={1.5} />
            <text x={EQ} y={FLOOR + 40} textAnchor="middle" className="stage-label">
              x = 0
            </text>
            {/* spring */}
            <path d={spring} fill="none" stroke={C.k} strokeWidth={1.6 + k / 18} strokeLinejoin="round" strokeLinecap="round" />
            {/* damper: cylinder fixed to wall, piston on the block */}
            <line x1={WALL} y1={damperY} x2={WALL + 20} y2={damperY} stroke={C.c} strokeWidth={2.5} />
            <path
              d={`M${WALL + 20},${damperY - 13} H${cylEnd} M${WALL + 20},${damperY + 13} H${cylEnd} M${WALL + 20},${damperY - 13} V${damperY + 13}`}
              stroke={C.c}
              strokeWidth={2.5}
              fill="none"
              strokeLinecap="round"
            />
            <rect
              x={WALL + 22}
              y={damperY - 11}
              width={cylEnd - WALL - 22}
              height={22}
              fill={C.c}
              opacity={0.06 + 0.3 * (c / 30)}
            />
            <line x1={pistonX} y1={damperY - 10} x2={pistonX} y2={damperY + 10} stroke={C.c} strokeWidth={4} strokeLinecap="round" />
            <line x1={pistonX} y1={damperY} x2={left} y2={damperY} stroke={C.c} strokeWidth={2.5} />
            {/* displacement arrow */}
            {Math.abs(x.current[0]) > 0.03 && (
              <g>
                <line x1={EQ} y1={FLOOR - side - 18} x2={bx} y2={FLOOR - side - 18} stroke={C.x} strokeWidth={2.5} strokeLinecap="round" />
                <path
                  d={`M${bx},${FLOOR - side - 18} l${x.current[0] > 0 ? -8 : 8},-5 v10 z`}
                  fill={C.x}
                />
                <text x={(EQ + bx) / 2} y={FLOOR - side - 28} textAnchor="middle" className="stage-label" fill={C.x}>
                  x
                </text>
              </g>
            )}
            {/* block */}
            <g
              className="draggable"
              onPointerDown={(e) => {
                ;(e.target as Element).setPointerCapture(e.pointerId)
                dragging.current = true
                sim.setActiveTerm('x')
                x.current[0] = toModel(e)
                v.current[0] = 0
              }}
              onPointerMove={(e) => {
                if (!dragging.current) return
                x.current[0] = toModel(e)
                v.current[0] = 0
              }}
              onPointerUp={() => {
                dragging.current = false
                sim.setActiveTerm(null)
                setGhost(null)
                const at = Math.round(x.current[0] * 20) / 20
                sim.set('x0', at) // the drop point becomes the new start position
                release(at)
                if (sim.edit === 'setup') sim.restart()
                else sim.setPlaying(true)
              }}
            >
              <rect x={left} y={FLOOR - side} width={side} height={side} rx={12} fill={C.m} />
              <text x={bx} y={FLOOR - side / 2 + 6} textAnchor="middle" className="block-label">
                {fmt(m, 1)} kg
              </text>
            </g>
          </svg>
          <Plot
            height={narrow ? 120 : 170}
            xDomain={[Math.max(0, tNow - WINDOW), Math.max(WINDOW, tNow)]}
            yDomain={[-1.5, 1.5]}
            series={series}
            xLabel="t (s)"
            yLabel="x (m)"
            ariaLabel="Displacement against time"
          />
        </div>
      }
      readouts={
        <>
          <Readout label="Natural frequency" symbol="\omega_n" value={`${fmt(wn)} rad/s`} />
          <Readout label="Damping ratio" symbol="\zeta" value={fmt(z)} color={C.c} />
          <Readout label="Regime" value={regime} />
          <Readout label="Damped period" symbol="T_d" value={Number.isFinite(wd) ? `${fmt((2 * Math.PI) / wd)} s` : '—'} />
        </>
      }
      tour={tour}
      predict={{
        question: 'You double the mass and release it from the same spot. What happens to the period?',
        options: [
          { id: 'half', label: 'It halves' },
          { id: 'same', label: 'No change' },
          { id: 'root2', label: 'Longer by $\\sqrt{2}$' },
          { id: 'double', label: 'It doubles' },
        ],
        answer: 'root2',
        explanation: (
          <>
            With light damping <Tex>{String.raw`T \approx 2\pi\sqrt{m/k}`}</Tex>, so doubling <Tex>m</Tex> takes the
            period from {fmt(T1)} s to {fmt(T2)} s, a factor of <Tex>{String.raw`\sqrt{2}\approx 1.41`}</Tex>. The dashed
            trace is the original.
          </>
        ),
        onReveal: predictReveal,
        onReset: () => {
          setGhost(null)
          sim.reset()
          release(1)
        },
      }}
      extraAdvanced={<Toggle label="Decay envelope" checked={showEnvelope} onChange={setShowEnvelope} color={C.c} />}
    />
  )
}
