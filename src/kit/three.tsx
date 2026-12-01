import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { useMediaQuery } from '../lib/hooks'
import type { P3 } from '../lib/math/fields'

/*
 * Small 3D kit on @react-three/fiber. World is z-up (like the maths), the
 * camera orbits the origin with a hand-written controller (drag to orbit,
 * scroll or pinch to zoom). Colours come from the same CSS tokens as 2D.
 */

/** Resolve a CSS colour (including var(--x)) to a THREE.Color. Re-reads on theme change. */
export function useCssColor(c: string): THREE.Color {
  const dark = useMediaQuery('(prefers-color-scheme: dark)')
  return useMemo(() => {
    const v = c.startsWith('var(') ? getComputedStyle(document.documentElement).getPropertyValue(c.slice(4, -1).trim()).trim() : c
    return new THREE.Color(v || '#888')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c, dark])
}

interface OrbitState {
  az: number
  el: number
  dist: number
}

function OrbitRig({ state, target }: { state: React.MutableRefObject<OrbitState>; target: P3 }) {
  const { camera } = useThree()
  useFrame(() => {
    const { az, el, dist } = state.current
    camera.up.set(0, 0, 1)
    camera.position.set(
      target[0] + dist * Math.cos(el) * Math.cos(az),
      target[1] + dist * Math.cos(el) * Math.sin(az),
      target[2] + dist * Math.sin(el),
    )
    camera.lookAt(target[0], target[1], target[2])
  })
  return null
}

/** Shared flag so a draggable object can stop the orbit while it is being dragged. */
export const orbitLock = { current: false }

export function Scene3D({
  children,
  height = 440,
  initial = { az: -0.9, el: 0.45, dist: 7.5 },
  target = [0, 0, 0],
  label,
}: {
  children: ReactNode
  height?: number
  initial?: OrbitState
  target?: P3
  label: string
}) {
  const orbit = useRef<OrbitState>({ ...initial })
  const drag = useRef<{ x: number; y: number } | null>(null)
  const pinch = useRef<{ d: number; dist: number } | null>(null)
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const wrap = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = wrap.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      orbit.current.dist = Math.min(16, Math.max(3, orbit.current.dist * Math.exp(e.deltaY * 0.001)))
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])

  return (
    <div
      ref={wrap}
      className="scene3d"
      style={{ height }}
      role="img"
      aria-label={label}
      onPointerDown={(e) => {
        pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
        if (pointers.current.size === 2) {
          const [a, b] = [...pointers.current.values()]
          pinch.current = { d: Math.hypot(a.x - b.x, a.y - b.y), dist: orbit.current.dist }
          drag.current = null
        } else drag.current = { x: e.clientX, y: e.clientY }
      }}
      onPointerMove={(e) => {
        if (pointers.current.has(e.pointerId)) pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
        if (pinch.current && pointers.current.size === 2) {
          const [a, b] = [...pointers.current.values()]
          const d = Math.hypot(a.x - b.x, a.y - b.y)
          orbit.current.dist = Math.min(16, Math.max(3, (pinch.current.dist * pinch.current.d) / Math.max(d, 1)))
          return
        }
        if (!drag.current || orbitLock.current) return
        const dx = e.clientX - drag.current.x
        const dy = e.clientY - drag.current.y
        drag.current = { x: e.clientX, y: e.clientY }
        orbit.current.az -= dx * 0.008
        orbit.current.el = Math.min(1.45, Math.max(-0.3, orbit.current.el + dy * 0.008))
      }}
      onPointerUp={(e) => {
        pointers.current.delete(e.pointerId)
        if (pointers.current.size < 2) pinch.current = null
        drag.current = null
      }}
      onPointerCancel={(e) => {
        pointers.current.delete(e.pointerId)
        pinch.current = null
        drag.current = null
      }}
    >
      <Canvas dpr={[1, 2]} camera={{ fov: 38, near: 0.1, far: 100 }} gl={{ antialias: true, alpha: true }}>
        <ambientLight intensity={0.9} />
        <directionalLight position={[4, -3, 8]} intensity={1.4} />
        <directionalLight position={[-5, 4, 2]} intensity={0.4} />
        <OrbitRig state={orbit} target={target} />
        {children}
      </Canvas>
      <span className="scene3d-hint">Drag to orbit · scroll or pinch to zoom</span>
    </div>
  )
}

