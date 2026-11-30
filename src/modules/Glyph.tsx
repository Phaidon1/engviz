/**
 * Small animated line drawings for the landing grid. Pure SVG + CSS keyframes,
 * so they cost nothing and stop under prefers-reduced-motion.
 */
const S = { fill: 'none', strokeWidth: 2.2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const

function path(fn: (x: number) => number, x0 = 8, x1 = 112, n = 120) {
  let d = ''
  for (let i = 0; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n
    d += `${i ? 'L' : 'M'}${x.toFixed(1)},${fn(x).toFixed(1)}`
  }
  return d
}

const sq = (k: number) => (x: number) => {
  const t = ((x - 8) / 104) * 2 * Math.PI * 2
  let s = 0
  for (let h = 1; h <= k; h += 2) s += Math.sin(h * t) / h
  return 40 - 22 * s
}

export function Glyph({ id }: { id: string }) {
  switch (id) {
    case 'fourier':
      return (
        <svg viewBox="0 0 120 80" className="glyph">
          <path d={path(sq(1))} stroke="var(--term-1)" {...S} opacity={0.35} />
          <path d={path(sq(3))} stroke="var(--term-1)" {...S} opacity={0.6} />
          <path d={path(sq(15))} stroke="var(--term-1)" {...S} className="g-draw" />
        </svg>
      )
    case 'inertia':
      return (
        <svg viewBox="0 0 120 80" className="glyph">
          <line x1="10" y1="70" x2="110" y2="70" stroke="var(--fill-2)" {...S} />
          <g className="g-roll">
            <circle cx="0" cy="0" r="22" stroke="var(--term-2)" {...S} />
            <line x1="0" y1="0" x2="0" y2="-22" stroke="var(--term-2)" {...S} />
          </g>
        </svg>
      )
    case 'phasors':
      return (
        <svg viewBox="0 0 120 80" className="glyph">
          <circle cx="60" cy="40" r="30" stroke="var(--fill-2)" {...S} />
          <g className="g-spin" style={{ transformOrigin: '60px 40px' }}>
            <line x1="60" y1="40" x2="90" y2="40" stroke="var(--term-1)" {...S} strokeWidth={3} />
            <line x1="60" y1="40" x2="60" y2="18" stroke="var(--term-2)" {...S} strokeWidth={3} />
          </g>
        </svg>
      )
    case 'pid':
      return (
        <svg viewBox="0 0 120 80" className="glyph">
          <line x1="8" y1="28" x2="112" y2="28" stroke="var(--fill-2)" strokeDasharray="4 4" {...S} />
          <path
            d={path((x) => {
              const t = (x - 8) / 14
              return 66 - 38 * (1 - Math.exp(-0.45 * t) * (Math.cos(1.5 * t) + 0.3 * Math.sin(1.5 * t)))
            })}
            stroke="var(--term-3)"
            {...S}
            className="g-draw"
          />
        </svg>
      )
    case 'convolution':
      return (
        <svg viewBox="0 0 120 80" className="glyph">
          <rect x="22" y="30" width="36" height="34" rx="3" fill="var(--term-1)" opacity="0.18" />
          <path d="M22 64V30h36v34" stroke="var(--term-1)" {...S} />
          <g className="g-slide">
            <path d="M40 64 L40 22 L80 64" stroke="var(--term-2)" {...S} />
          </g>
        </svg>
      )
    case 'heat':
      return (
        <svg viewBox="0 0 120 80" className="glyph">
          {[6, 12, 22].map((w, i) => (
            <path
              key={w}
              d={path((x) => 70 - (52 * 6) / w * Math.exp(-(((x - 60) / w) ** 2)) * 0.9)}
              stroke="var(--term-2)"
              opacity={1 - i * 0.3}
              {...S}
            />
          ))}
        </svg>
      )
    case 'linear-algebra':
      return (
        <svg viewBox="0 0 120 80" className="glyph">
          <g className="g-shear" style={{ transformOrigin: '60px 40px' }}>
            {[-2, -1, 0, 1, 2].map((k) => (
              <g key={k}>
                <line x1={60 + k * 16} y1="4" x2={60 + k * 16} y2="76" stroke="var(--fill-2)" strokeWidth={1.2} />
                <line x1="12" y1={40 + k * 16} x2="108" y2={40 + k * 16} stroke="var(--fill-2)" strokeWidth={1.2} />
              </g>
            ))}
            <line x1="60" y1="40" x2="92" y2="40" stroke="var(--term-3)" {...S} strokeWidth={3} />
            <line x1="60" y1="40" x2="60" y2="8" stroke="var(--term-4)" {...S} strokeWidth={3} />
          </g>
        </svg>
      )
    case 'line-surface':
      return (
        <svg viewBox="0 0 120 80" className="glyph">
          {Array.from({ length: 20 }, (_, i) => {
            const x = 14 + (i % 5) * 23
            const y = 12 + Math.floor(i / 5) * 18
            const a = Math.atan2(-(x - 60), y - 40) // swirl
            return (
              <line
                key={i}
                x1={x}
                y1={y}
                x2={x + 7 * Math.cos(a)}
                y2={y + 7 * Math.sin(a)}
                stroke="var(--fg-3)"
                strokeWidth={1.4}
                strokeLinecap="round"
              />
            )
          })}
          <path d="M14 66 C 40 20, 70 80, 106 18" stroke="var(--term-5)" {...S} className="g-draw" />
        </svg>
      )
    case 'theorems':
      return (
        <svg viewBox="0 0 120 80" className="glyph">
          <ellipse cx="60" cy="40" rx="42" ry="28" stroke="var(--term-6)" {...S} />
          {[
            [44, 32],
            [62, 30],
            [78, 40],
            [52, 50],
            [70, 52],
          ].map(([x, y], i) => (
            <g key={i} className="g-spin" style={{ transformOrigin: `${x}px ${y}px`, animationDelay: `${i * -0.4}s` }}>
              <path d={`M${x + 6},${y} A6,6 0 1,1 ${x},${y - 6}`} stroke="var(--fg-3)" strokeWidth={1.4} fill="none" />
            </g>
          ))}
        </svg>
      )
    case 'gyroscope':
      return (
        <svg viewBox="0 0 120 80" className="glyph">
          {/* precession circle traced by the axle tip, seen in perspective */}
          <ellipse cx="34" cy="26" rx="46" ry="9" stroke="var(--fill-2)" strokeDasharray="3 4" {...S} />
          <line x1="34" y1="74" x2="34" y2="26" stroke="var(--fill-2)" {...S} />
          <line x1="34" y1="26" x2="80" y2="30" stroke="var(--fg-3)" {...S} />
          <ellipse cx="80" cy="30" rx="8" ry="22" stroke="var(--term-5)" {...S} />
          <ellipse
            cx="80"
            cy="30"
            rx="8"
            ry="22"
            stroke="var(--term-5)"
            strokeWidth={4}
            fill="none"
            strokeDasharray="10 128"
            className="g-wheel"
          />
          <path d="M98 44 q -6 8 -16 9" stroke="var(--term-2)" {...S} />
          <path d="M82 53 l5 -4 M82 53 l5 3" stroke="var(--term-2)" {...S} />
        </svg>
      )
    case 'rotating-frames':
      return (
        <svg viewBox="0 0 120 80" className="glyph">
          <circle cx="60" cy="40" r="32" stroke="var(--fill-2)" {...S} />
          <path d="M60 40 C 72 34, 86 36, 90 52" stroke="var(--term-4)" {...S} className="g-draw" />
          <line x1="60" y1="40" x2="92" y2="40" stroke="var(--term-1)" strokeDasharray="3 4" {...S} />
        </svg>
      )
    default:
      return <svg viewBox="0 0 120 80" className="glyph" />
  }
}
