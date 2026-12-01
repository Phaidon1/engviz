import type { ThreeEvent } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import { EquationCard } from '../../kit/EquationCard'
import { Readout } from '../../kit/Readout'
import { useSim } from '../../kit/sim'
import { SimLayout } from '../../kit/SimLayout'
import { ColouredSurface, FieldArrows3, Ground, orbitLock, Scene3D, useCssColor } from '../../kit/three'
import type { TourStep } from '../../kit/Tour'
import { ballDivergence, sourceField, sphereFlux, type P3, type Source } from '../../lib/math/fields'
import { clamp, fmt } from '../../lib/math/util'
import type { SubSimProps } from '../ModuleShell'

const C = { lhs: 'var(--term-2)', rhs: 'var(--term-1)', src: 'var(--term-2)', sink: 'var(--term-1)', R: 'var(--term-5)' }
const SOURCES: Source[] = [
  { p: [-1.1, 0.5, 0], q: 1 },
  { p: [0.9, 0.9, 0], q: 0.8 },
  { p: [0.3, -1.1, 0], q: -1.5 },
]
const NAMES = ['source A', 'source B', 'sink']

function Charge({ s }: { s: Source }) {
  const col = useCssColor(s.q > 0 ? C.src : C.sink)
  return (
    <mesh position={s.p}>
      <sphereGeometry args={[0.09 + 0.06 * Math.abs(s.q), 24, 16]} />
      <meshStandardMaterial color={col} emissive={col} emissiveIntensity={0.35} />
    </mesh>
  )
}

/** Invisible plane at the sphere's height: catches pointer moves while the sphere is being dragged. */
function DragPlane({ z, active, onMove }: { z: number; active: boolean; onMove: (p: P3) => void }) {
  return (
    <mesh position={[0, 0, z]} visible={active} onPointerMove={(e: ThreeEvent<PointerEvent>) => active && onMove([e.point.x, e.point.y, z])}>
      <planeGeometry args={[40, 40]} />
      <meshBasicMaterial transparent opacity={0} depthWrite={false} />
    </mesh>
  )
}

