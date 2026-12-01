import { useEffect, useMemo, useRef, useState } from 'react'
import { CanvasBox, localPoint, setFont, useCanvas } from '../../kit/Canvas'
import { Segmented, Toggle } from '../../kit/controls'
import { EquationCard } from '../../kit/EquationCard'
import { Readout } from '../../kit/Readout'
import { Tex } from '../../kit/Tex'
import { useOnRestart, useSim } from '../../kit/sim'
import { SimLayout } from '../../kit/SimLayout'
import type { TourStep } from '../../kit/Tour'
import { useSimLoop } from '../../lib/hooks'
import { byFrequency, pathDft, resampleClosed } from '../../lib/math/fourier'
import { fmt } from '../../lib/math/util'
import type { SubSimProps } from '../ModuleShell'

const C = { z: 'var(--term-1)', c: 'var(--term-5)', K: 'var(--term-2)' }
const SAMPLES = 256

type Shape = 'heart' | 'star' | 'drawn'

function presetPath(shape: Exclude<Shape, 'drawn'>) {
  const xs: number[] = []
  const ys: number[] = []
  if (shape === 'heart') {
    for (let i = 0; i < 400; i++) {
      const t = (2 * Math.PI * i) / 400
      xs.push((16 * Math.sin(t) ** 3) / 17)
      ys.push(-(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 17)
    }
  } else {
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5
      const r = i % 2 ? 0.42 : 1
      xs.push(r * Math.cos(a))
      ys.push(r * Math.sin(a))
    }
  }
  return resampleClosed(xs, ys, SAMPLES)
}

