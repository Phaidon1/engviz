import { useRef, useState } from 'react'
import { EquationCard } from '../../kit/EquationCard'
import { Readout } from '../../kit/Readout'
import { useOnRestart, useSim } from '../../kit/sim'
import { SimLayout } from '../../kit/SimLayout'
import type { TourStep } from '../../kit/Tour'
import { useMediaQuery, useSimLoop } from '../../lib/hooks'
import { keSplit, rollingAccel, SHAPE_K, type Shape } from '../../lib/math/systems'
import { fmt } from '../../lib/math/util'
import type { SubSimProps } from '../ModuleShell'

const C = { k: 'var(--term-5)', trans: 'var(--term-1)', rot: 'var(--term-2)', theta: 'var(--term-3)', m: 'var(--term-4)' }
const SHAPES: { id: Shape; label: string }[] = [
  { id: 'hoop', label: 'Hoop' },
  { id: 'disk', label: 'Disk' },
  { id: 'sphere', label: 'Sphere' },
]
const KFRAC: Record<Shape, string> = { hoop: '1', disk: '\\tfrac12', sphere: '\\tfrac25' }
const RAMP_LEN = 3 // m
const LANE_H = 128
const H = LANE_H * 3 + 16
const RAMP_X0 = 40
// Wide screens put the energy bars beside the ramps; phones use a narrower canvas
const WIDE = { W: 800, RAMP_PX: 430, BAR_X: 560, BAR_W: 210 }
const NARROW = { W: 480, RAMP_PX: 230, BAR_X: 300, BAR_W: 160 }