/* ───────────── Arrows ───────────── */

const ARROW_GEOM = (() => {
  // unit arrow along +Z from 0 to 1
  const shaft = new THREE.CylinderGeometry(0.035, 0.035, 0.72, 10)
  shaft.rotateX(Math.PI / 2)
  shaft.translate(0, 0, 0.36)
  const head = new THREE.ConeGeometry(0.1, 0.28, 14)
  head.rotateX(Math.PI / 2)
  head.translate(0, 0, 0.86)
  return mergeGeometries([shaft, head])!
})()

const Z = new THREE.Vector3(0, 0, 1)

/** A single arrow from `from` along `vec` (length = |vec| × scale). */
export function Arrow3({ from, vec, color, scale = 1, thickness = 1 }: { from: P3; vec: P3; color: string; scale?: number; thickness?: number }) {
  const col = useCssColor(color)
  const ref = useRef<THREE.Mesh>(null)
  const len = Math.hypot(...vec) * scale
  useLayoutEffect(() => {
    const m = ref.current
    if (!m) return
    m.position.set(...from)
    const dir = new THREE.Vector3(...vec).normalize()
    m.quaternion.setFromUnitVectors(Z, len > 1e-9 ? dir : Z)
    m.scale.set(thickness * Math.max(0.6, Math.min(1.6, len)), thickness * Math.max(0.6, Math.min(1.6, len)), Math.max(len, 1e-4))
  })
  return (
    <mesh ref={ref} geometry={ARROW_GEOM} visible={len > 1e-4}>
      <meshStandardMaterial color={col} roughness={0.5} />
    </mesh>
  )
}

/** Instanced field arrows on a grid; length capped, colour fades with strength. */
export function FieldArrows3({
  F,
  min,
  max,
  n,
  color = 'var(--fg-3)',
  maxLen = 0.55,
}: {
  F: (p: P3) => P3
  min: P3
  max: P3
  n: [number, number, number]
  color?: string
  maxLen?: number
}) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const col = useCssColor(color)
  const count = n[0] * n[1] * n[2]
  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    const pts: { p: P3; f: P3; m: number }[] = []
    let maxM = 1e-9
    for (let i = 0; i < n[0]; i++)
      for (let j = 0; j < n[1]; j++)
        for (let k = 0; k < n[2]; k++) {
          const p: P3 = [
            min[0] + ((max[0] - min[0]) * (i + 0.5)) / n[0],
            min[1] + ((max[1] - min[1]) * (j + 0.5)) / n[1],
            min[2] + ((max[2] - min[2]) * (k + 0.5)) / n[2],
          ]
          const f = F(p)
          const m = Math.hypot(...f)
          maxM = Math.max(maxM, m)
          pts.push({ p, f, m })
        }
    const mat = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const c = new THREE.Color()
    pts.forEach(({ p, f, m }, idx) => {
      const rel = Math.min(1, m / maxM)
      const len = maxLen * (0.35 + 0.65 * Math.sqrt(rel))
      q.setFromUnitVectors(Z, m > 1e-9 ? new THREE.Vector3(...f).normalize() : Z)
      const origin = new THREE.Vector3(...p).addScaledVector(new THREE.Vector3(...f).normalize(), -len / 2)
      mat.compose(origin, q, new THREE.Vector3(0.7, 0.7, m > 1e-9 ? len : 1e-4))
      mesh.setMatrixAt(idx, mat)
      c.copy(col).lerp(new THREE.Color(0.5, 0.5, 0.5), 0.6 * (1 - rel))
      mesh.setColorAt(idx, c)
    })
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  })
  return (
    <instancedMesh ref={ref} args={[ARROW_GEOM, undefined, count]}>
      <meshStandardMaterial roughness={0.6} transparent opacity={0.75} />
    </instancedMesh>
  )
}

