import { useEffect, useLayoutEffect, useRef } from 'react'
import { renderTex } from './tex'
import { useOptionalSim, type TermSpec } from './sim'

interface Props {
  /** Governing equation. Wrap coloured symbols in \term{id}{...}. */
  tex: string
  /** Optional second line with live numbers substituted, also using \term. */
  live?: string
  /** Optional caption under the equation. */
  caption?: React.ReactNode
  /** Override the sim's term palette / active term (for use outside a SimProvider). */
  terms?: Record<string, TermSpec>
  activeTerm?: string | null
  /** Values keyed by term id; a change pulses that term. */
  values?: Record<string, number>
  title?: string
}

/**
 * Governing-equation card.
 *  - Colours each \term{id}{…} to match its control / visual element.
 *  - When a control is active, its term lifts and the rest dim.
 *  - When a term's value changes, it pulses briefly.
 */
export function EquationCard({ tex, live, caption, terms, activeTerm, values, title = 'Governing equation' }: Props) {
  const sim = useOptionalSim()
  const termMap = terms ?? sim?.terms ?? {}
  const active = activeTerm !== undefined ? activeTerm : (sim?.activeTerm ?? null)
  const vals = values ?? (sim?.values as Record<string, number> | undefined)
  const ref = useRef<HTMLDivElement>(null)
  const prev = useRef<Record<string, number>>({})

  // Shrink any line that is wider than the card (phones) instead of clipping it.
  useLayoutEffect(() => {
    const root = ref.current
    if (!root) return
    const fit = () => {
      root.querySelectorAll<HTMLElement>('.katex-display').forEach((el) => {
        el.style.fontSize = ''
        const over = el.scrollWidth / Math.max(1, el.clientWidth)
        if (over > 1.01) {
          const base = parseFloat(getComputedStyle(el).fontSize)
          el.style.fontSize = `${Math.max(base * 0.55, (base / over) * 0.98)}px`
        }
      })
    }
    fit()
    // React to width only: shrinking the text changes the card's height, and
    // re-fitting on that would loop.
    let lastW = root.clientWidth
    const ro = new ResizeObserver(([e]) => {
      const w = Math.round(e.contentRect.width)
      if (w === lastW) return
      lastW = w
      requestAnimationFrame(fit)
    })
    ro.observe(root)
    return () => ro.disconnect()
  }, [tex, live])

  // Colour + active/dim state after every KaTeX render.
  useLayoutEffect(() => {
    const root = ref.current
    if (!root) return
    root.querySelectorAll<HTMLElement>('[data-term]').forEach((el) => {
      const id = el.dataset.term!
      const spec = termMap[id]
      if (spec) el.style.setProperty('--term', spec.color)
      el.classList.toggle('term', true)
      el.classList.toggle('is-active', active === id)
      el.classList.toggle('is-dim', active != null && active !== id)
    })
  })

  // Pulse terms whose value changed (map param id → term via sim specs).
  useEffect(() => {
    const root = ref.current
    if (!root || !vals) return
    const termOf = (pid: string) => sim?.specs.find((s) => s.id === pid)?.term ?? pid
    for (const [k, v] of Object.entries(vals)) {
      const old = prev.current[k]
      if (old !== undefined && old !== v) {
        root.querySelectorAll<HTMLElement>(`[data-term="${termOf(k)}"]`).forEach((el) => {
          // Let a running pulse finish rather than restarting it every frame mid-drag.
          if (el.classList.contains('is-pulsing')) return
          el.classList.add('is-pulsing')
          el.addEventListener('animationend', () => el.classList.remove('is-pulsing'), { once: true })
        })
      }
    }
    prev.current = { ...vals }
  })

  return (
    <section className="eq-card card" ref={ref} aria-label={title}>
      <div className="eq-title eyebrow">{title}</div>
      <div className="eq-main" dangerouslySetInnerHTML={{ __html: renderTex(tex, true) }} />
      {live && <div className="eq-live" dangerouslySetInnerHTML={{ __html: renderTex(live, true) }} />}
      {caption && <div className="eq-caption">{caption}</div>}
    </section>
  )
}
