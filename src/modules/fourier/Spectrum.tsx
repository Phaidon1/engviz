import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { CanvasBox, localPoint, setFont, useCanvas } from '../../kit/Canvas'
import { Segmented, Toggle } from '../../kit/controls'
import { EquationCard } from '../../kit/EquationCard'
import { Readout } from '../../kit/Readout'
import { useSim } from '../../kit/sim'
import { SimLayout } from '../../kit/SimLayout'
import type { TourStep } from '../../kit/Tour'
import { playPeriodic, type Voice } from '../../lib/audio'
import { fft, ifft } from '../../lib/math/fft'
import { clamp, fmt } from '../../lib/math/util'
import type { SubSimProps } from '../ModuleShell'

const N = 256
const SHOWN = 32
const C = { x: 'var(--term-1)', X: 'var(--term-3)', cut: 'var(--term-2)', rec: 'var(--term-5)' }

type Preset = 'square' | 'sawtooth' | 'chord' | 'drawn'

function presetSignal(p: Exclude<Preset, 'drawn'>) {
  return Float64Array.from({ length: N }, (_, n) => {
    const t = n / N
    if (p === 'square') return t < 0.5 ? 0.8 : -0.8
    if (p === 'sawtooth') return 1.6 * (t - 0.5)
    return 0.6 * Math.sin(2 * Math.PI * t) + 0.35 * Math.sin(2 * Math.PI * 3 * t + 0.6) + 0.25 * Math.sin(2 * Math.PI * 7 * t)
  })
}

