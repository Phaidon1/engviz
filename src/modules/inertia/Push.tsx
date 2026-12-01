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

const C = { F: 'var(--term-1)', m: 'var(--term-2)', a: 'var(--term-5)', f: 'var(--term-4)', v: 'var(--term-3)' }
const G = 9.81
const RINK = 20 // m
const PUSH_TIME = 1 // s
const W = 800
const H = 230
const PX = (W - 80) / RINK
const ICE_Y = 150
const WINDOW = 10

export function Push({ meta, tabs }: SubSimProps) {
  const sim = useSim<'F' | 'm' | 'mu'>(
    [
      { id: 'F', label: 'Push force', symbol: 'F', min: 0, max: 12, step: 0.5, default: 4, unit: 'N', color: C.F },
      { id: 'm', label: 'Mass', symbol: 'm', min: 0.5, max: 5, step: 0.1, default: 1, unit: 'kg', color: C.m },
      { id: 'mu', label: 'Friction coefficient', symbol: '\\mu', min: 0.01, max: 0.3, step: 0.01, default: 0.08, color: C.f, advanced: true },
    ],
    { a: { color: C.a }, v: { color: C.v } },
  )
  const { F, m, mu } = sim.values
  const [friction, setFriction] = useState(false)
  const x = useRef(2)
  const v = useRef(0)
  const t = useRef(0)
  const pushLeft = useRef(0)
  const hist = useRef<{ t: number[]; v: number[] }>({ t: [], v: [] })
  const [, setFrame] = useState(0)
  const svgRef = useRef<SVGSVGElement>(null)
  const draggingArrow = useRef(false)
  const vals = useRef({ F, m, mu, friction })
  vals.current = { F, m, mu, friction }

  const netForce = (pushing: boolean, vel: number) => {
    const { F, m, mu, friction } = vals.current
    const applied = pushing ? F : 0
    if (!friction) return applied
    const fMax = mu * m * G
    if (Math.abs(vel) > 1e-4) return applied - Math.sign(vel) * fMax
    // static: friction cancels the push up to its limit
    return Math.abs(applied) <= fMax ? 0 : applied - Math.sign(applied) * fMax
  }

  useSimLoop(
    (dt) => {
      const pushing = pushLeft.current > 0
      if (pushing) pushLeft.current -= dt
      const Fn = netForce(pushing, v.current)
      const vOld = v.current
      v.current += (Fn / vals.current.m) * dt
      // Kinetic friction can stop the puck but never reverse it
      if (vals.current.friction && !pushing && vOld !== 0 && Math.sign(v.current) !== Math.sign(vOld)) v.current = 0
      x.current += v.current * dt
      // Elastic boards
      const r = puckR(vals.current.m) / PX
      if (x.current < r) ((x.current = r), (v.current = Math.abs(v.current)))
      if (x.current > RINK - r) ((x.current = RINK - r), (v.current = -Math.abs(v.current)))
      t.current += dt
    },
    () => {
      const H_ = hist.current
      if (!H_.t.length || H_.t[H_.t.length - 1] !== t.current) {
        H_.t.push(t.current)
        H_.v.push(v.current)
        while (H_.t.length && H_.t[0] < t.current - WINDOW) (H_.t.shift(), H_.v.shift())
      }
      setFrame((f) => (f + 1) % 1e6)
    },
    { running: sim.playing },
  )

  const push = () => {
    pushLeft.current = PUSH_TIME
    sim.setPlaying(true)
  }
  /** Hold-to-push: force stays on while the button is held, so you can feel F = ma live. */
  const holdStart = () => {
    pushLeft.current = Infinity
    sim.setPlaying(true)
  }
  const holdEnd = () => {
    if (pushLeft.current === Infinity) pushLeft.current = 0
  }
  const restart = () => {
    x.current = 2
    v.current = 0
    pushLeft.current = 0
    t.current = 0
    hist.current = { t: [], v: [] }
  }
  useOnRestart(sim, () => restart())

  const pushing = pushLeft.current > 0
  const Fnet = netForce(pushing, v.current)
  const a = Fnet / m
  const px = 40 + x.current * PX
  const R = puckR(m)
  const arrowLen = F * 14

  const onArrowDrag = (e: React.PointerEvent) => {
    const svg = svgRef.current!
    const pt = svg.createSVGPoint()
    pt.x = e.clientX
    pt.y = e.clientY
    const s = pt.matrixTransform(svg.getScreenCTM()!.inverse())
    sim.set('F', Math.round(clamp((px - R - s.x) / 14, 0, 12) * 2) / 2)
  }

  const tour: TourStep[] = [
    {
      text: 'A 4 N push for one second on frictionless ice. The puck speeds up only while you push, then glides forever.',
      focus: 'F',
      set: { F: 4, m: 1 },
      onEnter: () => {
        setFriction(false)
        restart()
        setTimeout(push, 400)
      },
    },
    {
      text: 'Four times the mass, same push: a quarter of the acceleration, so a quarter of the speed. That resistance to speeding up is inertia.',
      focus: 'm',
      set: { m: 4 },
      onEnter: () => {
        restart()
        setTimeout(push, 900)
      },
    },
    {
      text: 'Turn friction on. It pushes back at $\\mu m g$, so the puck slows to a stop instead of gliding.',
      term: 'f',
      set: { m: 1 },
      onEnter: () => {
        setFriction(true)
        restart()
        setTimeout(push, 700)
      },
    },
    { text: 'Your turn: drag the blue arrow to set the force, then press Push.', focus: 'F', onEnter: () => setFriction(false) },
  ]

  return (
    <SimLayout
      meta={{ ...meta, tagline: 'Same push, different masses. Inertia is how hard something is to speed up.' }}
      tabs={tabs}
      sim={sim}
      timed={{ live: 'Live: change F or m mid-push; hold the button to keep pushing.', setup: 'Set up: choose F and m, then press Push.' }}
      onReset={() => {
        setFriction(false)
        restart()
      }}
      equation={
        <EquationCard
          tex={
            friction
              ? String.raw`\term{F}{F} - \term{f}{\mu m g} \;=\; \term{m}{m}\,\term{a}{a}`
              : String.raw`\term{F}{F} \;=\; \term{m}{m}\,\term{a}{a}`
          }
          live={String.raw`\term{a}{a} = \frac{F_{\text{net}}}{\term{m}{m}} = \frac{${fmt(Fnet, 2)}}{\term{m}{${fmt(m, 1)}}} = \term{a}{${fmt(a, 2)}}\ \text{m/s}^2`}
        />
      }
      stage={
        <div>
          <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} className="stage-svg" role="img" aria-label={`Puck at ${fmt(x.current, 1)} m moving at ${fmt(v.current, 2)} m/s`}>
            <rect x={30} y={ICE_Y} width={W - 60} height={10} rx={5} fill={friction ? C.f : 'var(--fill-2)'} opacity={friction ? 0.25 : 1} />
            <rect x={24} y={60} width={6} height={100} rx={3} fill="var(--fill-2)" />
            <rect x={W - 30} y={60} width={6} height={100} rx={3} fill="var(--fill-2)" />
            {Array.from({ length: RINK / 5 + 1 }, (_, i) => (
              <text key={i} x={40 + i * 5 * PX} y={ICE_Y + 30} textAnchor="middle" className="stage-tick">
                {i * 5} m
              </text>
            ))}
            {/* puck */}
            <ellipse cx={px} cy={ICE_Y} rx={R} ry={R * 0.32} fill={C.m} opacity={0.35} />
            <rect x={px - R} y={ICE_Y - R * 0.9} width={2 * R} height={R * 0.9} rx={R * 0.3} fill={C.m} />
            <text x={px} y={ICE_Y - R * 0.35} textAnchor="middle" className="block-label">
              {fmt(m, 1)} kg
            </text>
            {/* velocity arrow */}
            {Math.abs(v.current) > 0.05 && (
              <g stroke={C.v} fill={C.v}>
                <line x1={px} y1={ICE_Y - R - 22} x2={px + v.current * 16} y2={ICE_Y - R - 22} strokeWidth={2.5} strokeLinecap="round" />
                <path d={`M${px + v.current * 16},${ICE_Y - R - 22} l${-Math.sign(v.current) * 8},-5 v10 z`} />
                <text x={px + v.current * 8} y={ICE_Y - R - 30} textAnchor="middle" className="stage-label" fill={C.v} stroke="none">
                  v
                </text>
              </g>
            )}
            {/* push arrow, draggable */}
            <g
              className="draggable"
              onPointerDown={(e) => {
                ;(e.currentTarget as Element).setPointerCapture(e.pointerId)
                draggingArrow.current = true
                sim.setActiveTerm('F')
              }}
              onPointerMove={(e) => draggingArrow.current && onArrowDrag(e)}
              onPointerUp={() => {
                draggingArrow.current = false
                sim.setActiveTerm(null)
              }}
            >
              <rect x={px - R - arrowLen - 20} y={ICE_Y - R * 0.45 - 16} width={arrowLen + 24} height={32} fill="transparent" />
              <line
                x1={px - R - arrowLen - 4}
                y1={ICE_Y - R * 0.45}
                x2={px - R - 6}
                y2={ICE_Y - R * 0.45}
                stroke={C.F}
                strokeWidth={pushing ? 5 : 3}
                strokeLinecap="round"
                opacity={pushing ? 1 : 0.55}
              />
              <path d={`M${px - R - 4},${ICE_Y - R * 0.45} l-10,-7 v14 z`} fill={C.F} opacity={pushing ? 1 : 0.55} />
              <circle cx={px - R - arrowLen - 4} cy={ICE_Y - R * 0.45} r={7} fill={C.F} />
              <text x={px - R - arrowLen / 2 - 6} y={ICE_Y - R * 0.45 - 12} textAnchor="middle" className="stage-label" fill={C.F}>
                F = {fmt(F, 1)} N
              </text>
            </g>
          </svg>
          <Plot
            height={150}
            xDomain={[Math.max(0, t.current - WINDOW), Math.max(WINDOW, t.current)]}
            yDomain={[-6, 6]}
            series={[{ x: hist.current.t, y: hist.current.v, color: C.v, width: 2.4 }]}
            xLabel="t (s)"
            yLabel="v (m/s)"
            ariaLabel="Velocity against time"
          />
          <div className="stage-actions">
            <button className="btn btn-primary" onClick={push} disabled={pushing}>
              {pushLeft.current > 0 && pushLeft.current !== Infinity ? 'Pushing…' : `Push for ${PUSH_TIME} s`}
            </button>
            <button
              className={`btn ${pushLeft.current === Infinity ? 'btn-primary' : 'btn-quiet'}`}
              onPointerDown={holdStart}
              onPointerUp={holdEnd}
              onPointerLeave={holdEnd}
              onPointerCancel={holdEnd}
              onKeyDown={(e) => (e.key === ' ' || e.key === 'Enter') && holdStart()}
              onKeyUp={holdEnd}
            >
              Hold to push
            </button>
          </div>
        </div>
      }
      readouts={
        <>
          <Readout label="Acceleration" symbol="a" value={`${fmt(a, 2)} m/s²`} color={C.a} />
          <Readout label="Speed" symbol="|v|" value={`${fmt(Math.abs(v.current), 2)} m/s`} color={C.v} />
          <Readout label="Speed from one push" symbol="F\Delta t/m" value={`${fmt((F * PUSH_TIME) / m, 2)} m/s`} />
        </>
      }
      extraControls={<Toggle label="Friction" checked={friction} onChange={setFriction} color={C.f} />}
      tour={tour}
      predict={{
        question: 'Same 4 N push for 1 s, but the puck now has twice the mass. Its speed afterwards is…',
        options: [
          { id: 'same', label: 'The same' },
          { id: 'half', label: 'Half' },
          { id: 'quarter', label: 'A quarter' },
          { id: 'double', label: 'Double' },
        ],
        answer: 'half',
        explanation: <>Acceleration is F/m, so doubling m halves a, and over the same second it gains half the speed: Δv = FΔt/m.</>,
        onReveal: async () => {
          setFriction(false)
          sim.set('F', 4)
          sim.set('m', 2)
          restart()
          await new Promise((r) => setTimeout(r, 300))
          push()
          await new Promise((r) => setTimeout(r, 2000))
        },
        onReset: () => {
          sim.reset()
          restart()
        },
      }}
    />
  )
}

const puckR = (m: number) => 18 + 12 * Math.cbrt(m)
