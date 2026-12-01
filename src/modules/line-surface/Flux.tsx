import { useMemo } from 'react'
import { EquationCard } from '../../kit/EquationCard'
import { Readout } from '../../kit/Readout'
import { useSim } from '../../kit/sim'
import { SimLayout } from '../../kit/SimLayout'
import { Arrow3, ColouredSurface, FieldArrows3, Ground, Scene3D } from '../../kit/three'
import type { TourStep } from '../../kit/Tour'
import { fluxField, patchFlux, patchPoint, type P3, type Patch } from '../../lib/math/fields'
import { fmt } from '../../lib/math/util'
import type { SubSimProps } from '../ModuleShell'

const C = { F: 'var(--term-1)', n: 'var(--term-5)', phi: 'var(--term-2)', tilt: 'var(--term-3)', bend: 'var(--term-4)' }
const deg = Math.PI / 180

const unit = (v: P3): P3 => {
  const m = Math.hypot(...v) || 1
  return [v[0] / m, v[1] / m, v[2] / m]
}

export function Flux({ meta, tabs }: SubSimProps) {
  const sim = useSim<'tilt' | 'turn' | 'bend' | 'size'>(
    [
      { id: 'tilt', label: 'Tilt', symbol: '\\theta', min: 0, max: 90, step: 1, default: 0, unit: '°', color: C.tilt },
      { id: 'turn', label: 'Turn', symbol: '\\phi', min: 0, max: 360, step: 1, default: 0, unit: '°', color: C.tilt },
      { id: 'bend', label: 'Bend', symbol: 'b', min: -0.9, max: 0.9, step: 0.05, default: 0, color: C.bend },
      { id: 'size', label: 'Half-width', min: 0.5, max: 1.5, step: 0.05, default: 1, unit: 'm', advanced: true },
    ],
    { F: { color: C.F }, n: { color: C.n }, phi: { color: C.phi } },
  )
  const { tilt, turn, bend, size } = sim.values
  const patch: Patch = { tilt: tilt * deg, turn: turn * deg, bend, size }
  const flux = useMemo(() => patchFlux(patch), [tilt, turn, bend, size]) // eslint-disable-line react-hooks/exhaustive-deps
  const area = useMemo(() => {
    let s = 0
    const n = 40
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) s += Math.hypot(...patchPoint(patch, -1 + (2 * (i + 0.5)) / n, -1 + (2 * (j + 0.5)) / n).n)
    return s * (2 / n) ** 2
  }, [tilt, turn, bend, size]) // eslint-disable-line react-hooks/exhaustive-deps
  const centre = patchPoint(patch, 0, 0)

  const tour: TourStep[] = [
    { text: 'Flux counts how much of the field passes through a surface. Flat and facing the flow, almost all of it goes through.', term: 'phi', set: { tilt: 0, bend: 0, turn: 0 }, play: false },
    {
      text: 'Tilt it: only the part of $\\mathbf F$ along the normal $\\hat{\\mathbf n}$ counts. Edge-on, the field slides past and the flux drops to zero.',
      focus: 'tilt',
      set: { tilt: 90 },
      play: false,
    },
    {
      text: 'The colour is $\\mathbf F\\cdot\\hat{\\mathbf n}$ at each point: orange where the field goes through forwards, blue where it goes through backwards.',
      term: 'n',
      set: { tilt: 55, turn: 30 },
      play: false,
    },
    { text: 'Bend the surface and different parts face different ways, so each piece contributes its own $\\mathbf F\\cdot\\hat{\\mathbf n}\\,dS$.', focus: 'bend', set: { bend: 0.8, tilt: 20 }, play: false },
  ]

  return (
    <SimLayout
      meta={{ ...meta, tagline: 'Tilt and bend a surface in a flowing field and measure how much passes through.' }}
      tabs={tabs}
      sim={sim}
      equation={
        <EquationCard
          tex={String.raw`\term{phi}{\Phi} = \iint_S \term{F}{\mathbf F}\cdot\term{n}{\hat{\mathbf n}}\,dS,\qquad \term{F}{\mathbf F} = \big(0.35x,\ 0.35y,\ 1 - 0.15(x^2+y^2)\big)`}
          live={String.raw`\term{phi}{\Phi} = ${fmt(flux, 4)},\qquad \text{area} = ${fmt(area, 3)},\qquad \overline{\term{F}{\mathbf F}\cdot\term{n}{\hat{\mathbf n}}} = ${fmt(flux / area, 3)}`}
        />
      }
      stage={
        <Scene3D label={`Surface in a vector field, flux ${fmt(flux, 3)}`} initial={{ az: -1.1, el: 0.35, dist: 8 }}>
          <Ground />
          <FieldArrows3 F={fluxField} min={[-2.2, -2.2, -1.4]} max={[2.2, 2.2, 1.4]} n={[6, 6, 4]} color={C.F} />
          <ColouredSurface
            range={1.1}
            sample={(u, v) => {
              const { p, n } = patchPoint(patch, 2 * u - 1, 2 * v - 1)
              const F = fluxField(p)
              const nh = unit(n)
              return { p, value: F[0] * nh[0] + F[1] * nh[1] + F[2] * nh[2] }
            }}
          />
          <Arrow3 from={centre.p} vec={unit(centre.n)} scale={1.1} color={C.n} thickness={1.4} />
        </Scene3D>
      }
      readouts={
        <>
          <Readout label="Flux" symbol="\Phi" value={fmt(flux, 4)} color={C.phi} />
          <Readout label="Surface area" value={fmt(area, 3)} />
          <Readout label="Average F·n̂" value={fmt(flux / area, 3)} color={C.n} />
        </>
      }
      tour={tour}
      predict={{
        question: 'Start flat, facing the flow. Now tilt the surface all the way to 90°, edge-on. The flux…',
        options: [
          { id: 'same', label: 'Stays the same' },
          { id: 'half', label: 'Halves' },
          { id: 'zero', label: 'Drops to about zero' },
          { id: 'neg', label: 'Turns strongly negative' },
        ],
        answer: 'zero',
        explanation: <>Edge-on, the normal is perpendicular to the flow, so F·n̂ is about zero everywhere: the field slides along the surface instead of through it.</>,
        onReveal: async () => {
          sim.set('bend', 0)
          sim.set('turn', 0)
          sim.set('tilt', 0)
          await new Promise((r) => setTimeout(r, 300))
          await sim.animateTo('tilt', 90, { duration: 1.6 })
        },
        onReset: () => sim.reset(),
      }}
    />
  )
}
