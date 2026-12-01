import { useRef, useState } from 'react'
import { Segmented, Toggle } from '../../kit/controls'
import { EquationCard } from '../../kit/EquationCard'
import { Readout } from '../../kit/Readout'
import { useSim } from '../../kit/sim'
import { SimLayout } from '../../kit/SimLayout'
import { Tex } from '../../kit/Tex'
import type { TourStep } from '../../kit/Tour'
import { apply, det, eigen, type M2, type V2 } from '../../lib/math/linalg'
import { clamp, fmt } from '../../lib/math/util'
import type { SubSimProps } from '../ModuleShell'

const C = { i: 'var(--term-3)', j: 'var(--term-4)', v: 'var(--term-2)', det: 'var(--term-1)', eig: 'var(--term-5)' }
const S = 600 // viewBox
const U = 78 // px per unit
const O = S / 2
const sx = (x: number) => O + x * U
const sy = (y: number) => O - y * U

type Preset = 'identity' | 'rotate' | 'shear' | 'stretch' | 'flip' | 'squash'
const PRESETS: Record<Preset, M2> = {
  identity: { a: 1, b: 0, c: 0, d: 1 },
  rotate: { a: Math.cos(Math.PI / 6), b: -Math.sin(Math.PI / 6), c: Math.sin(Math.PI / 6), d: Math.cos(Math.PI / 6) },
  shear: { a: 1, b: 1, c: 0, d: 1 },
  stretch: { a: 2, b: 1, c: 1, d: 2 },
  flip: { a: 1, b: 0, c: 0, d: -1 },
  squash: { a: 1, b: 2, c: 0.5, d: 1 },
}
const PRESET_OPTS: { id: Preset; label: string }[] = [
  { id: 'identity', label: 'I' },
  { id: 'rotate', label: 'Rotate' },
  { id: 'shear', label: 'Shear' },
  { id: 'stretch', label: 'Stretch' },
  { id: 'flip', label: 'Flip' },
  { id: 'squash', label: 'Squash' },
]

const n2 = (x: number) => fmt(x, Math.abs(x - Math.round(x)) < 1e-9 ? 0 : 2)

