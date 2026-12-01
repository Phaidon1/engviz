import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { Toggle } from '../../kit/controls'
import { EquationCard } from '../../kit/EquationCard'
import { Readout } from '../../kit/Readout'
import { useOnRestart, useSim } from '../../kit/sim'
import { SimLayout } from '../../kit/SimLayout'
import { Arrow3, Line3, Scene3D, useCssColor } from '../../kit/three'
import type { TourStep } from '../../kit/Tour'
import { useSimLoop } from '../../lib/hooks'
import type { P3 } from '../../lib/math/fields'
import { fastTopPrecession, phiDot, setSpin, topInit, topStep, topVectors, type TopParams, type TopState } from '../../lib/math/rotation'
import { fmt } from '../../lib/math/util'
import type { SubSimProps } from '../ModuleShell'

const C = { L: 'var(--term-1)', tau: 'var(--term-2)', w: 'var(--term-6)', Om: 'var(--term-5)', m: 'var(--term-4)', r: 'var(--term-3)' }
const WHEEL_R = 0.3
const G = 9.81
const GROUND = -1.5
const TRACE = 400

const paramsFor = (m: number, l: number): TopParams => {
  const I3 = m * WHEEL_R * WHEEL_R // hoop-like wheel
  return { I3, I1: 0.5 * I3 + m * l * l, m, g: G, l }
}

function Wheel({ centre, axle, spin, l }: { centre: P3; axle: P3; spin: number; l: number }) {
  const g = useRef<THREE.Group>(null)
  const rim = useCssColor('var(--fg-2)')
  const spoke = useCssColor('var(--term-6)')
  const rod = useCssColor('var(--fg-3)')
  useLayoutEffect(() => {
    const o = g.current
    if (!o) return
    o.position.set(...centre)
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...axle))
    o.quaternion.copy(q).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), spin))
  })
  return (
    <>
      {/* axle from the pivot through the hub */}
      <mesh position={[(centre[0] * (l + 0.12)) / (2 * l), (centre[1] * (l + 0.12)) / (2 * l), (centre[2] * (l + 0.12)) / (2 * l)]} quaternion={new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...axle))}>
        <cylinderGeometry args={[0.02, 0.02, l + 0.12, 10]} />
        <meshStandardMaterial color={rod} />
      </mesh>
      <group ref={g}>
        <mesh>
          <torusGeometry args={[WHEEL_R, 0.028, 12, 64]} />
          <meshStandardMaterial color={rim} metalness={0.3} roughness={0.35} />
        </mesh>
        {[0, 1, 2, 3, 4, 5].map((k) => (
          <mesh key={k} rotation={[0, 0, (k * Math.PI) / 3]}>
            <boxGeometry args={[WHEEL_R * 2, 0.018, 0.012]} />
            <meshStandardMaterial color={k === 0 ? spoke : rim} />
          </mesh>
        ))}
      </group>
    </>
  )
}

function Stand() {
  const col = useCssColor('var(--fill-2)')
  const pivot = useCssColor('var(--fg-2)')
  return (
    <>
      <mesh position={[0, 0, GROUND / 2]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.035, 0.035, -GROUND, 14]} />
        <meshStandardMaterial color={col} />
      </mesh>
      <mesh position={[0, 0, GROUND]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.35, 0.35, 0.04, 32]} />
        <meshStandardMaterial color={col} />
      </mesh>
      <mesh>
        <sphereGeometry args={[0.05, 20, 14]} />
        <meshStandardMaterial color={pivot} />
      </mesh>
    </>
  )
}

