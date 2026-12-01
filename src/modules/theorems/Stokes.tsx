import { useMemo, useRef } from 'react'
import { EquationCard } from '../../kit/EquationCard'
import { Readout } from '../../kit/Readout'
import { useSim } from '../../kit/sim'
import { SimLayout } from '../../kit/SimLayout'
import { Arrow3, ColouredSurface, Ground, Line3, Scene3D } from '../../kit/three'
import type { TourStep } from '../../kit/Tour'
import { useSimLoop } from '../../lib/hooks'
import { domeNormal, domePoint, stokesCirculation, stokesField, stokesFlux, type P3 } from '../../lib/math/fields'
import { fmt } from '../../lib/math/util'
import type { SubSimProps } from '../ModuleShell'

const C = { lhs: 'var(--term-1)', rhs: 'var(--term-2)', h: 'var(--term-3)', curl: 'var(--term-5)' }
const CIRC = stokesCirculation()
const RING: P3[] = Array.from({ length: 64 }, (_, i) => [Math.cos((2 * Math.PI * i) / 64), Math.sin((2 * Math.PI * i) / 64), 0])

export function Stokes({ meta, tabs }: SubSimProps) {
  const sim = useSim<'h'>([{ id: 'h', label: 'Dome height', symbol: 'h', min: 0, max: 2, step: 0.01, default: 0.8, unit: '', color: C.h }], {
    lhs: { color: C.lhs },
    rhs: { color: C.rhs },
    curl: { color: C.curl },
  }, { playing: false })
  const h = sim.values.h
  const dir = useRef(1)
  const hRef = useRef(h)
  hRef.current = h
  const pending = useRef<number | null>(null)
  // Play inflates and deflates the dome; the boundary never moves.
  // Advance in the step, but push the new height to React once per frame.
  useSimLoop(
    (dt) => {
      let next = (pending.current ?? hRef.current) + dir.current * dt * 0.7
      if (next > 2) ((next = 2), (dir.current = -1))
      if (next < 0) ((next = 0), (dir.current = 1))
      pending.current = next
    },
    () => {
      if (pending.current !== null) {
        sim.set('h', pending.current)
        pending.current = null
      }
    },
    { running: sim.playing, dt: 1 / 60 },
  )

  const flux = useMemo(() => stokesFlux(h), [h])
  const area = useMemo(() => {
    let s = 0
    const nr = 60, nth = 60
    for (let i = 0; i < nr; i++) for (let j = 0; j < nth; j++) s += Math.hypot(...domeNormal((i + 0.5) / nr, ((j + 0.5) / nth) * 2 * Math.PI, h))
    return (s * 2 * Math.PI) / (nr * nth)
  }, [h])

  const tour: TourStep[] = [
    { text: 'The blue ring is a fixed boundary. Going round it, $\\oint \\mathbf F\\cdot d\\mathbf r$ adds up the circulation: the left-hand side.', term: 'lhs', set: { h: 0 }, play: false },
    {
      text: 'Any surface spanning that ring works for the right-hand side. Its colour is $(\\nabla\\times\\mathbf F)\\cdot\\hat{\\mathbf n}$, the spin poking through each patch.',
      term: 'rhs',
      set: { h: 0.8 },
      play: false,
    },
    { text: 'Press Play and inflate it. The surface grows and its colours change, but the total flux of curl never moves.', term: 'rhs', set: { h: 1.6 } },
    { text: 'That is Stokes’ theorem: only the boundary matters. Interior spins cancel between neighbours, exactly as in Green’s theorem, which is the flat case.', term: 'lhs', set: { h: 0 }, play: false },
  ]

  return (
    <SimLayout
      meta={{ ...meta, tagline: 'Inflate a surface over a fixed loop: the flux of curl through it never changes.' }}
      tabs={tabs}
      sim={sim}
      timed={{ live: 'Play inflates and deflates the dome; the loop stays fixed.', setup: 'Set up: choose a height, then press Play.' }}
      equation={
        <EquationCard
          tex={String.raw`\term{lhs}{\oint_{C} \mathbf F\cdot d\mathbf r} \;=\; \term{rhs}{\iint_S (\nabla\times\mathbf F)\cdot\hat{\mathbf n}\,dS}`}
          live={String.raw`\term{lhs}{${fmt(CIRC, 4)}} \;=\; \term{rhs}{${fmt(flux, 4)}}\qquad (\term{h}{h} = ${fmt(h, 2)},\ \text{area } ${fmt(area, 3)})`}
          caption={<span className="muted">F = (z − y, x + z², xy), ∇×F = (x − 2z, 1 − y, 2). Surface z = h(1 − x² − y²) over the unit disk.</span>}
        />
      }
      stage={
        <Scene3D label={`Dome of height ${fmt(h, 2)} over a fixed loop`} initial={{ az: -1.0, el: 0.5, dist: 6.5 }} target={[0, 0, 0.4]}>
          <Ground size={5} />
          <ColouredSurface
            nu={40}
            nv={72}
            range={3}
            neg="var(--term-1)"
            pos="var(--term-2)"
            opacity={0.9}
            sample={(u, v) => {
              const r = Math.max(1e-4, u)
              const th = v * 2 * Math.PI
              const p = domePoint(r, th, h)
              const n = domeNormal(r, th, h)
              const m = Math.hypot(...n) || 1
              const c = stokesField.curl(p)
              return { p, value: (c[0] * n[0] + c[1] * n[1] + c[2] * n[2]) / m }
            }}
          />
          <Line3 pts={RING} color={C.lhs} width={0.035} closed />
          {RING.filter((_, i) => i % 8 === 0).map((p, i) => {
            const F = stokesField.F(p)
            return <Arrow3 key={i} from={p} vec={F} scale={0.45} color={C.lhs} />
          })}
        </Scene3D>
      }
      readouts={
        <>
          <Readout label="Circulation (LHS)" symbol="\oint \mathbf F\cdot d\mathbf r" value={fmt(CIRC, 4)} color={C.lhs} />
          <Readout label="Flux of curl (RHS)" symbol="\iint (\nabla\times\mathbf F)\cdot d\mathbf S" value={fmt(flux, 4)} color={C.rhs} />
          <Readout label="Surface area" value={fmt(area, 3)} color={C.h} />
        </>
      }
      tour={tour}
      predict={{
        question: 'You inflate the dome from flat to twice as tall, so its area more than doubles. The flux of curl through it…',
        options: [
          { id: 'up', label: 'Goes up with the area' },
          { id: 'same', label: 'Stays exactly the same' },
          { id: 'down', label: 'Goes down' },
          { id: 'zero', label: 'Becomes zero' },
        ],
        answer: 'same',
        explanation: <>Stokes’ theorem ties it to the circulation around the boundary, and the boundary hasn’t moved. Extra area brings in curl that cancels out.</>,
        onReveal: async () => {
          sim.setPlaying(false)
          sim.set('h', 0)
          await new Promise((r) => setTimeout(r, 300))
          await sim.animateTo('h', 2, { duration: 2 })
        },
        onReset: () => sim.set('h', 0.8),
      }}
    />
  )
}
