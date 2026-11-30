import { Tex } from './Tex'

/** Small live numeric readout, colour-matched to its term. */
export function Readout({
  label,
  value,
  color,
  symbol,
}: {
  label: string
  value: string
  color?: string
  symbol?: string
}) {
  return (
    <div className="readout" style={{ '--c': color ?? 'var(--fg)' } as React.CSSProperties}>
      <span className="readout-label">
        {label}
        {symbol && <Tex className="readout-symbol">{symbol}</Tex>}
      </span>
      <span className="readout-value">{value}</span>
    </div>
  )
}
