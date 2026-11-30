import { AnimatePresence, motion } from 'framer-motion'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useCourseTags } from '../app/prefs'
import { Chip, Toggle } from '../kit/controls'
import { Glyph } from '../modules/Glyph'
import { MODULES, SUBJECTS, type Subject } from '../modules/registry'

const spring = { type: 'spring', stiffness: 380, damping: 34 } as const

export function Home() {
  const [filter, setFilter] = useState<Subject | 'All'>('All')
  const [showCourses, setShowCourses] = useCourseTags()
  const shown = useMemo(
    () => (filter === 'All' ? MODULES : MODULES.filter((m) => m.subjects.includes(filter))),
    [filter],
  )

  return (
    <>
      <section className="hero container">
        <motion.p className="eyebrow" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={spring}>
          Engineering, visualised
        </motion.p>
        <motion.h1
          className="display"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ...spring, delay: 0.05 }}
        >
          Intuition.
        </motion.h1>
        <motion.p
          className="lede hero-lede"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ...spring, delay: 0.1 }}
        >
          Drag it, slide it, watch the maths move. Eleven of the ideas engineers find hardest, built so you can feel
          them before you memorise them.
        </motion.p>
        <motion.div
          className="hero-ctas"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ...spring, delay: 0.15 }}
        >
          <a className="btn btn-primary btn-lg" href="#topics">
            Browse topics
          </a>
          <Link className="btn btn-quiet btn-lg" to="/kit">
            Try the kit preview
          </Link>
        </motion.div>
      </section>

      <section id="topics" className="topics container">
        <div className="topics-bar">
          <div className="filter-chips" role="tablist" aria-label="Filter by subject">
            {(['All', ...SUBJECTS] as const).map((s) => (
              <button
                key={s}
                role="tab"
                aria-selected={filter === s}
                className={`filter-chip ${filter === s ? 'is-on' : ''}`}
                onClick={() => setFilter(s)}
              >
                {s}
              </button>
            ))}
          </div>
          <Toggle label="Cornell courses" checked={showCourses} onChange={setShowCourses} />
        </div>

        <motion.ul className="topic-grid" layout>
          <AnimatePresence initial={false}>
            {shown.map((m) => (
              <motion.li
                key={m.id}
                layout
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.96 }}
                transition={spring}
              >
                <Link to={`/m/${m.id}`} className="topic-card card">
                  <div className="topic-art">
                    <Glyph id={m.id} />
                  </div>
                  <div className="topic-body">
                    <div className="topic-row">
                      <h3 className="topic-title">{m.title}</h3>
                      {!m.live && <span className="soon">Phase {m.phase}</span>}
                    </div>
                    <p className="topic-tagline">{m.tagline}</p>
                    <div className="topic-tags">
                      {m.subjects.map((s) => (
                        <Chip key={s}>{s}</Chip>
                      ))}
                      {showCourses && m.courses?.map((c) => <Chip key={c} tone="course">{c}</Chip>)}
                    </div>
                  </div>
                </Link>
              </motion.li>
            ))}
          </AnimatePresence>
        </motion.ul>
      </section>
    </>
  )
}