export function RampRace({ meta, tabs }: SubSimProps) {
  const sim = useSim<'theta' | 'm'>(
    [
      { id: 'theta', label: 'Incline', symbol: '\\theta', min: 5, max: 40, step: 1, default: 20, unit: '°', color: C.theta },
      { id: 'm', label: 'Mass (all three)', symbol: 'm', min: 0.2, max: 10, step: 0.1, default: 1, unit: 'kg', color: C.m },
    ],
    { k: { color: C.k }, trans: { color: C.trans }, rot: { color: C.rot } },
  )
  const { theta, m } = sim.values
  const narrow = useMediaQuery('(max-width: 600px)')
  const { W, RAMP_PX, BAR_X, BAR_W } = narrow ? NARROW : WIDE
  const th = (theta * Math.PI) / 180
  // Integrated step by step (not a closed form) so a live change of incline acts mid-race.
  const fresh = () => ({
    t: 0,
    pos: { hoop: 0, disk: 0, sphere: 0 } as Record<Shape, number>,
    vel: { hoop: 0, disk: 0, sphere: 0 } as Record<Shape, number>,
    done: { hoop: NaN, disk: NaN, sphere: NaN } as Record<Shape, number>,
  })
  const st = useRef(fresh())
  const [, setFrame] = useState(0)
  const thRef = useRef(th)
  thRef.current = th
  /** Time to the bottom at the current incline, from rest (used for the readouts). */
  const finish = (s: Shape) => Math.sqrt((2 * RAMP_LEN) / rollingAccel(SHAPE_K[s], th))
  const done = SHAPES.every((s) => !Number.isNaN(st.current.done[s.id]))
  const started = st.current.t > 0

  useSimLoop(
    (dt) => {
      const S = st.current
      if (SHAPES.every((s) => !Number.isNaN(S.done[s.id]))) return
      S.t += dt
      for (const { id } of SHAPES) {
        if (!Number.isNaN(S.done[id])) continue
        S.vel[id] += rollingAccel(SHAPE_K[id], thRef.current) * dt
        S.pos[id] += S.vel[id] * dt
        if (S.pos[id] >= RAMP_LEN) {
          S.pos[id] = RAMP_LEN
          S.done[id] = S.t
        }
      }
    },
    () => setFrame((f) => (f + 1) % 1e6),
    { running: sim.playing },
  )

  const back = () => {
    st.current = fresh()
  }
  const race = () => {
    back()
    sim.setPlaying(true)
  }
  useOnRestart(sim, back)

  const winner = [...SHAPES].sort((a, b) => finish(a.id) - finish(b.id))[0]
  const raceTime = (id: Shape) => st.current.done[id]

  const tour: TourStep[] = [
    { text: 'Hoop, disk and sphere are released together. Same mass, same radius. Watch who wins.', onEnter: () => setTimeout(race, 500) },
    {
      text: 'Make them all ten times heavier: the result doesn’t change. Mass cancels, and so does radius.',
      focus: 'm',
      set: { m: 10 },
      onEnter: () => setTimeout(race, 1200),
    },
    {
      text: 'What matters is shape, $k = I/mr^2$. The hoop has all its mass at the rim, so half its energy goes into spinning (orange bar).',
      term: 'k',
      onEnter: () => setTimeout(race, 300),
    },
    { text: 'Steepen the ramp and everything speeds up, but the finishing order never changes.', focus: 'theta', set: { theta: 35 }, onEnter: () => setTimeout(race, 1200) },
  ]

  return (
    <SimLayout
      meta={{ ...meta, tagline: 'Three shapes, one ramp. The winner is decided by where the mass sits, not how much there is.' }}
      tabs={tabs}
      sim={sim}
      onReset={back}
      timed={{ live: 'Live: change the incline mid-race and watch them respond.', setup: 'Set up: choose the incline, then press Play.' }}
      equation={
        <EquationCard
          tex={String.raw`a = \frac{g\sin\term{theta}{\theta}}{1 + \term{k}{k}},\qquad \term{k}{k} = \frac{I}{\term{m}{m}r^{2}}`}
          live={String.raw`\tfrac12 \term{m}{m} v^2\ (\term{trans}{\text{translation}}) \;+\; \tfrac12 I\omega^2\ (\term{rot}{\text{rotation}}) = \term{m}{m} g h`}
        />
      }
      stage={
        <div>
          <svg viewBox={`0 0 ${W} ${H}`} className="stage-svg" role="img" aria-label="Rolling race down three ramps">
            {SHAPES.map((s, i) => {
              const k = SHAPE_K[s.id]
              const a = rollingAccel(k, th)
              void a
              const T = raceTime(s.id)
              const dist = st.current.pos[s.id]
              const vel = st.current.vel[s.id]
              const frac = dist / RAMP_LEN
              // ramp geometry (scaled so the longest ramp fits the lane)
              const pxPerM = Math.min(RAMP_PX / Math.cos(th), (LANE_H - 34) / Math.sin(th)) / RAMP_LEN
              const top = { x: RAMP_X0, y: i * LANE_H + 24 }
              const bot = { x: top.x + RAMP_LEN * pxPerM * Math.cos(th), y: top.y + RAMP_LEN * pxPerM * Math.sin(th) }
              const rad = 13
              // contact point slides down the ramp; centre sits one radius along the outward normal
              const px = top.x + (bot.x - top.x) * frac
              const py = top.y + (bot.y - top.y) * frac
              const centre = { x: px + rad * Math.sin(th), y: py - rad * Math.cos(th) }
              const spin = (dist * pxPerM) / rad // rolling without slipping: angle = arc length / radius
              const split = keSplit(k)
              const finished = !Number.isNaN(T)
              return (
                <g key={s.id}>
                  <path
                    d={`M${top.x},${top.y} L${bot.x},${bot.y} L${top.x},${bot.y} Z`}
                    fill="var(--fill)"
                  />
                  <line x1={top.x} y1={top.y} x2={bot.x} y2={bot.y} stroke="var(--fg-3)" strokeWidth={2} />
                  <line x1={bot.x} y1={bot.y - 20} x2={bot.x} y2={bot.y + 4} stroke={finished && winner.id === s.id ? 'var(--good)' : 'var(--fill-2)'} strokeWidth={3} />
                  <g transform={`translate(${centre.x},${centre.y}) rotate(${(spin * 180) / Math.PI})`}>
                    {s.id === 'hoop' && <circle r={rad - 2} fill="none" stroke={C.k} strokeWidth={4} />}
                    {s.id === 'disk' && <circle r={rad} fill={C.k} opacity={0.75} />}
                    {s.id === 'sphere' && (
                      <>
                        <circle r={rad} fill={C.k} />
                        <ellipse rx={rad} ry={rad * 0.35} fill="none" stroke="var(--bg-elev)" strokeOpacity={0.5} />
                      </>
                    )}
                    <line x1={0} y1={0} x2={0} y2={-rad} stroke="var(--bg-elev)" strokeWidth={2.5} />
                  </g>
                  <text x={top.x + 26} y={top.y - 6} className="stage-label">
                    {s.label}, k = {k}
                  </text>
                  {/* KE bar */}
                  <text x={BAR_X} y={i * LANE_H + 40} className="stage-label">
                    {narrow ? 'KE' : 'Kinetic energy'} {finished ? `· ${fmt(T, 2)} s` : ''}
                  </text>
                  <rect x={BAR_X} y={i * LANE_H + 50} width={BAR_W} height={18} rx={9} fill="var(--fill)" />
                  {(() => {
                    const ke = 0.5 * m * vel * vel * (1 + k) // = m g h lost
                    const keMax = m * 9.81 * RAMP_LEN * Math.sin(th)
                    const wTot = Math.min(BAR_W, (BAR_W * ke) / keMax)
                    return (
                      <>
                        <rect x={BAR_X} y={i * LANE_H + 50} width={wTot * split.trans} height={18} rx={4} fill={C.trans} />
                        <rect x={BAR_X + wTot * split.trans} y={i * LANE_H + 50} width={wTot * split.rot} height={18} rx={4} fill={C.rot} />
                        <text x={BAR_X} y={i * LANE_H + 88} className="stage-tick">
                          {narrow
                            ? `${Math.round(100 * split.trans)} / ${Math.round(100 * split.rot)} %`
                            : `${Math.round(100 * split.trans)}% moving · ${Math.round(100 * split.rot)}% spinning`}
                        </text>
                      </>
                    )
                  })()}
                </g>
              )
            })}
          </svg>
          <div className="stage-actions">
            <button className="btn btn-primary" onClick={race}>
              {started && !done && sim.playing ? 'Racing…' : 'Race'}
            </button>
            <button className="btn btn-quiet" onClick={back}>
              Back to top
            </button>
          </div>
        </div>
      }
      readouts={
        <>
          {SHAPES.map((s) => (
            <Readout
              key={s.id}
              label={`${s.label} time`}
              symbol={`k = ${KFRAC[s.id]}`}
              value={`${fmt(finish(s.id), 2)} s`}
              color={s.id === winner.id ? 'var(--good)' : undefined}
            />
          ))}
        </>
      }
      tour={tour}
      predict={{
        question: 'Hoop, disk and solid sphere: same mass, same radius, released together. Which reaches the bottom first?',
        options: [
          { id: 'hoop', label: 'Hoop' },
          { id: 'disk', label: 'Disk' },
          { id: 'sphere', label: 'Sphere' },
          { id: 'tie', label: 'All tie' },
        ],
        answer: 'sphere',
        explanation: (
          <>
            The sphere keeps its mass closest to the axis (k = 2/5), so the least energy goes into spinning and the most
            into moving downhill. The hoop (k = 1) is last whatever its mass.
          </>
        ),
        onReveal: async () => {
          race()
          await new Promise((r) => setTimeout(r, 1000 * (finish('hoop') + 0.3)))
        },
        onReset: back,
      }}
    />
  )
}