export function Epicycles({ meta, tabs }: SubSimProps) {
  const sim = useSim<'K' | 'speed'>(
    [
      { id: 'K', label: 'Circles', symbol: 'K', min: 1, max: SAMPLES, step: 1, log: true, default: 12, color: C.K, format: (v) => String(Math.round(v)) },
      { id: 'speed', label: 'Speed', min: 0.05, max: 1, step: 0.05, default: 0.35, advanced: true, format: (v) => `${v.toFixed(2)}×` },
    ],
    { z: { color: C.z }, c: { color: C.c } },
  )
  const [shape, setShape] = useState<Shape>('heart')
  const [path, setPath] = useState(() => presetPath('heart'))
  const [userPath, setUserPath] = useState<ReturnType<typeof presetPath> | null>(null)
  const [awaiting, setAwaiting] = useState(false)
  const [showCircles, setShowCircles] = useState(true)
  const drawing = useRef<{ xs: number[]; ys: number[] } | null>(null)
  const t = useRef(0)
  const trail = useRef<{ x: number; y: number }[]>([])
  const cv = useCanvas((w) => Math.max(320, Math.min(520, w * 0.62)))

  const allCoeffs = useMemo(() => byFrequency(pathDft(path.xs, path.ys)), [path])
  // Symmetric shapes have many exactly-zero coefficients (a 5-point star only has
  // k = 1, −4, 6, −9, …). Count only circles that exist, so every step of K adds one you can see.
  const coeffs = useMemo(() => {
    const mx = Math.max(...allCoeffs.map((c) => c.amp))
    return allCoeffs.filter((c) => c.k === 0 || c.amp > 1e-9 * mx) // exact zeros are ~1e-16
  }, [allCoeffs])
  const Kmax = coeffs.length
  const K = Math.min(Kmax, Math.max(1, Math.round(sim.values.K)))
  const used = coeffs.slice(0, K)
  const captured = used.reduce((s, c) => s + c.amp * c.amp, 0) / allCoeffs.reduce((s, c) => s + c.amp * c.amp, 1e-12)

  // A new set of circles traces a new curve: restart the pen trail.
  useEffect(() => {
    trail.current = []
  }, [K, path])

  const choose = (s: Exclude<Shape, 'drawn'>) => {
    setShape(s)
    setAwaiting(false)
    setPath(presetPath(s))
    trail.current = []
    t.current = 0
  }
  const chooseShape = (v: Shape) => {
    if (v !== 'drawn') return choose(v)
    setShape('drawn')
    trail.current = []
    t.current = 0
    if (userPath) {
      setPath(userPath)
      setAwaiting(false)
    } else setAwaiting(true)
  }

  useSimLoop(
    (dt) => {
      if (drawing.current) return
      t.current += dt * sim.values.speed * 2
      if (t.current > 2 * Math.PI) {
        t.current -= 2 * Math.PI
        trail.current = []
      }
    },
    () =>
      cv.paint((ctx, w, h, col) => {
        const s = Math.min(w, h) * 0.42
        const cx = w / 2
        const cy = h / 2
        // Original path, faint
        ctx.strokeStyle = col('var(--fill-2)')
        ctx.lineWidth = 1.5
        ctx.beginPath()
        for (let j = 0; j <= SAMPLES; j++) {
          const i = j % SAMPLES
          const x = cx + path.xs[i] * s
          const y = cy + path.ys[i] * s
          j ? ctx.lineTo(x, y) : ctx.moveTo(x, y)
        }
        ctx.stroke()

        if (awaiting && !drawing.current) {
          ctx.clearRect(0, 0, w, h)
          setFont(ctx, 18, 500)
          ctx.textAlign = 'center'
          ctx.fillStyle = col('var(--fg-2)')
          ctx.fillText('Draw a closed shape here', w / 2, h / 2 - 6)
          setFont(ctx, 13)
          ctx.fillStyle = col('var(--fg-3)')
          ctx.fillText('Press and drag in one stroke; it closes itself.', w / 2, h / 2 + 18)
          ctx.textAlign = 'left'
          return
        }
        if (drawing.current) {
          ctx.clearRect(0, 0, w, h)
          const d = drawing.current
          ctx.strokeStyle = col(C.z)
          ctx.lineWidth = 2.5
          ctx.beginPath()
          d.xs.forEach((x, i) => (i ? ctx.lineTo(cx + x * s, cy + d.ys[i] * s) : ctx.moveTo(cx + x * s, cy + d.ys[i] * s)))
          ctx.stroke()
          return
        }

        // Epicycle chain
        let x = cx
        let y = cy
        const tt = t.current
        for (const c of used) {
          const r = c.amp * s
          const a = c.k * tt + c.phase
          const nx = x + r * Math.cos(a)
          const ny = y + r * Math.sin(a)
          if (showCircles && c.k !== 0 && r > 0.6) {
            ctx.strokeStyle = col(C.c)
            ctx.globalAlpha = 0.28
            ctx.lineWidth = 1
            ctx.beginPath()
            ctx.arc(x, y, r, 0, 2 * Math.PI)
            ctx.stroke()
            ctx.globalAlpha = 0.85
            ctx.beginPath()
            ctx.moveTo(x, y)
            ctx.lineTo(nx, ny)
            ctx.stroke()
            ctx.globalAlpha = 1
          }
          x = nx
          y = ny
        }
        trail.current.push({ x, y })
        // Full reconstruction curve for this K, drawn lightly so the shape is visible immediately
        ctx.strokeStyle = col(C.z)
        ctx.globalAlpha = 0.25
        ctx.lineWidth = 2
        ctx.beginPath()
        for (let j = 0; j <= 240; j++) {
          const tj = (2 * Math.PI * j) / 240
          let px = cx
          let py = cy
          for (const c of used) {
            const a = c.k * tj + c.phase
            px += c.amp * s * Math.cos(a)
            py += c.amp * s * Math.sin(a)
          }
          j ? ctx.lineTo(px, py) : ctx.moveTo(px, py)
        }
        ctx.stroke()
        ctx.globalAlpha = 1
        // Trail of the pen this cycle
        ctx.lineWidth = 2.6
        ctx.beginPath()
        trail.current.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)))
        ctx.stroke()
        ctx.fillStyle = col(C.z)
        ctx.beginPath()
        ctx.arc(x, y, 4.5, 0, 2 * Math.PI)
        ctx.fill()

        setFont(ctx, 12)
        ctx.fillStyle = col('var(--fg-3)')
        ctx.fillText('Drag on the canvas to draw your own closed shape', 14, h - 14)
      }),
    { running: sim.playing },
  )
  useOnRestart(sim, () => {
    t.current = 0
    trail.current = []
  })

  const begin = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    const p = localPoint(e, e.currentTarget)
    const s = Math.min(cv.width, cv.height) * 0.42
    drawing.current = { xs: [(p.x - cv.width / 2) / s], ys: [(p.y - cv.height / 2) / s] }
    sim.setActiveTerm('z')
  }
  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const d = drawing.current
    if (!d) return
    const p = localPoint(e, e.currentTarget)
    const s = Math.min(cv.width, cv.height) * 0.42
    d.xs.push((p.x - cv.width / 2) / s)
    d.ys.push((p.y - cv.height / 2) / s)
  }
  const end = () => {
    const d = drawing.current
    drawing.current = null
    sim.setActiveTerm(null)
    if (!d || d.xs.length < 8) return
    const drawn = resampleClosed(d.xs, d.ys, SAMPLES)
    setPath(drawn)
    setUserPath(drawn)
    setAwaiting(false)
    setShape('drawn')
    trail.current = []
    t.current = 0
  }

  const tour: TourStep[] = [
    {
      text: 'Keep only the centre and the $k = 1$ circle: the pen can only trace a circle.',
      focus: 'K',
      set: { K: 2 },
      onEnter: () => choose('heart'),
    },
    { text: 'Add $k = -1$, a circle spinning the other way. Two opposite rotations make an ellipse.', focus: 'K', set: { K: 3 } },
    { text: 'A dozen circles, lowest frequencies first, and the heart is already recognisable.', focus: 'K', set: { K: 12 } },
    {
      text: 'With enough circles any closed drawing is reproduced. Each circle is one coefficient $c_k$. Now draw your own.',
      focus: 'K',
      term: 'c',
      set: { K: 120 },
    },
  ]

  return (
    <SimLayout
      meta={{ ...meta, tagline: 'Any closed drawing is a sum of spinning circles. Each circle is one Fourier coefficient.' }}
      tabs={tabs}
      sim={sim}
      timed={{ live: 'Live: change the number of circles while it draws.', setup: 'Set up: pick a shape and K, then press Play.' }}
      onTourStart={() => choose('heart')}
      onReset={() => choose('heart')}
      equation={
        <EquationCard
          tex={String.raw`\term{z}{z(t)} \;\approx\; \sum_{k \,\in\, S_{\term{K}{K}}} \term{c}{c_k}\,e^{\,i k t}`}
          live={String.raw`S_{\term{K}{K}} = \text{first } \term{K}{${K}} \text{ non-zero terms of } \{0, +1, -1, +2, -2, \dots\}`}
          caption={<Tex>{String.raw`\term{c}{c_k} = \frac{1}{N}\sum_{n=0}^{N-1} z_n\, e^{-2\pi i k n / N}`}</Tex>}
        />
      }
      stage={<CanvasBox c={cv} label="Epicycles drawing a closed path" className="draggable-canvas" onPointerDown={begin} onPointerMove={move} onPointerUp={end} onPointerCancel={end} />}
      readouts={
        <>
          <Readout label="Circles in use" symbol="K" value={`${K} of ${Kmax}`} color={C.K} />
          <Readout label="Energy captured" value={`${fmt(100 * captured, 1)} %`} color={C.z} />
          <Readout label="Largest circle" symbol="|c_1|" value={fmt(coeffs.find((c) => c.k === 1)?.amp ?? 0, 3)} color={C.c} />
        </>
      }
      extraControls={
        <>
          <Segmented<Shape>
            label="Shape"
            value={shape}
            onChange={chooseShape}
            options={[
              { id: 'heart', label: 'Heart' },
              { id: 'star', label: 'Star' },
              { id: 'drawn', label: 'Yours' },
            ]}
          />
          <Toggle label="Show circles" checked={showCircles} onChange={setShowCircles} color={C.c} />
        </>
      }
      tour={tour}
      predict={{
        question: 'You keep just two circles: $k = +1$ and $k = -1$, spinning in opposite directions. What does the pen trace?',
        options: [
          { id: 'circle', label: 'A circle' },
          { id: 'ellipse', label: 'An ellipse' },
          { id: 'line', label: 'A straight line' },
          { id: 'shape', label: 'A rough heart' },
        ],
        answer: 'ellipse',
        explanation: (
          <>
            Two counter-rotating circles always trace an ellipse. It is only a circle or a line in the special cases
            where one radius is zero or both radii are equal.
          </>
        ),
        onReveal: async () => {
          choose('heart')
          await sim.animateTo('K', 3, { duration: 0.8 })
          await new Promise((r) => setTimeout(r, 2500))
        },
        onReset: () => sim.set('K', 12),
      }}
    />
  )
}