export function Gyroscope({ meta, tabs }: SubSimProps) {
  const sim = useSim<'w' | 'l' | 'm'>(
    [
      { id: 'w', label: 'Spin rate', symbol: '\\omega', min: 4, max: 120, step: 1, default: 60, unit: 'rad/s', color: C.w },
      { id: 'l', label: 'Arm length', symbol: 'r', min: 0.2, max: 0.6, step: 0.01, default: 0.4, unit: 'm', color: C.r },
      { id: 'm', label: 'Wheel mass', symbol: 'm', min: 0.5, max: 4, step: 0.1, default: 2, unit: 'kg', color: C.m, advanced: true },
    ],
    { L: { color: C.L }, tau: { color: C.tau }, Om: { color: C.Om } },
  )
  const { w, l, m } = sim.values
  const p = useMemo(() => paramsFor(m, l), [m, l])
  const [steady, setSteady] = useState(true)
  const st = useRef<TopState>(topInit(p, Math.PI / 2, w, true))
  const lastP = useRef(p)
  const trace = useRef<P3[]>([])
  const [, setFrame] = useState(0)
  const live = useRef({ p, w })
  live.current = { p, w }

  const reset = () => {
    st.current = topInit(live.current.p, Math.PI / 2, live.current.w, steady)
    lastP.current = live.current.p
    trace.current = []
  }
  useOnRestart(sim, reset)

  useSimLoop(
    (dt) => {
      const s = st.current
      const { p, w } = live.current
      if (p !== lastP.current) {
        // arm or mass changed mid-run: keep the motion continuous (same θ, θ̇, φ̇)
        const pd = phiDot(lastP.current, s)
        s.pPhi = p.I1 * pd * Math.sin(s.theta) ** 2 + p.I3 * s.omega3 * Math.cos(s.theta)
        lastP.current = p
      }
      if (w !== s.omega3) setSpin(p, s, w) // motor holds the new spin rate
      topStep(p, s, dt)
    },
    () => {
      const s = st.current
      const { a } = topVectors(live.current.p, s)
      const c: P3 = [a[0] * live.current.p.l, a[1] * live.current.p.l, a[2] * live.current.p.l]
      const T = trace.current
      if (!T.length || Math.hypot(T[T.length - 1][0] - c[0], T[T.length - 1][1] - c[1], T[T.length - 1][2] - c[2]) > 0.01) {
        T.push(c)
        if (T.length > TRACE) T.shift()
      }
      setFrame((f) => (f + 1) % 1e6)
    },
    { running: sim.playing, dt: 1 / 480 },
  )

  const s = st.current
  const { a, L, tau } = topVectors(p, s)
  const centre: P3 = [a[0] * l, a[1] * l, a[2] * l]
  const pd = phiDot(p, s)
  const predicted = fastTopPrecession(p, w)
  const dip = ((s.theta - Math.PI / 2) * 180) / Math.PI
  // Spin is drawn slowed so the spokes don't alias; physics uses the real ω.
  const shownSpin = s.psi * Math.min(1, 8 / Math.max(1, w))

  const tour: TourStep[] = [
    {
      text: 'A wheel spinning fast, held at one end only. Instead of falling, it swings around the post: precession.',
      focus: 'w',
      set: { w: 60 },
      onEnter: () => {
        setSteady(true)
        sim.restart()
        setTimeout(() => sim.setPlaying(true), 50)
      },
    },
    {
      text: 'Gravity’s torque $\\boldsymbol\\tau$ (orange) is horizontal and at right angles to $\\mathbf L$ (blue). Since $d\\mathbf L/dt = \\boldsymbol\\tau$, the tip of $\\mathbf L$ moves sideways, not down.',
      term: 'tau',
    },
    {
      text: 'Halve the spin: $\\mathbf L$ is half as long, so the same torque swings it round twice as fast. $\\Omega_p = mgr/(I\\omega)$.',
      focus: 'w',
      set: { w: 30 },
    },
    {
      text: 'Let go without the starting push and it dips and nods while it precesses: nutation. Fast spin keeps the nod tiny.',
      term: 'Om',
      set: { w: 40 },
      onEnter: () => {
        setSteady(false)
        st.current = topInit(live.current.p, Math.PI / 2, 40, false)
        trace.current = []
      },
    },
    {
      text: 'Spin it slowly and the torque wins: there isn’t enough angular momentum to turn, so it falls and swings.',
      focus: 'w',
      set: { w: 6 },
      onEnter: () => {
        st.current = topInit(live.current.p, Math.PI / 2, 6, false)
        trace.current = []
      },
    },
  ]

  const Lscale = 1.4 / (paramsFor(2, 0.4).I3 * 60)
  const Tscale = 1.0 / (2 * G * 0.4)

  return (
    <SimLayout
      meta={{ ...meta, tagline: 'Why a spinning wheel held at one end swings round instead of falling.' }}
      tabs={tabs}
      sim={sim}
      timed={{ live: 'Live: change the spin while it precesses (a motor holds ω).', setup: 'Set up: choose spin and arm, then press Play.' }}
      onReset={() => setSteady(true)}
      equation={
        <EquationCard
          tex={String.raw`\term{Om}{\Omega_p} = \frac{\term{m}{m}\,g\,\term{r}{r}}{I\,\term{w}{\omega}},\qquad \term{tau}{\boldsymbol\tau} = \frac{d\term{L}{\mathbf L}}{dt}`}
          live={String.raw`\term{Om}{\Omega_p} = \frac{\term{m}{${fmt(m, 1)}}(9.81)(\term{r}{${fmt(l, 2)}})}{(${fmt(p.I3, 3)})(\term{w}{${fmt(w, 0)}})} = \term{Om}{${fmt(predicted, 3)}}\ \text{rad/s}`}
          caption={<span className="muted">I = m R² for the wheel (R = {WHEEL_R} m). The simulation solves the full top equations, so it also shows nutation and falling.</span>}
        />
      }
      stage={
        <Scene3D label={`Gyroscope precessing at ${fmt(pd, 2)} rad/s`} initial={{ az: -1.75, el: 0.38, dist: 4.4 }} target={[0, 0, -0.35]}>
          <Stand />
          <Wheel centre={centre} axle={a} spin={shownSpin} l={l} />
          {trace.current.length > 3 && <Line3 pts={trace.current} color={C.Om} width={0.008} />}
          <Arrow3 from={centre} vec={L} scale={Lscale} color={C.L} thickness={1.3} />
          <Arrow3 from={centre} vec={tau} scale={Tscale} color={C.tau} thickness={1.3} />
          <Arrow3 from={[0, 0, 0.08]} vec={[0, 0, pd]} scale={0.45} color={C.Om} thickness={1.2} />
        </Scene3D>
      }
      readouts={
        <>
          <Readout label="Precession, measured" symbol="\dot\phi" value={`${fmt(pd, 3)} rad/s`} color={C.Om} />
          <Readout label="Formula" symbol="mgr/I\omega" value={`${fmt(predicted, 3)} rad/s`} color={C.Om} />
          <Readout label="Below horizontal" value={`${fmt(dip, 1)}°`} color={Math.abs(dip) > 20 ? 'var(--bad)' : undefined} />
          <Readout label="Spin angular momentum" symbol="I\omega" value={`${fmt(p.I3 * w, 2)}`} color={C.L} />
        </>
      }
      extraControls={
        <Toggle
          label="Start already precessing"
          checked={steady}
          onChange={(v) => {
            setSteady(v)
            st.current = topInit(live.current.p, Math.PI / 2, live.current.w, v)
            trace.current = []
          }}
          color={C.Om}
        />
      }
      tour={tour}
      predict={{
        question: 'You double the spin rate. The precession rate…',
        options: [
          { id: 'double', label: 'Doubles' },
          { id: 'half', label: 'Halves' },
          { id: 'same', label: 'Stays the same' },
          { id: 'quarter', label: 'Quarters' },
        ],
        answer: 'half',
        explanation: <>Ω_p = mgr/(Iω): the torque is unchanged but L = Iω is twice as big, so the same push turns it half as fast.</>,
        onReveal: async () => {
          setSteady(true)
          sim.set('w', 40)
          st.current = topInit(live.current.p, Math.PI / 2, 40, true)
          await new Promise((r) => setTimeout(r, 1500))
          await sim.animateTo('w', 80, { duration: 1.2 })
          await new Promise((r) => setTimeout(r, 1500))
        },
        onReset: () => sim.set('w', 60),
      }}
    />
  )
}