export function LinearMaps({ meta, tabs }: SubSimProps) {
  const sim = useSim<'a' | 'b' | 'c' | 'd'>(
    [
      { id: 'a', label: 'î lands at x', symbol: 'a', min: -3, max: 3, step: 0.05, default: 1, color: C.i, advanced: true },
      { id: 'c', label: 'î lands at y', symbol: 'c', min: -3, max: 3, step: 0.05, default: 0, color: C.i, advanced: true },
      { id: 'b', label: 'ĵ lands at x', symbol: 'b', min: -3, max: 3, step: 0.05, default: 0, color: C.j, advanced: true },
      { id: 'd', label: 'ĵ lands at y', symbol: 'd', min: -3, max: 3, step: 0.05, default: 1, color: C.j, advanced: true },
    ],
    { i: { color: C.i }, j: { color: C.j }, v: { color: C.v }, det: { color: C.det }, eig: { color: C.eig } },
  )
  const M: M2 = sim.values
  const [preset, setPreset] = useState<Preset | null>('identity')
  const [showEig, setShowEig] = useState(true)
  const [snap, setSnap] = useState(true)
  const [v, setV] = useState<V2>([2, 1])
  const svgRef = useRef<SVGSVGElement>(null)
  const dragging = useRef<'i' | 'j' | 'v' | null>(null)

  const D = det(M)
  const E = eigen(M)
  const iHat = apply(M, [1, 0])
  const jHat = apply(M, [0, 1])
  const Av = apply(M, v)

  const goto = async (p: Preset) => {
    setPreset(p)
    const T = PRESETS[p]
    await Promise.all((['a', 'b', 'c', 'd'] as const).map((k) => sim.animateTo(k, T[k], { duration: 0.9 })))
  }

  const toModel = (e: React.PointerEvent): V2 => {
    const svg = svgRef.current!
    const pt = svg.createSVGPoint()
    pt.x = e.clientX
    pt.y = e.clientY
    const p = pt.matrixTransform(svg.getScreenCTM()!.inverse())
    const q = (z: number) => clamp(snap ? Math.round(z * 2) / 2 : z, -3, 3)
    return [q((p.x - O) / U), q((O - p.y) / U)]
  }
  const onMove = (e: React.PointerEvent) => {
    const which = dragging.current
    if (!which) return
    const [x, y] = toModel(e)
    if (which === 'i') (sim.set('a', x), sim.set('c', y))
    if (which === 'j') (sim.set('b', x), sim.set('d', y))
    if (which === 'v') setV([x, y])
    if (which !== 'v') setPreset(null)
  }
  const grab = (which: 'i' | 'j' | 'v', term: string) => (e: React.PointerEvent) => {
    e.stopPropagation()
    ;(e.currentTarget as Element).setPointerCapture(e.pointerId)
    dragging.current = which
    sim.setActiveTerm(term)
  }
  const drop = () => {
    dragging.current = null
    sim.setActiveTerm(null)
  }

  // Transformed grid: images of the lines x = k and y = k
  const R = 6
  const gridLines: React.ReactElement[] = []
  for (let k = -R; k <= R; k++) {
    const [ax, ay] = apply(M, [k, -R])
    const [bx, by] = apply(M, [k, R])
    const [cx, cy] = apply(M, [-R, k])
    const [dx, dy] = apply(M, [R, k])
    const strong = k === 0
    gridLines.push(
      <line key={`v${k}`} x1={sx(ax)} y1={sy(ay)} x2={sx(bx)} y2={sy(by)} stroke={strong ? C.j : 'var(--accent)'} strokeOpacity={strong ? 0.55 : 0.22} strokeWidth={strong ? 1.6 : 1} />,
      <line key={`h${k}`} x1={sx(cx)} y1={sy(cy)} x2={sx(dx)} y2={sy(dy)} stroke={strong ? C.i : 'var(--accent)'} strokeOpacity={strong ? 0.55 : 0.22} strokeWidth={strong ? 1.6 : 1} />,
    )
  }
  const sq = [apply(M, [0, 0]), iHat, apply(M, [1, 1]), jHat].map(([x, y]) => `${sx(x)},${sy(y)}`).join(' ')

  // Is v (nearly) an eigenvector?
  const vLen = Math.hypot(v[0], v[1])
  const cross = v[0] * Av[1] - v[1] * Av[0]
  const onSpan = vLen > 0.1 && Math.abs(cross) < 0.03 * vLen * Math.max(0.5, Math.hypot(Av[0], Av[1]))
  const lam = onSpan ? (Av[0] * v[0] + Av[1] * v[1]) / (vLen * vLen) : NaN

  const arrow = (to: V2, color: string, width: number, label?: string, from: V2 = [0, 0], dashed = false) => {
    const [x0, y0] = [sx(from[0]), sy(from[1])]
    const [x1, y1] = [sx(to[0]), sy(to[1])]
    const ang = Math.atan2(y1 - y0, x1 - x0)
    const len = Math.hypot(x1 - x0, y1 - y0)
    const hh = Math.min(13, len * 0.5)
    return (
      <g>
        <line x1={x0} y1={y0} x2={x1 - Math.cos(ang) * hh * 0.7} y2={y1 - Math.sin(ang) * hh * 0.7} stroke={color} strokeWidth={width} strokeLinecap="round" strokeDasharray={dashed ? '6 5' : undefined} />
        {len > 3 && <path d={`M${x1},${y1} L${x1 - hh * Math.cos(ang - 0.4)},${y1 - hh * Math.sin(ang - 0.4)} L${x1 - hh * Math.cos(ang + 0.4)},${y1 - hh * Math.sin(ang + 0.4)} Z`} fill={color} />}
        {label && (
          <text x={x1 + 10} y={y1 - 8} className="la-label" fill={color}>
            {label}
          </text>
        )}
      </g>
    )
  }

  const tour: TourStep[] = [
    {
      text: 'Green is where $\\hat\\imath$ lands, pink is where $\\hat\\jmath$ lands. For the identity they stay put, and those two columns are the matrix.',
      term: 'i',
      play: false,
      onEnter: () => void goto('identity'),
    },
    {
      text: 'Shear: $\\hat\\jmath$ tips over to $(1, 1)$. Grid lines stay straight, parallel and evenly spaced. That is what “linear” means.',
      term: 'j',
      play: false,
      onEnter: () => void goto('shear'),
    },
    {
      text: 'The blue square is where the unit square goes. Its area is $\\det A$: here the shear changes the shape but not the area, so $\\det A = 1$.',
      term: 'det',
      play: false,
    },
    {
      text: 'Stretch: two violet lines are special. Vectors on them only get longer, never turned. Those are eigenvectors; the stretch factors are eigenvalues.',
      term: 'eig',
      play: false,
      onEnter: () => {
        setShowEig(true)
        void goto('stretch')
      },
    },
    {
      text: 'Drag the orange vector $v$ onto a violet line and $A v$ lands on the same line: $A v = \\lambda v$. Off the line, $A v$ turns away.',
      term: 'v',
      play: false,
      onEnter: () => setV([1, 1]),
    },
  ]

  const RowsColumns = () => (
    <>
            <h3>Rows and columns</h3>
      <p>
        <strong>A column</strong> <Tex>{String.raw`\begin{bmatrix} ${n2(v[0])} \\ ${n2(v[1])} \end{bmatrix}`}</Tex> is a vector:
        go {n2(v[0])} along <Tex>\hat\imath</Tex> and {n2(v[1])} along <Tex>\hat\jmath</Tex>. Every vector on this
        page is a column.
      </p>
      <p>
        <strong>A row</strong> <Tex>{String.raw`[\,${n2(v[0])},\ ${n2(v[1])}\,]`}</Tex> holds the same two numbers, but
        it acts <em>on</em> a vector instead of being one: dotted with a column, it returns a single number.
      </p>
      <p>
        <strong>Columns of A</strong> are where the basis lands: column 1 is <span style={{ color: C.i }}><Tex>{String.raw`A\hat\imath`}</Tex></span>,
        column 2 is <span style={{ color: C.j }}><Tex>{String.raw`A\hat\jmath`}</Tex></span>.
      </p>
      <p>
        <strong>Rows of A</strong> each produce one coordinate of the output: row 1 ·{' '}
        <Tex>v</Tex> = {n2(M.a)}·{n2(v[0])} + {n2(M.b)}·{n2(v[1])} = {n2(Av[0])}, the x of <Tex>Av</Tex>.
      </p>
    </>
  )

  const matTex = String.raw`\term{a}{${n2(M.a)}} & \term{b}{${n2(M.b)}} \\ \term{c}{${n2(M.c)}} & \term{d}{${n2(M.d)}}`
  return (
    <SimLayout
      meta={{ ...meta, tagline: 'Drag the basis vectors and the whole plane follows. A matrix is just where î and ĵ land.' }}
      tabs={tabs}
      sim={sim}
      onReset={() => {
        void goto('identity')
        setV([2, 1])
      }}
      equation={
        <EquationCard
          terms={{ ...sim.terms, a: { color: C.i }, c: { color: C.i }, b: { color: C.j }, d: { color: C.j } }}
          tex={String.raw`A = \begin{bmatrix} ${matTex} \end{bmatrix} = \Big[\ \term{i}{A\hat\imath}\ \ \term{j}{A\hat\jmath}\ \Big],\qquad \term{det}{\det A} = \term{a}{a}\term{d}{d} - \term{b}{b}\term{c}{c} = \term{det}{${n2(D)}}`}
          live={String.raw`A\,\term{v}{v} = \begin{bmatrix} ${matTex} \end{bmatrix}\begin{bmatrix} \term{v}{${n2(v[0])}} \\ \term{v}{${n2(v[1])}} \end{bmatrix} = ${n2(v[0])}\,\term{i}{\begin{bmatrix} ${n2(M.a)} \\ ${n2(M.c)} \end{bmatrix}} + ${n2(v[1])}\,\term{j}{\begin{bmatrix} ${n2(M.b)} \\ ${n2(M.d)} \end{bmatrix}} = \begin{bmatrix} ${n2(Av[0])} \\ ${n2(Av[1])} \end{bmatrix}`}
        />
      }
      stage={
        <div className="la-stage">
          <svg
            ref={svgRef}
            viewBox={`0 0 ${S} ${S}`}
            className="stage-svg"
            role="img"
            aria-label={`Linear map with determinant ${n2(D)}`}
            onPointerMove={onMove}
            onPointerUp={drop}
          >
            {/* original grid */}
            {Array.from({ length: 2 * R + 1 }, (_, i) => i - R).map((k) => (
              <g key={k}>
                <line x1={sx(k)} y1={0} x2={sx(k)} y2={S} stroke="var(--hairline)" />
                <line x1={0} y1={sy(k)} x2={S} y2={sy(k)} stroke="var(--hairline)" />
              </g>
            ))}
            {gridLines}
            <polygon points={sq} fill={D >= 0 ? C.det : 'var(--bad)'} fillOpacity={0.16} stroke={D >= 0 ? C.det : 'var(--bad)'} strokeWidth={1.5} />
            {showEig &&
              E.kind !== 'complex' &&
              E.vectors.map((ev, k) => (
                <g key={k}>
                  <line x1={sx(-ev[0] * 8)} y1={sy(-ev[1] * 8)} x2={sx(ev[0] * 8)} y2={sy(ev[1] * 8)} stroke={C.eig} strokeWidth={2} strokeDasharray="7 6" opacity={0.9} />
                  <text x={sx(ev[0] * 4.6) + 8} y={sy(ev[1] * 4.6) - 8} className="la-label" fill={C.eig}>
                    λ = {n2(E.values[k] ?? E.values[0])}
                  </text>
                </g>
              ))}
            {/* v and Av */}
            {arrow(v, C.v, 2.2, undefined, [0, 0], true)}
            {arrow(Av, C.v, 3.4, onSpan ? `Av = ${n2(lam)}v` : 'Av')}
            {/* basis images */}
            {arrow(iHat, C.i, 4, 'Aî')}
            {arrow(jHat, C.j, 4, 'Aĵ')}
            {/* handles */}
            <circle cx={sx(v[0])} cy={sy(v[1])} r={11} fill={C.v} fillOpacity={0.25} stroke={C.v} strokeWidth={2} className="draggable" onPointerDown={grab('v', 'v')} />
            <circle cx={sx(iHat[0])} cy={sy(iHat[1])} r={13} fill={C.i} className="draggable" onPointerDown={grab('i', 'i')} />
            <circle cx={sx(jHat[0])} cy={sy(jHat[1])} r={13} fill={C.j} className="draggable" onPointerDown={grab('j', 'j')} />
            <text x={sx(v[0]) + 14} y={sy(v[1]) + 22} className="la-label" fill={C.v}>
              v
            </text>
          </svg>
          <aside className="la-notes la-notes-wide">
            <RowsColumns />
          </aside>
        </div>
      }
      readouts={
        <>
          <div className="la-notes la-notes-narrow card">
            <RowsColumns />
          </div>
          <Readout label="Area scale" symbol="\det A" value={n2(D)} color={D >= 0 ? C.det : 'var(--bad)'} />
          <Readout label="Orientation" value={D > 1e-9 ? 'Kept' : D < -1e-9 ? 'Flipped' : 'Collapsed to a line'} color={D >= 0 ? undefined : 'var(--bad)'} />
          <Readout
            label="Eigenvalues"
            symbol="\lambda"
            value={E.kind === 'complex' ? `${n2(E.re!)} ± ${n2(E.im!)}i (none real)` : E.values.map(n2).join(', ')}
            color={C.eig}
          />
        </>
      }
      extraControls={
        <>
          <Segmented<Preset>
            label="Example maps"
            value={preset ?? ('none' as Preset)}
            onChange={(p) => void goto(p)}
            options={PRESET_OPTS}
          />
          <Toggle label="Show eigenvectors" checked={showEig} onChange={setShowEig} color={C.eig} />
          <Toggle label="Snap to half-units" checked={snap} onChange={setSnap} />
        </>
      }
      tour={tour}
      predict={{
        question: 'You drag ĵ across to the other side of î, and the determinant turns negative. What happened to the plane?',
        options: [
          { id: 'flip', label: 'It was flipped over' },
          { id: 'shrunk', label: 'It shrank to nothing' },
          { id: 'negarea', label: 'Areas became negative' },
          { id: 'rotated', label: 'It rotated 180°' },
        ],
        answer: 'flip',
        explanation: (
          <>
            |det A| is the area scale; the sign is orientation. Negative means the plane was mirrored: going from î to ĵ is
            now clockwise. A 180° rotation keeps det = +1.
          </>
        ),
        onReveal: async () => {
          await goto('identity')
          await goto('flip')
          await new Promise((r) => setTimeout(r, 600))
        },
        onReset: () => void goto('identity'),
      }}
    />
  )
}