export function Spectrum({ meta, tabs }: SubSimProps) {
  const sim = useSim<'cutoff' | 'f0'>(
    [
      { id: 'cutoff', label: 'Keep harmonics up to', symbol: 'k_c', min: 1, max: SHOWN, step: 1, default: SHOWN, color: C.cut, format: (v) => String(Math.round(v)) },
      { id: 'f0', label: 'Pitch', symbol: 'f_0', min: 110, max: 880, step: 1, log: true, default: 220, unit: 'Hz', format: (v) => String(Math.round(v)) },
    ],
    { x: { color: C.x }, X: { color: C.X }, rec: { color: C.rec } },
  )
  const cutoff = Math.round(sim.values.cutoff)
  const [preset, setPreset] = useState<Preset>('square')
  const [signal, setSignal] = useState(() => presetSignal('square'))
  const [muted, setMuted] = useState<Set<number>>(new Set())
  const [playing, setPlaying] = useState(false)
  const voice = useRef<Voice | null>(null)
  const drawingAt = useRef<{ n: number; v: number } | null>(null)
  const cv = useCanvas((w) => Math.max(380, Math.min(500, w * 0.6)))

  const userSignal = useRef<Float64Array | null>(null)
  const choose = (p: Exclude<Preset, 'drawn'>) => {
    setPreset(p)
    setSignal(presetSignal(p))
    setMuted(new Set())
  }
  /** "Yours": bring back your last drawing, or a blank line to draw on. */
  const choosePreset = (p: Preset) => {
    if (p !== 'drawn') return choose(p)
    setPreset('drawn')
    setMuted(new Set())
    setSignal(userSignal.current ? Float64Array.from(userSignal.current) : new Float64Array(N))
  }

  const { amp, recon, kept } = useMemo(() => {
    const re = Float64Array.from(signal)
    const im = new Float64Array(N)
    fft(re, im)
    const a = new Float64Array(N / 2 + 1)
    for (let k = 0; k <= N / 2; k++) a[k] = (Math.hypot(re[k], im[k]) / N) * (k === 0 || k === N / 2 ? 1 : 2)
    // Filter: keep DC, harmonics 1..cutoff that are not muted (and their mirror bins)
    let keptCount = 0
    for (let k = 1; k <= N / 2; k++) {
      const keep = k <= cutoff && !muted.has(k)
      if (keep && a[k] > 1e-4) keptCount++
      if (!keep) {
        re[k] = im[k] = 0
        if (k !== N / 2) re[N - k] = im[N - k] = 0
      }
    }
    ifft(re, im)
    return { amp: a, recon: re, kept: keptCount }
  }, [signal, cutoff, muted])

  // Keep the tone in sync with the reconstruction while playing
  useEffect(() => {
    if (playing) voice.current?.update(recon)
  }, [recon, playing])
  useEffect(() => () => voice.current?.stop(), [])
  const togglePlay = (on: boolean) => {
    if (on) voice.current = playPeriodic(recon, sim.values.f0)
    else voice.current?.stop()
    if (!on) voice.current = null
    setPlaying(on)
  }
  // Restart on pitch change (buffer is pitch-specific)
  const lastF0 = useRef(sim.values.f0)
  useEffect(() => {
    if (!playing || Math.abs(lastF0.current - sim.values.f0) < 1) return
    lastF0.current = sim.values.f0
    voice.current?.stop()
    voice.current = playPeriodic(recon, sim.values.f0)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sim.values.f0])

  // Layout of the single canvas
  const pad = 18
  const topH = cv.height * 0.5
  const barTop = topH + 46
  const barBottom = cv.height - 26
  const plotW = cv.width - 2 * pad
  const bw = plotW / SHOWN
  const ampMax = Math.max(0.2, ...Array.from(amp.slice(1, SHOWN + 1)))

  useLayoutEffect(() => cv.paint((ctx, w, _h, col) => {
    const ty = (v: number) => 12 + (1 - (v + 1.1) / 2.2) * (topH - 24)
    const tx = (n: number) => pad + (n / N) * (w - 2 * pad)
    ctx.strokeStyle = col('var(--fill-2)')
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(pad, ty(0))
    ctx.lineTo(w - pad, ty(0))
    ctx.stroke()
    // original (drawn) signal
    ctx.strokeStyle = col(C.x)
    ctx.lineWidth = 2.4
    ctx.beginPath()
    for (let n = 0; n < N; n++) (n ? ctx.lineTo(tx(n), ty(signal[n])) : ctx.moveTo(tx(n), ty(signal[n])))
    ctx.stroke()
    // reconstruction
    ctx.strokeStyle = col(C.rec)
    ctx.lineWidth = 2
    ctx.setLineDash([6, 4])
    ctx.beginPath()
    for (let n = 0; n < N; n++) (n ? ctx.lineTo(tx(n), ty(recon[n])) : ctx.moveTo(tx(n), ty(recon[n])))
    ctx.stroke()
    ctx.setLineDash([])
    setFont(ctx, 12)
    ctx.fillStyle = col('var(--fg-3)')
    ctx.fillText('One period of x(t): drag here to draw', pad, topH + 8)
    if (signal.every((v) => v === 0)) {
      setFont(ctx, 17, 500)
      ctx.textAlign = 'center'
      ctx.fillStyle = col('var(--fg-2)')
      ctx.fillText('Press and drag across here to draw a signal', w / 2, topH / 2 - 14)
      ctx.textAlign = 'left'
      setFont(ctx, 12)
      ctx.fillStyle = col('var(--fg-3)')
    }
    ctx.fillText('Amplitude of each harmonic: tap a bar to mute it', pad, barTop - 12)

    // spectrum bars
    const sy = (a: number) => barBottom - (a / ampMax) * (barBottom - barTop)
    for (let k = 1; k <= SHOWN; k++) {
      const x = pad + (k - 0.5) * bw
      const on = k <= cutoff && !muted.has(k)
      ctx.fillStyle = col(on ? C.X : 'var(--fill-2)')
      const y = sy(amp[k])
      const bwid = Math.max(2, bw * 0.55)
      ctx.beginPath()
      ctx.roundRect(x - bwid / 2, y, bwid, Math.max(1.5, barBottom - y), 3)
      ctx.fill()
      if (k % 2 === 1 || bw > 22) {
        ctx.fillStyle = col('var(--fg-3)')
        ctx.textAlign = 'center'
        ctx.fillText(String(k), x, barBottom + 15)
        ctx.textAlign = 'left'
      }
    }
    // cutoff marker
    const cx = pad + cutoff * bw
    ctx.strokeStyle = col(C.cut)
    ctx.setLineDash([4, 4])
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.moveTo(cx, barTop - 4)
    ctx.lineTo(cx, barBottom)
    ctx.stroke()
    ctx.setLineDash([])
  }))

  const onDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const p = localPoint(e, e.currentTarget)
    if (p.y < topH) {
      e.currentTarget.setPointerCapture(e.pointerId)
      drawingAt.current = null
      drawAt(p)
      sim.setActiveTerm('x')
    } else if (p.y > barTop - 10) {
      const k = Math.floor((p.x - pad) / bw) + 1
      if (k >= 1 && k <= SHOWN) {
        setMuted((m) => {
          const n = new Set(m)
          n.has(k) ? n.delete(k) : n.add(k)
          return n
        })
        sim.setActiveTerm('X')
      }
    }
  }
  const drawAt = (p: { x: number; y: number }) => {
    const n = clamp(Math.round(((p.x - pad) / (cv.width - 2 * pad)) * N), 0, N - 1)
    const v = clamp(1.1 - ((p.y - 12) / (topH - 24)) * 2.2, -1, 1)
    const prev = drawingAt.current ?? { n, v }
    setSignal((s) => {
      const next = Float64Array.from(s)
      // fill every sample between the last pointer position and this one
      const [a, b] = prev.n <= n ? [prev, { n, v }] : [{ n, v }, prev]
      for (let i = a.n; i <= b.n; i++) next[i] = b.n === a.n ? v : a.v + ((b.v - a.v) * (i - a.n)) / (b.n - a.n)
      return next
    })
    drawingAt.current = { n, v }
    setPreset('drawn')
  }

  const tour: TourStep[] = [
    {
      text: 'A square wave: its spectrum has only odd harmonics, each smaller in proportion to $1/k$.',
      term: 'X',
      set: { cutoff: SHOWN },
      onEnter: () => choose('square'),
    },
    { text: 'Low-pass it: keep only harmonics up to 5. The dashed rebuild loses its sharp corners.', focus: 'cutoff', set: { cutoff: 5 } },
    { text: 'Press Play to hear it, then drag the cutoff. More harmonics sound brighter and buzzier; fewer sound like a flute.', focus: 'cutoff', set: { cutoff: 15 } },
    { text: 'Tap any bar to mute that component, or draw your own signal in the top plot and watch its spectrum change.', term: 'x' },
  ]

  return (
    <SimLayout
      meta={{ ...meta, tagline: 'Draw a signal, see its spectrum, mute components and hear the difference.' }}
      tabs={tabs}
      sim={sim}
      onTourStart={() => choose('square')}
      onReset={() => choose('square')}
      equation={
        <EquationCard
          tex={String.raw`\term{X}{X_k} = \sum_{n=0}^{N-1} \term{x}{x_n}\, e^{-2\pi i k n / N}`}
          live={String.raw`\term{rec}{\hat{x}_n} = \frac{1}{N}\sum_{|k| \le \term{cutoff}{${cutoff}}} \term{X}{X_k}\, e^{2\pi i k n/N}`}
        />
      }
      stage={<CanvasBox c={cv} label="Signal and its spectrum" className="draggable-canvas" onPointerDown={onDown} onPointerMove={(e) => drawingAt.current !== null && drawAt(localPoint(e, e.currentTarget))} onPointerUp={() => {
            if (drawingAt.current) userSignal.current = Float64Array.from(signal)
            drawingAt.current = null
            sim.setActiveTerm(null)
          }} />}
      readouts={
        <>
          <Readout label="Harmonics kept" value={String(kept)} color={C.X} />
          <Readout label="Fundamental" symbol="|X_1|" value={fmt(amp[1], 3)} color={C.X} />
          <Readout label="DC level" symbol="X_0" value={fmt(amp[0], 3)} />
        </>
      }
      extraControls={
        <>
          <Segmented<Preset>
            label="Signal"
            value={preset}
            onChange={choosePreset}
            options={[
              { id: 'square', label: 'Square' },
              { id: 'sawtooth', label: 'Saw' },
              { id: 'chord', label: 'Mix' },
              { id: 'drawn', label: 'Yours' },
            ]}
          />
          <Toggle label="Play sound" checked={playing} onChange={togglePlay} color={C.rec} />
        </>
      }
      tour={tour}
      predict={{
        question: 'Which harmonics make up a square wave?',
        options: [
          { id: 'all', label: 'All of them' },
          { id: 'odd', label: 'Odd ones only' },
          { id: 'even', label: 'Even ones only' },
          { id: 'one', label: 'Just the first' },
        ],
        answer: 'odd',
        explanation: (
          <>
            A square wave has half-wave symmetry, <em>x(t + T/2) = −x(t)</em>, which cancels every even harmonic. The odd
            ones fall off as 1/k.
          </>
        ),
        onReveal: async () => {
          choose('square')
          await sim.animateTo('cutoff', SHOWN, { duration: 0.6 })
          sim.setActiveTerm('X')
          await new Promise((r) => setTimeout(r, 1200))
        },
        onReset: () => sim.setActiveTerm(null),
      }}
    />
  )
}