export function Divergence({ meta, tabs }: SubSimProps) {
  const sim = useSim<'cx' | 'cy' | 'R' | 'cz'>(
    [
      { id: 'cx', label: 'Centre x', symbol: 'x_0', min: -2, max: 2, step: 0.05, default: -1.1, color: C.R },
      { id: 'cy', label: 'Centre y', symbol: 'y_0', min: -2, max: 2, step: 0.05, default: 0.5, color: C.R },
      { id: 'R', label: 'Radius', symbol: 'R', min: 0.2, max: 2.6, step: 0.05, default: 0.6, color: C.R },
      { id: 'cz', label: 'Centre z', symbol: 'z_0', min: -1, max: 1, step: 0.05, default: 0, advanced: true, color: C.R },
    ],
    { lhs: { color: C.lhs }, rhs: { color: C.rhs } },
  )
  const { cx, cy, R, cz } = sim.values
  const c: P3 = [cx, cy, cz]
  const flux = useMemo(() => sphereFlux(SOURCES, c, R), [cx, cy, cz, R]) // eslint-disable-line react-hooks/exhaustive-deps
  const vol = useMemo(() => ballDivergence(SOURCES, c, R), [cx, cy, cz, R]) // eslint-disable-line react-hooks/exhaustive-deps
  const inside = SOURCES.map((s, i) => ({ i, in: Math.hypot(s.p[0] - cx, s.p[1] - cy, s.p[2] - cz) < R })).filter((x) => x.in)
  const dragging = useRef(false)
  const [isDragging, setIsDragging] = useState(false)

  useEffect(() => {
    const up = () => {
      if (dragging.current) {
        dragging.current = false
        setIsDragging(false)
        orbitLock.current = false
        sim.setActiveTerm(null)
      }
    }
    window.addEventListener('pointerup', up)
    return () => window.removeEventListener('pointerup', up)
  }, [sim])

  const tour: TourStep[] = [
    { text: 'Orange dots are sources (the field flows out), blue is a sink (it flows in). The bubble is a closed surface you can drag.', term: 'lhs', set: { cx: -1.1, cy: 0.5, R: 0.6 }, play: false },
    {
      text: 'Around a source, the field pours out through the bubble: orange everywhere, positive flux. That is the left-hand side.',
      term: 'lhs',
      play: false,
    },
    {
      text: 'The right-hand side adds up the divergence, how much each bit of space is a source, over the inside. The two numbers always match.',
      term: 'rhs',
      play: false,
    },
    { text: 'Move the bubble onto the sink: the flux turns negative. Swallow everything and you get the net of all three.', term: 'lhs', set: { cx: 0.3, cy: -1.1, R: 0.7 }, play: false },
    { text: 'An empty bubble between charges still has field passing through it, but what goes in comes out: flux zero, divergence zero.', term: 'rhs', set: { cx: -0.2, cy: 1.6, R: 0.4 }, play: false },
  ]

  return (
    <SimLayout
      meta={{ ...meta, tagline: 'Wrap a bubble around sources and sinks. What flows out equals what is made inside.' }}
      tabs={tabs}
      sim={sim}
      equation={
        <EquationCard
          tex={String.raw`\term{lhs}{\oiint_{\partial V} \mathbf F\cdot\hat{\mathbf n}\,dS} \;=\; \term{rhs}{\iiint_V \nabla\cdot\mathbf F\;dV}`}
          live={String.raw`\term{lhs}{${fmt(flux, 4)}} \;=\; \term{rhs}{${fmt(vol, 4)}}`}
          caption={<span className="muted">Softened point sources: F = Σ qᵢ (r − rᵢ)/(|r − rᵢ|² + ε²)^{3/2}. Both sides are computed separately.</span>}
        />
      }
      stage={
        <Scene3D label={`Closed sphere radius ${fmt(R, 2)} at (${fmt(cx, 2)}, ${fmt(cy, 2)}); flux ${fmt(flux, 3)}`} initial={{ az: -1.2, el: 0.75, dist: 8 }}>
          <Ground size={6} />
          <FieldArrows3 F={(p) => sourceField(SOURCES, p)} min={[-2.6, -2.6, -0.9]} max={[2.6, 2.6, 0.9]} n={[9, 9, 3]} color="var(--fg-3)" maxLen={0.45} />
          {SOURCES.map((s, i) => (
            <Charge key={i} s={s} />
          ))}
          <group
            onPointerDown={(e: ThreeEvent<PointerEvent>) => {
              e.stopPropagation()
              dragging.current = true
              setIsDragging(true)
              orbitLock.current = true
              sim.setActiveTerm('lhs')
            }}
          >
            <ColouredSurface
              nu={36}
              nv={64}
              range={2}
              opacity={0.5}
              sample={(u, v) => {
                const th = u * Math.PI
                const ph = v * 2 * Math.PI
                const n: P3 = [Math.sin(th) * Math.cos(ph), Math.sin(th) * Math.sin(ph), Math.cos(th)]
                const p: P3 = [cx + R * n[0], cy + R * n[1], cz + R * n[2]]
                const F = sourceField(SOURCES, p)
                return { p, value: F[0] * n[0] + F[1] * n[1] + F[2] * n[2] }
              }}
            />
          </group>
          <DragPlane
            z={cz}
            active={isDragging}
            onMove={([x, y]) => {
              sim.set('cx', clamp(Math.round(x * 20) / 20, -2, 2))
              sim.set('cy', clamp(Math.round(y * 20) / 20, -2, 2))
            }}
          />
        </Scene3D>
      }
      readouts={
        <>
          <Readout label="Flux out (LHS)" symbol="\oiint \mathbf F\cdot d\mathbf S" value={fmt(flux, 4)} color={C.lhs} />
          <Readout label="Total divergence (RHS)" symbol="\iiint \nabla\cdot\mathbf F\,dV" value={fmt(vol, 4)} color={C.rhs} />
          <Readout label="Inside the bubble" value={inside.length ? inside.map((x) => NAMES[x.i]).join(', ') : 'nothing'} />
        </>
      }
      tour={tour}
      predict={{
        question: 'You drag the bubble so it surrounds only the sink. The flux out of the bubble is…',
        options: [
          { id: 'pos', label: 'Positive' },
          { id: 'zero', label: 'Zero' },
          { id: 'neg', label: 'Negative' },
          { id: 'inf', label: 'Infinite' },
        ],
        answer: 'neg',
        explanation: <>Field lines point into a sink, so F·n̂ is negative all over the bubble. The divergence inside is negative too, and the two totals agree.</>,
        onReveal: async () => {
          await Promise.all([sim.animateTo('cx', 0.3), sim.animateTo('cy', -1.1), sim.animateTo('R', 0.7)])
        },
        onReset: () => sim.reset(),
      }}
    />
  )
}
