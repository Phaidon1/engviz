import { useLayoutEffect, useRef, useState } from 'react'
import { arrow, CanvasBox, localPoint, setFont, useCanvas } from '../../kit/Canvas'
import { Toggle } from '../../kit/controls'
import { EquationCard } from '../../kit/EquationCard'
import { Readout } from '../../kit/Readout'
import { useOnRestart, useSim } from '../../kit/sim'
import { SimLayout } from '../../kit/SimLayout'
import type { TourStep } from '../../kit/Tour'
import { useSimLoop } from '../../lib/hooks'
import { fictitious } from '../../lib/math/rotation'
import { fmt } from '../../lib/math/util'
import type { SubSimProps } from '../ModuleShell'

const C = { Om: 'var(--term-5)', v: 'var(--term-1)', cor: 'var(--term-4)', cf: 'var(--term-2)', ball: 'var(--term-6)' }
const R = 1
const T_MAX = 4
const deg = Math.PI / 180

type V = [number, number]
const rot = ([x, y]: V, a: number): V => [Math.cos(a) * x - Math.sin(a) * y, Math.sin(a) * x + Math.cos(a) * y]

export function RotatingFrames({ meta, tabs }: SubSimProps) {
  const sim = useSim<'Om' | 'speed' | 'aim'>(
    [
      { id: 'Om', label: 'Carousel spin', symbol: '\\Omega', min: -1.5, max: 1.5, step: 0.05, default: 1, unit: 'rad/s', color: C.Om },
      { id: 'speed', label: 'Throw speed', symbol: 'v_0', min: 0.4, max: 3, step: 0.05, default: 1.4, unit: 'm/s', color: C.v },
      { id: 'aim', label: 'Aim', min: 100, max: 260, step: 1, default: 180, unit: '°', color: C.v, format: (v) => (Math.round(v) === 180 ? 'at centre' : `${Math.round(v) - 180 > 0 ? '+' : ''}${Math.round(v) - 180}°`) },
    ],
    { cor: { color: C.cor }, cf: { color: C.cf } },
    { playing: false },
  )
  const { Om, speed, aim } = sim.values
  const [showForces, setShowForces] = useState(true)
  // State: time, carousel angle (integrated, so Ω can change mid-flight), and the throw as released
  const S = useRef({ t: 0, angle: 0, rel: { x: R, y: 0, vx: 0, vy: 0 }, flying: false })
  const trailIn = useRef<V[]>([])
  const trailRot = useRef<V[]>([])
  const [, setFrame] = useState(0)
  const live = useRef({ Om, speed, aim })
  live.current = { Om, speed, aim }
  const cv = useCanvas((w) => Math.round(w / 2 + 40)) // two views side by side, even on phones
  const dragAim = useRef(false)

  const release = () => {
    const { Om, speed, aim } = live.current
    const a = aim * deg
    // relative to the carousel the ball leaves at (speed, aim); inertially, add the rim's velocity Ω ẑ × r
    S.current = { t: 0, angle: 0, rel: { x: R, y: 0, vx: speed * Math.cos(a), vy: speed * Math.sin(a) + Om * R }, flying: true }
    trailIn.current = [[R, 0]]
    trailRot.current = [[R, 0]]
  }
  useOnRestart(sim, release)

  const inertial = (t: number): V => [S.current.rel.x + S.current.rel.vx * t, S.current.rel.y + S.current.rel.vy * t]

  useSimLoop(
    (dt) => {
      const s = S.current
      if (!s.flying) return // flight over: freeze both views where the ball left off
      s.angle += live.current.Om * dt // the carousel turns under the flying ball
      s.t += dt
      const p = inertial(s.t)
      if (Math.hypot(...p) > 1.9 * R || s.t > T_MAX) s.flying = false
    },
    () => {
      const s = S.current
      if (s.flying) {
        const p = inertial(s.t)
        trailIn.current.push(p)
        trailRot.current.push(rot(p, -s.angle))
      }
      setFrame((f) => (f + 1) % 1e6)
    },
    { running: sim.playing },
  )

  // Current kinematics in the rotating frame
  const s = S.current
  const pIn = inertial(s.t)
  const pRot = rot(pIn, -s.angle)
  const vIn: V = [s.rel.vx, s.rel.vy]
  const vRot = rot([vIn[0] + Om * pIn[1], vIn[1] - Om * pIn[0]], -s.angle)
  const f = fictitious(Om, pRot, vRot)
  const corMag = Math.hypot(...f.coriolis)
  const cfMag = Math.hypot(...f.centrifugal)

  const narrow = false
  const panel = narrow ? cv.width : cv.width / 2
  const ph = narrow ? (cv.height - 40) / 2 : cv.height - 40
  const scale = (Math.min(panel, ph) / 2 - 18) / (1.9 * R)

  useLayoutEffect(() =>
    cv.paint((ctx, _w, _h, col) => {
      const drawPanel = (ox: number, oy: number, title: string, spinAngle: number, trail: V[], ball: V, thrower: V, forces: boolean) => {
        const cx = ox + panel / 2
        const cy = oy + 26 + ph / 2
        const P = ([x, y]: V): V => [cx + x * scale, cy - y * scale]
        setFont(ctx, 13, 600)
        ctx.fillStyle = col('var(--fg-2)')
        ctx.textAlign = 'center'
        ctx.fillText(title, cx, oy + 16)
        ctx.textAlign = 'left'
        // carousel
        ctx.fillStyle = col('var(--fill)')
        ctx.beginPath()
        ctx.arc(cx, cy, R * scale, 0, 2 * Math.PI)
        ctx.fill()
        ctx.strokeStyle = col(C.Om)
        ctx.globalAlpha = 0.35
        ctx.lineWidth = 1.5
        for (let k = 0; k < 8; k++) {
          const a = spinAngle + (k * Math.PI) / 4
          ctx.beginPath()
          ctx.moveTo(cx, cy)
          ctx.lineTo(cx + Math.cos(a) * R * scale, cy - Math.sin(a) * R * scale)
          ctx.stroke()
        }
        ctx.globalAlpha = 1
        // spin direction arrow
        ctx.strokeStyle = col(C.Om)
        ctx.lineWidth = 2
        if (Math.abs(Om) > 0.01) {
          ctx.beginPath()
          ctx.arc(cx, cy, R * scale + 10, Om > 0 ? -0.2 : 0.2, Om > 0 ? -1.0 : 1.0, Om > 0)
          ctx.stroke()
        }
        // trail
        ctx.strokeStyle = col(C.ball)
        ctx.lineWidth = 2.6
        ctx.beginPath()
        trail.forEach((p, i) => {
          const [x, y] = P(p)
          i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)
        })
        ctx.stroke()
        // thrower
        const [tx, ty] = P(thrower)
        ctx.fillStyle = col(C.v)
        ctx.beginPath()
        ctx.arc(tx, ty, 9, 0, 2 * Math.PI)
        ctx.fill()
        // ball
        const [bx, by] = P(ball)
        ctx.fillStyle = col(C.ball)
        ctx.beginPath()
        ctx.arc(bx, by, 7, 0, 2 * Math.PI)
        ctx.fill()
        if (forces && showForces && S.current.flying) {
          const fs = 26
          ctx.lineWidth = 2.5
          ctx.strokeStyle = col(C.cor)
          arrow(ctx, bx, by, bx + f.coriolis[0] * fs, by - f.coriolis[1] * fs, 9)
          ctx.strokeStyle = col(C.cf)
          arrow(ctx, bx, by, bx + f.centrifugal[0] * fs, by - f.centrifugal[1] * fs, 9)
        }
        return P
      }
      const thrIn: V = rot([R, 0], s.angle)
      drawPanel(0, 0, 'Seen from above (inertial)', s.angle, trailIn.current, pIn, thrIn, false)
      const P = drawPanel(narrow ? 0 : panel, narrow ? ph + 40 : 0, 'Seen by the thrower (rotating)', 0, trailRot.current, pRot, [R, 0], true)
      // aim arrow in the rotating view (draggable)
      const [tx, ty] = P([R, 0])
      const a = aim * deg
      ctx.strokeStyle = col(C.v)
      ctx.setLineDash([5, 5])
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.moveTo(tx, ty)
      ctx.lineTo(tx + Math.cos(a) * 1.9 * R * scale, ty - Math.sin(a) * 1.9 * R * scale)
      ctx.stroke()
      ctx.setLineDash([])
      ctx.lineWidth = 3
      arrow(ctx, tx, ty, tx + Math.cos(a) * speed * 0.35 * scale, ty - Math.sin(a) * speed * 0.35 * scale, 10)
      ctx.fillStyle = col(C.v)
      ctx.beginPath()
      ctx.arc(tx + Math.cos(a) * speed * 0.35 * scale, ty - Math.sin(a) * speed * 0.35 * scale, 7, 0, 2 * Math.PI)
      ctx.fill()
    }),
  )

  const aimHandle = () => {
    const ox = narrow ? 0 : panel
    const oy = narrow ? ph + 40 : 0
    const cx = ox + panel / 2
    const cy = oy + 26 + ph / 2
    const a = aim * deg
    return { cx, cy, hx: cx + R * scale + Math.cos(a) * speed * 0.35 * scale, hy: cy - Math.sin(a) * speed * 0.35 * scale, tx: cx + R * scale, ty: cy }
  }

  const tour: TourStep[] = [
    {
      text: 'A still carousel. You throw the ball at the centre and both views agree: a straight line.',
      focus: 'Om',
      set: { Om: 0, aim: 180, speed: 1.4 },
      onEnter: () => setTimeout(release, 300),
    },
    {
      text: 'Now it spins. From above (left), the ball still flies perfectly straight: nothing pushes it. But it also carries the rim’s sideways speed.',
      focus: 'Om',
      set: { Om: 1 },
      onEnter: () => setTimeout(release, 900),
    },
    {
      text: 'To the thrower (right), the ball curves away to the right. To explain that, the rotating frame needs a sideways Coriolis force (pink), $-2\\boldsymbol\\Omega\\times\\mathbf v$.',
      term: 'cor',
      onEnter: () => setTimeout(release, 200),
    },
    {
      text: 'And an outward centrifugal force (orange), $\\Omega^2 r$, flinging it away from the centre. Neither force exists from above: they come from the floor turning underneath.',
      term: 'cf',
      onEnter: () => setTimeout(release, 200),
    },
    { text: 'Reverse the spin and the curve flips. Try changing Ω while the ball is in the air: only the right-hand path changes.', focus: 'Om', set: { Om: -1 }, onEnter: () => setTimeout(release, 900) },
  ]

  return (
    <SimLayout
      meta={{ ...meta, tagline: 'Throw a ball on a spinning carousel. From above it goes straight; from the carousel it curves.' }}
      tabs={tabs}
      sim={sim}
      timed={{ live: 'Live: change Ω mid-flight; only the rotating view changes.', setup: 'Set up: aim and set speeds, then press Play to throw.' }}
      equation={
        <EquationCard
          tex={String.raw`\ddot{\mathbf r}_{\text{rot}} = \term{cor}{-2\,\term{Om}{\boldsymbol\Omega}\times\dot{\mathbf r}}\;\term{cf}{-\;\term{Om}{\boldsymbol\Omega}\times(\term{Om}{\boldsymbol\Omega}\times\mathbf r)}`}
          live={String.raw`|\term{cor}{\text{Coriolis}}| = 2|\term{Om}{\Omega}||\mathbf v| = ${fmt(corMag, 2)}\ \text{m/s}^2,\qquad |\term{cf}{\text{centrifugal}}| = \term{Om}{\Omega}^2 r = ${fmt(cfMag, 2)}\ \text{m/s}^2`}
        />
      }
      stage={
        <CanvasBox
          c={cv}
          label="Ball thrown on a carousel, inertial and rotating views"
          className="draggable-canvas"
          onPointerDown={(e) => {
            const p = localPoint(e, e.currentTarget)
            const h = aimHandle()
            if (Math.hypot(p.x - h.hx, p.y - h.hy) < 24) {
              e.currentTarget.setPointerCapture(e.pointerId)
              dragAim.current = true
              sim.setActiveTerm('speed')
            }
          }}
          onPointerMove={(e) => {
            if (!dragAim.current) return
            const p = localPoint(e, e.currentTarget)
            const h = aimHandle()
            let a = (Math.atan2(-(p.y - h.ty), p.x - h.tx) * 180) / Math.PI
            if (a < 0) a += 360
            sim.set('aim', Math.round(Math.min(260, Math.max(100, a))))
            const d = Math.hypot(p.x - h.tx, p.y - h.ty) / (0.35 * scale)
            sim.set('speed', Math.round(Math.min(3, Math.max(0.4, d)) * 20) / 20)
          }}
          onPointerUp={() => {
            if (dragAim.current) sim.userEdited()
            dragAim.current = false
            sim.setActiveTerm(null)
          }}
        />
      }
      readouts={
        <>
          <Readout label="Coriolis" value={`${fmt(corMag, 2)} m/s²`} color={C.cor} />
          <Readout label="Centrifugal" value={`${fmt(cfMag, 2)} m/s²`} color={C.cf} />
          <Readout label="Time in flight" value={`${fmt(s.t, 2)} s`} />
        </>
      }
      extraControls={
        <>
          <button className="btn btn-primary" onClick={() => (release(), sim.setPlaying(true))}>
            Throw
          </button>
          <Toggle label="Show fictitious forces" checked={showForces} onChange={setShowForces} color={C.cor} />
        </>
      }
      tour={tour}
      predict={{
        question: 'The carousel spins anticlockwise and you throw straight at the centre. From where you stand on it, the ball curves…',
        options: [
          { id: 'right', label: 'To your right' },
          { id: 'left', label: 'To your left' },
          { id: 'straight', label: 'Not at all' },
          { id: 'back', label: 'Back towards you' },
        ],
        answer: 'right',
        explanation: (
          <>
            From above the ball flies straight, but you keep turning anticlockwise while it is in the air, so relative to
            you its path bends to your right. On the carousel that bend is blamed on the Coriolis force −2Ω×v, which
            points to the right of the motion for anticlockwise spin (like winds in the northern hemisphere).
          </>
        ),
        onReveal: async () => {
          sim.set('Om', 1)
          sim.set('aim', 180)
          sim.set('speed', 1.4)
          await new Promise((r) => setTimeout(r, 100))
          release()
          await new Promise((r) => setTimeout(r, 2200))
        },
        onReset: () => sim.reset(),
      }}
    />
  )
}