/* ───────────── Coloured surfaces ───────────── */

export interface SurfaceSample {
  p: P3
  value: number
}

/**
 * Parametric surface on [0,1]² with a diverging colour map: negative → `neg`,
 * positive → `pos`, zero → neutral. `range` sets the value mapped to full colour.
 */
export function ColouredSurface({
  sample,
  nu = 48,
  nv = 48,
  range,
  pos = 'var(--term-2)',
  neg = 'var(--term-1)',
  opacity = 0.92,
  onPointerDown,
}: {
  sample: (u: number, v: number) => SurfaceSample
  nu?: number
  nv?: number
  range: number
  pos?: string
  neg?: string
  opacity?: number
  onPointerDown?: (e: { stopPropagation: () => void; pointerId: number }) => void
}) {
  const cPos = useCssColor(pos)
  const cNeg = useCssColor(neg)
  const dark = useMediaQuery('(prefers-color-scheme: dark)')
  const neutral = useMemo(() => new THREE.Color(dark ? '#3a3a3e' : '#e9e9ee'), [dark])
  const geom = useMemo(() => new THREE.BufferGeometry(), [])
  useLayoutEffect(() => {
    const posArr = new Float32Array((nu + 1) * (nv + 1) * 3)
    const colArr = new Float32Array((nu + 1) * (nv + 1) * 3)
    const c = new THREE.Color()
    for (let i = 0; i <= nu; i++)
      for (let j = 0; j <= nv; j++) {
        const { p, value } = sample(i / nu, j / nv)
        const k = (i * (nv + 1) + j) * 3
        posArr.set(p, k)
        const t = Math.max(-1, Math.min(1, value / range))
        c.copy(neutral).lerp(t >= 0 ? cPos : cNeg, Math.pow(Math.abs(t), 0.7))
        colArr.set([c.r, c.g, c.b], k)
      }
    const idx: number[] = []
    for (let i = 0; i < nu; i++)
      for (let j = 0; j < nv; j++) {
        const a = i * (nv + 1) + j
        const b = a + nv + 1
        idx.push(a, b, a + 1, b, b + 1, a + 1)
      }
    geom.setAttribute('position', new THREE.BufferAttribute(posArr, 3))
    geom.setAttribute('color', new THREE.BufferAttribute(colArr, 3))
    geom.setIndex(idx)
    geom.computeVertexNormals()
  })
  useEffect(() => () => geom.dispose(), [geom])
  return (
    <mesh geometry={geom} onPointerDown={onPointerDown}>
      <meshStandardMaterial vertexColors side={THREE.DoubleSide} transparent={opacity < 1} opacity={opacity} roughness={0.55} depthWrite={opacity >= 1} />
    </mesh>
  )
}

/** Thin line through 3D points. */
export function Line3({ pts, color, width = 0.025, closed = false }: { pts: P3[]; color: string; width?: number; closed?: boolean }) {
  const col = useCssColor(color)
  const geom = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), closed)
    return new THREE.TubeGeometry(curve, Math.max(32, pts.length * 2), width, 8, closed)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(pts), width, closed])
  useEffect(() => () => geom.dispose(), [geom])
  return (
    <mesh geometry={geom}>
      <meshStandardMaterial color={col} roughness={0.4} />
    </mesh>
  )
}

/** Faint ground grid and axes in the z = 0 plane. */
export function Ground({ size = 6 }: { size?: number }) {
  const col = useCssColor('var(--fg-3)')
  const geom = useMemo(() => {
    const pts: number[] = []
    for (let k = -size / 2; k <= size / 2; k += 0.5) {
      pts.push(k, -size / 2, 0, k, size / 2, 0, -size / 2, k, 0, size / 2, k, 0)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
    return g
  }, [size])
  return (
    <lineSegments geometry={geom}>
      <lineBasicMaterial color={col} transparent opacity={0.18} />
    </lineSegments>
  )
}
