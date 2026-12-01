import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import { useSimContext } from './sim'
import { Tex } from './Tex'

export interface TourStep {
  /** One sentence. May contain inline TeX between $…$. */
  text: string
  /** Param id to point at; its slider rings and its term lifts. */
  focus?: string
  /** Term to highlight if it differs from the focused param's term. */
  term?: string
  /** Params to spring-animate to on entering this step (run in parallel). */
  set?: Record<string, number>
  /** Sim-specific side effect on entering this step (e.g. release the mass). */
  onEnter?: () => void
  /** Whether time runs during this step (default true). */
  play?: boolean
}

/** Splits "text $x^2$ more" into text and inline-TeX pieces. */
export function RichText({ text }: { text: string }) {
  const parts = text.split(/(\$[^$]+\$)/g)
  return (
    <>
      {parts.map((p, i) =>
        p.startsWith('$') && p.endsWith('$') ? <Tex key={i}>{p.slice(1, -1)}</Tex> : <span key={i}>{p}</span>,
      )}
    </>
  )
}

/**
 * Guided tour engine. Each step animates controls with springs and explains
 * the change in one sentence. Skippable at any point; finishing or skipping
 * drops the user into Explore (sandbox) mode.
 */
export function Tour({ steps, onStart }: { steps: TourStep[]; onStart?: () => void }) {
  const sim = useSimContext()
  const [i, setI] = useState(0)
  const [busy, setBusy] = useState(false)
  const started = useRef(false)
  const step = steps[i]

  useEffect(() => {
    if (!started.current) {
      started.current = true
      onStart?.()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    let cancelled = false
    const termOf = (pid?: string) => (pid ? (sim.specs.find((s) => s.id === pid)?.term ?? pid) : null)
    sim.setFocus(step.focus ?? null)
    sim.setActiveTerm(step.term ?? termOf(step.focus))
    sim.setPlaying(step.play ?? true)
    step.onEnter?.()
    if (step.set) {
      setBusy(true)
      Promise.all(Object.entries(step.set).map(([k, v]) => sim.animateTo(k, v))).then(() => {
        if (!cancelled) setBusy(false)
      })
    } else {
      setBusy(false)
    }
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i])

  useEffect(
    () => () => {
      sim.setFocus(null)
      sim.setActiveTerm(null)
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )

  const last = i === steps.length - 1
  const finish = () => sim.setMode('explore')

  return (
    <div className="tour" role="region" aria-label="Guided tour" aria-live="polite">
      <div className="tour-top">
        <span className="eyebrow">
          Step {i + 1} of {steps.length}
        </span>
        <button className="link-btn" onClick={finish}>
          Skip tour
        </button>
      </div>
      <AnimatePresence mode="wait" initial={false}>
        <motion.p
          key={i}
          className="tour-text"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ type: 'spring', stiffness: 380, damping: 32 }}
        >
          <RichText text={step.text} />
        </motion.p>
      </AnimatePresence>
      <div className="tour-bottom">
        <div className="tour-dots" aria-hidden>
          {steps.map((_, k) => (
            <motion.span
              key={k}
              className="tour-dot"
              animate={{ width: k === i ? 18 : 6, opacity: k <= i ? 1 : 0.35 }}
              transition={{ type: 'spring', stiffness: 500, damping: 35 }}
            />
          ))}
        </div>
        <div className="tour-buttons">
          <button className="btn btn-quiet" onClick={() => setI((k) => k - 1)} disabled={i === 0}>
            Back
          </button>
          <button
            className={`btn btn-primary ${busy ? '' : 'is-ready'}`}
            onClick={() => (last ? finish() : setI((k) => k + 1))}
          >
            {last ? 'Explore' : 'Next'}
          </button>
        </div>
      </div>
    </div>
  )
}
