import { motion } from 'framer-motion'
import { useId, useState } from 'react'
import { clamp, decimalsFor, niceStep } from '../lib/math/util'
import { useOptionalSim, type ParamSpec } from './sim'
import { Tex } from './Tex'

interface SliderProps {
  label: string
  symbol?: string
  value: number
  min: number
  max: number
  step?: number
  unit?: string
  color?: string
  log?: boolean
  format?: (v: number) => string
  onChange: (v: number) => void
  /** Called with true while the user is interacting (hover, focus, drag). */
  onActive?: (active: boolean) => void
  highlighted?: boolean
}

/**
 * Accessible slider: a real <input type="range"> sits on top (opacity 0) and
 * owns all keyboard / pointer / screen-reader behaviour; the visible track and
 * thumb are drawn underneath so they can be coloured and spring-animated.
 */
export function Slider({
  label,
  symbol,
  value,
  min,
  max,
  step,
  unit,
  color = 'var(--accent)',
  log = false,
  format,
  onChange,
  onActive,
  highlighted = false,
}: SliderProps) {
  const id = useId()
  const [dragging, setDragging] = useState(false)
  const st = step ?? niceStep(max - min)
  const toPos = (v: number) =>
    log ? Math.log(v / min) / Math.log(max / min) : (v - min) / (max - min)
  const fromPos = (p: number) => (log ? min * Math.pow(max / min, p) : min + p * (max - min))
  const pos = clamp(toPos(value), 0, 1)
  const text = format ? format(value) : value.toFixed(decimalsFor(st))

  const active = (on: boolean) => onActive?.(on)

  return (
    <div className={`slider ${highlighted ? 'is-highlighted' : ''}`} style={{ '--c': color } as React.CSSProperties}>
      <div className="slider-head">
        <label htmlFor={id} className="slider-label">
          {label}
          {symbol && (
            <Tex className="slider-symbol" style={{ color }}>
              {symbol}
            </Tex>
          )}
        </label>
        <output htmlFor={id} className="slider-value">
          {text}
          {unit && <span className="slider-unit">{unit}</span>}
        </output>
      </div>
      <div className="slider-track-wrap">
        <div className="slider-track">
          <div className="slider-fill" style={{ width: `${pos * 100}%` }} />
        </div>
        <motion.div
          className="slider-thumb"
          style={{ left: `${pos * 100}%` }}
          animate={{ scale: dragging ? 1.18 : 1 }}
          transition={{ type: 'spring', stiffness: 500, damping: 30 }}
        />
        <input
          id={id}
          className="slider-input"
          type="range"
          min={0}
          max={1}
          step={log ? 0.001 : st / (max - min)}
          value={pos}
          aria-valuetext={`${text}${unit ? ' ' + unit : ''}`}
          onChange={(e) => {
            let v = fromPos(Number(e.target.value))
            if (!log) v = Math.round(v / st) * st
            onChange(clamp(v, min, max))
          }}
          onPointerDown={() => {
            setDragging(true)
            active(true)
          }}
          onPointerUp={() => setDragging(false)}
          onPointerCancel={() => setDragging(false)}
          onPointerEnter={() => active(true)}
          onPointerLeave={() => {
            if (!dragging) active(false)
          }}
          onFocus={() => active(true)}
          onBlur={() => {
            setDragging(false)
            active(false)
          }}
        />
      </div>
    </div>
  )
}

/** Slider bound to a sim parameter by id. Highlights its equation term while active. */
export function ParamSlider({ spec }: { spec: ParamSpec }) {
  const sim = useOptionalSim()
  if (!sim) throw new Error('ParamSlider needs a SimProvider')
  const term = spec.term ?? spec.id
  const color = sim.terms[term]?.color ?? spec.color
  return (
    <Slider
      label={spec.label}
      symbol={spec.symbol}
      value={sim.values[spec.id]}
      min={spec.min}
      max={spec.max}
      step={spec.step}
      unit={spec.unit}
      log={spec.log}
      format={spec.format}
      color={color}
      highlighted={sim.focus === spec.id}
      onChange={(v) => sim.userSet(spec.id, v)}
      onActive={(on) => sim.setActiveTerm(on ? term : null)}
    />
  )
}
