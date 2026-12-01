import { AnimatePresence, motion } from 'framer-motion'
import { useId, useState, type ReactNode } from 'react'

/* Lightweight UI controls with no KaTeX dependency, so the landing page stays small. */

/** iOS-style segmented control with a spring-animated selection pill. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  showLabel = false,
}: {
  options: { id: T; label: ReactNode }[]
  value: T
  onChange: (v: T) => void
  label: string
  /** Print the label above the control (for when two segmented controls sit together). */
  showLabel?: boolean
}) {
  const layoutId = useId()
  const control = (
    <div className="segmented" role="tablist" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.id}
          role="tab"
          aria-selected={value === o.id}
          className={`segmented-item ${value === o.id ? 'is-on' : ''}`}
          onClick={() => onChange(o.id)}
        >
          {value === o.id && (
            <motion.span
              layoutId={layoutId}
              className="segmented-pill"
              transition={{ type: 'spring', stiffness: 500, damping: 38 }}
            />
          )}
          <span className="segmented-text">{o.label}</span>
        </button>
      ))}
    </div>
  )
  if (!showLabel) return control
  return (
    <div className="seg-wrap">
      <span className="seg-label">{label}</span>
      {control}
    </div>
  )
}

/** Switch. */
export function Toggle({
  label,
  checked,
  onChange,
  color = 'var(--accent)',
}: {
  label: string
  checked: boolean
  onChange: (v: boolean) => void
  color?: string
}) {
  const id = useId()
  return (
    <label className="toggle" htmlFor={id}>
      <span className="toggle-label">{label}</span>
      <input id={id} type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="toggle-track" style={{ '--c': color } as React.CSSProperties} aria-hidden>
        <motion.span
          className="toggle-knob"
          animate={{ x: checked ? 18 : 0 }}
          transition={{ type: 'spring', stiffness: 600, damping: 34 }}
        />
      </span>
    </label>
  )
}

/** "More" disclosure for advanced controls. */
export function More({ children, label = 'More' }: { children: ReactNode; label?: string }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <div className="more">
      <button className="more-btn" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)}>
        {open ? 'Less' : label}
        <motion.svg
          width="10"
          height="10"
          viewBox="0 0 10 10"
          animate={{ rotate: open ? 180 : 0 }}
          transition={{ type: 'spring', stiffness: 400, damping: 30 }}
          aria-hidden
        >
          <path d="M1.5 3.5 5 7l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </motion.svg>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            id={id}
            className="more-body"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 380, damping: 36 }}
          >
            <div className="more-inner">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export function Chip({ children, tone = 'default' }: { children: ReactNode; tone?: 'default' | 'course' }) {
  return <span className={`chip chip-${tone}`}>{children}</span>
}
