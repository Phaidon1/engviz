import { AnimatePresence, motion } from 'framer-motion'
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useCourseTags } from '../app/prefs'
import type { ModuleMeta } from '../modules/registry'
import { Chip, More, Segmented } from './controls'
import { PredictCard } from './PredictCard'
import { SimProvider, type Mode, type SimApi } from './sim'
import { ParamSlider } from './Slider'
import { Tour, type TourStep } from './Tour'
import { Transport } from './Transport'

const MAX_VISIBLE_CONTROLS = 4

interface Props {
  meta: Pick<ModuleMeta, 'title' | 'subjects' | 'courses'> & { tagline?: string }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  sim: SimApi<any>
  equation: ReactNode
  stage: ReactNode
  /** Live readouts shown under the stage. */
  readouts?: ReactNode
  tour: TourStep[]
  onTourStart?: () => void
  predict: React.ComponentProps<typeof PredictCard>
  /** Extra non-slider controls (toggles etc.). Count toward the visible budget. */
  extraControls?: ReactNode
  extraAdvanced?: ReactNode
  /** Optional sub-sim switcher (e.g. "Linear · Rod · Ramp · Skater"). One sim on screen at a time. */
  tabs?: ReactNode
  onReset?: () => void
  /** Param ids to hide right now (e.g. no C slider for a pure inductor). */
  hide?: string[]
  /** Time-based sim: show play / restart / live-vs-setup under the stage. */
  timed?: boolean | { live?: string; setup?: string }
}

/**
 * Standard page for every sim:
 *   header · equation card · stage (+ readouts) | rail: mode switch, mode panel, controls.
 * On narrow screens the rail stacks under the stage.
 */
export function SimLayout({
  meta,
  sim,
  equation,
  stage,
  readouts,
  tour,
  onTourStart,
  predict,
  extraControls,
  extraAdvanced,
  tabs,
  onReset,
  hide = [],
  timed = false,
}: Props) {
  const [showCourses] = useCourseTags()
  // On phones the stage pins under the nav, unless it is too tall to leave room for the controls.
  const stageRef = useRef<HTMLDivElement>(null)
  const [tall, setTall] = useState(false)
  useLayoutEffect(() => {
    const el = stageRef.current
    if (!el) return
    const check = () => setTall(el.offsetHeight > window.innerHeight * 0.6)
    const ro = new ResizeObserver(check)
    ro.observe(el)
    window.addEventListener('resize', check)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', check)
    }
  }, [])
  const shown = sim.specs.filter((s) => !hide.includes(s.id))
  const basic = shown.filter((s) => !s.advanced)
  const advanced = shown.filter((s) => s.advanced)
  if (import.meta.env.DEV && basic.length > MAX_VISIBLE_CONTROLS) {
    console.warn(`[${meta.title}] ${basic.length} visible controls; design budget is ${MAX_VISIBLE_CONTROLS}. Mark some advanced.`)
  }
  const reset = () => {
    sim.reset()
    onReset?.()
    if (timed) sim.restart()
  }
  const predictProps = {
    ...predict,
    onReveal: async () => {
      sim.setPlaying(true)
      await predict.onReveal?.()
    },
  }

  return (
    <SimProvider value={sim}>
      <div className="sim container">
        <header className="sim-head">
          <Link to="/" className="back-link">
            <svg width="8" height="13" viewBox="0 0 8 13" aria-hidden>
              <path d="M6.5 1.5 1.5 6.5l5 5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
            All topics
          </Link>
          <div className="sim-tags">
            {meta.subjects.map((s) => (
              <Chip key={s}>{s}</Chip>
            ))}
            {showCourses && meta.courses?.map((c) => <Chip key={c} tone="course">{c}</Chip>)}
          </div>
          <h1 className="headline">{meta.title}</h1>
          {meta.tagline && <p className="lede">{meta.tagline}</p>}
          {tabs && <div className="sim-tabs">{tabs}</div>}
        </header>

        <div className="sim-grid">
          <div className="sim-main">
            {equation}
            <div ref={stageRef} className={`stage ${tall ? 'stage-tall' : ''}`}>
              {stage}
              {timed && <Transport hint={typeof timed === 'object' ? timed : undefined} />}
            </div>
            {readouts && <div className="readouts">{readouts}</div>}
          </div>

          <aside className="sim-rail">
            <Segmented<Mode>
              label="Mode"
              value={sim.mode}
              onChange={sim.setMode}
              options={[
                { id: 'tour', label: 'Tour' },
                { id: 'predict', label: 'Predict' },
                { id: 'explore', label: 'Explore' },
              ]}
            />
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={sim.mode}
                className="mode-panel glass"
                initial={{ opacity: 0, y: 10, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.98 }}
                transition={{ type: 'spring', stiffness: 420, damping: 34 }}
              >
                {sim.mode === 'tour' && <Tour steps={tour} onStart={onTourStart} />}
                {sim.mode === 'predict' && <PredictCard {...predictProps} />}
                {sim.mode === 'explore' && (
                  <div className="explore">
                    <span className="eyebrow">Explore</span>
                    <p className="explore-text">Free play. Drag anything that looks draggable, or change the controls below.</p>
                    <div className="explore-actions">
                      <button className="btn btn-quiet" onClick={reset}>
                        Reset
                      </button>
                      <button className="btn btn-quiet" onClick={() => sim.setMode('tour')}>
                        Replay tour
                      </button>
                    </div>
                  </div>
                )}
              </motion.div>
            </AnimatePresence>

            <section className="controls glass" aria-label="Controls">
              {basic.map((s) => (
                <ParamSlider key={s.id} spec={s} />
              ))}
              {extraControls}
              {(advanced.length > 0 || extraAdvanced) && (
                <More>
                  {advanced.map((s) => (
                    <ParamSlider key={s.id} spec={s} />
                  ))}
                  {extraAdvanced}
                </More>
              )}
            </section>
          </aside>
        </div>
      </div>
    </SimProvider>
  )
}
