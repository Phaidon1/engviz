import { animate } from 'framer-motion'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { usePrefersReducedMotion } from '../lib/hooks'

/**
 * A sim is described by its parameters. Each parameter can be linked to an
 * equation term (same id → same colour → highlights together).
 */
export interface ParamSpec {
  id: string
  /** Plain label, e.g. "Mass". */
  label: string
  /** LaTeX symbol shown beside the label, e.g. "m". */
  symbol?: string
  min: number
  max: number
  step?: number
  default: number
  unit?: string
  /** Term id in the equation this control drives. Defaults to `id`. */
  term?: string
  /** CSS colour (usually var(--term-n)). */
  color?: string
  /** Hidden behind the "More" disclosure. */
  advanced?: boolean
  /** Log-scale slider. */
  log?: boolean
  format?: (v: number) => string
}

export interface TermSpec {
  color: string
  label?: string
}

export type Mode = 'tour' | 'predict' | 'explore'

/**
 * How control changes reach a time-based sim:
 *  - live:  the running sim picks up the new value immediately (see the effect mid-motion)
 *  - setup: you are setting initial conditions; every edit rewinds to t = 0 and pauses
 */
export type EditMode = 'live' | 'setup'

export interface SimApi<K extends string = string> {
  specs: ParamSpec[]
  values: Record<K, number>
  set: (id: K, v: number) => void
  /** Spring-animate a parameter; resolves when settled. Instant under reduced motion. */
  animateTo: (id: K, v: number, opts?: { duration?: number }) => Promise<void>
  reset: () => void
  terms: Record<string, TermSpec>
  activeTerm: string | null
  setActiveTerm: (t: string | null) => void
  /** Control id the tour is currently pointing at. */
  focus: string | null
  setFocus: (id: string | null) => void
  mode: Mode
  setMode: (m: Mode) => void
  reducedMotion: boolean
  /** Whether time is running (time-based sims only). */
  playing: boolean
  setPlaying: (p: boolean) => void
  edit: EditMode
  setEdit: (e: EditMode) => void
  /** Increments on every restart; sims rewind their state to t = 0 when it changes. */
  restartKey: number
  /** Rewind to the initial conditions and pause, so the starting state can be seen. */
  restart: () => void
  /** A user edit from a control: in setup mode it also rewinds to t = 0. */
  userSet: (id: K, v: number) => void
  /** Call from drag handlers that change the initial state, so setup mode rewinds. */
  userEdited: () => void
}

const SimCtx = createContext<SimApi | null>(null)

export function useSimContext<K extends string = string>(): SimApi<K> {
  const ctx = useContext(SimCtx)
  if (!ctx) throw new Error('useSimContext must be used inside <SimProvider>')
  return ctx as unknown as SimApi<K>
}

export function useOptionalSim(): SimApi | null {
  return useContext(SimCtx)
}

/** Build the sim API. Call once per sim, then pass to <SimProvider value={sim}>. */
export function useSim<K extends string>(
  specs: (ParamSpec & { id: K })[],
  terms: Record<string, TermSpec> = {},
  opts: { mode?: Mode; playing?: boolean } = {},
): SimApi<K> {
  const defaults = useMemo(() => {
    const d = {} as Record<K, number>
    for (const s of specs) d[s.id] = s.default
    return d
    // specs are static per sim
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const [values, setValues] = useState<Record<K, number>>(defaults)
  const valuesRef = useRef(values)
  valuesRef.current = values
  const [activeTerm, setActiveTerm] = useState<string | null>(null)
  const [focus, setFocus] = useState<string | null>(null)
  const [mode, setMode] = useState<Mode>(opts.mode ?? 'tour')
  const reducedMotion = usePrefersReducedMotion()
  const running = useRef(new Map<K, { stop: () => void }>())
  const [playing, setPlaying] = useState(opts.playing ?? true)
  const [edit, setEdit] = useState<EditMode>('live')
  const [restartKey, setRestartKey] = useState(0)
  const editRef = useRef(edit)
  editRef.current = edit

  const set = useCallback((id: K, v: number) => {
    running.current.get(id)?.stop()
    running.current.delete(id)
    setValues((prev) => (prev[id] === v ? prev : { ...prev, [id]: v }))
  }, [])

  const animateTo = useCallback(
    (id: K, v: number, opts?: { duration?: number }) => {
      running.current.get(id)?.stop()
      if (reducedMotion) {
        setValues((prev) => ({ ...prev, [id]: v }))
        return Promise.resolve()
      }
      // Springs overshoot; never let a parameter leave its slider range.
      const spec = specs.find((s) => s.id === id)
      const lo = spec?.min ?? -Infinity
      const hi = spec?.max ?? Infinity
      return new Promise<void>((resolve) => {
        const controls = animate(valuesRef.current[id], v, {
          type: 'spring',
          duration: opts?.duration ?? 1.1,
          bounce: 0.15,
          onUpdate: (x) => setValues((prev) => ({ ...prev, [id]: Math.min(hi, Math.max(lo, x)) })),
          onComplete: () => {
            running.current.delete(id)
            resolve()
          },
        })
        running.current.set(id, {
          stop: () => {
            controls.stop()
            resolve()
          },
        })
      })
    },
    // specs are static per sim
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [reducedMotion],
  )

  const reset = useCallback(() => {
    running.current.forEach((c) => c.stop())
    running.current.clear()
    setValues(defaults)
  }, [defaults])

  const restart = useCallback(() => {
    setPlaying(false)
    setRestartKey((k) => k + 1)
  }, [])

  const userEdited = useCallback(() => {
    if (editRef.current === 'setup') restart()
  }, [restart])

  const userSet = useCallback(
    (id: K, v: number) => {
      set(id, v)
      userEdited()
    },
    [set, userEdited],
  )

  const termMap = useMemo(() => {
    const t: Record<string, TermSpec> = { ...terms }
    for (const s of specs) {
      const key = s.term ?? s.id
      if (!t[key] && s.color) t[key] = { color: s.color, label: s.label }
    }
    return t
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return {
    specs,
    values,
    set,
    animateTo,
    reset,
    terms: termMap,
    activeTerm,
    setActiveTerm,
    focus,
    setFocus,
    mode,
    setMode,
    reducedMotion,
    playing,
    setPlaying,
    edit,
    setEdit,
    restartKey,
    restart,
    userSet,
    userEdited,
  }
}

/** Run `fn` whenever the sim is restarted (and once on mount), to rewind state to t = 0. */
export function useOnRestart(sim: { restartKey: number }, fn: () => void) {
  const ref = useRef(fn)
  ref.current = fn
  useEffect(() => {
    ref.current()
  }, [sim.restartKey])
}

export function SimProvider({ value, children }: { value: SimApi<string>; children: ReactNode }) {
  return <SimCtx.Provider value={value}>{children}</SimCtx.Provider>
}
