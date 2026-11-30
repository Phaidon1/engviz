import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'

/** Live `prefers-reduced-motion` value. */
export function usePrefersReducedMotion(): boolean {
  return useMediaQuery('(prefers-reduced-motion: reduce)')
}

export function useMediaQuery(query: string): boolean {
  const get = () => (typeof window !== 'undefined' ? window.matchMedia(query).matches : false)
  const [match, setMatch] = useState(get)
  useEffect(() => {
    const mq = window.matchMedia(query)
    const on = () => setMatch(mq.matches)
    on()
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [query])
  return match
}

/** Size of an element in CSS pixels, kept current with ResizeObserver. */
export function useElementSize<T extends HTMLElement>() {
  const ref = useRef<T | null>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      setSize((s) => (s.width === width && s.height === height ? s : { width, height }))
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, size] as const
}

/**
 * Fixed-timestep simulation loop.
 *
 * Physics advances in constant `dt` substeps (default 1/240 s) regardless of
 * display refresh rate, so results are identical on 60 Hz and 120 Hz screens.
 * `render` runs once per animation frame. Paused when the tab is hidden, and
 * the accumulator is capped so a long stall doesn't trigger a spiral of death.
 */
export function useSimLoop(
  step: (dt: number) => void,
  render: () => void,
  { running = true, dt = 1 / 240, maxSubsteps = 32 } = {},
) {
  const stepRef = useRef(step)
  const renderRef = useRef(render)
  stepRef.current = step
  renderRef.current = render

  useEffect(() => {
    let raf = 0
    let last = performance.now()
    let acc = 0
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame)
      if (document.hidden) {
        last = now
        return
      }
      if (running) {
        acc += Math.min(0.25, (now - last) / 1000)
        let n = 0
        while (acc >= dt && n < maxSubsteps) {
          stepRef.current(dt)
          acc -= dt
          n++
        }
        if (n === maxSubsteps) acc = 0
      }
      last = now
      renderRef.current()
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [running, dt, maxSubsteps])
}

/** Resolved CSS custom properties for canvas drawing. Re-reads on colour-scheme change. */
export function useCssVars<K extends string>(names: readonly K[]): Record<K, string> {
  const dark = useMediaQuery('(prefers-color-scheme: dark)')
  const read = useCallback(() => {
    const cs = getComputedStyle(document.documentElement)
    const out = {} as Record<K, string>
    for (const n of names) out[n] = cs.getPropertyValue(`--${n}`).trim()
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [names.join('|')])
  const [vars, setVars] = useState(read)
  useEffect(() => {
    setVars(read())
  }, [dark, read])
  return vars
}

/** localStorage-backed state that degrades to in-memory if storage throws. */
export function useStoredState<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key)
      return raw == null ? initial : (JSON.parse(raw) as T)
    } catch {
      return initial
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value))
    } catch {
      /* private mode etc. */
    }
  }, [key, value])
  return [value, setValue] as const
}
