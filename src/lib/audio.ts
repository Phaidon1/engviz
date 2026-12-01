/**
 * Minimal Web Audio helper: loop one period of a waveform as a steady tone.
 * The AudioContext is created lazily on the first user gesture (browser rule).
 */
let ctx: AudioContext | null = null

function context(): AudioContext {
  if (!ctx) ctx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)()
  if (ctx.state === 'suspended') void ctx.resume()
  return ctx
}

export interface Voice {
  stop: () => void
  /** Swap the waveform without a click (short crossfade). */
  update: (period: ArrayLike<number>) => void
}

/**
 * Play `period` (one cycle, any length) repeated at fundamental f0 Hz.
 * The buffer holds exactly round(f0) cycles in one second so the loop is seamless.
 */
export function playPeriodic(period: ArrayLike<number>, f0: number, volume = 0.18): Voice {
  const ac = context()
  const out = ac.createGain()
  out.gain.value = 0
  out.connect(ac.destination)
  out.gain.setTargetAtTime(volume, ac.currentTime, 0.03)

  const makeSource = (p: ArrayLike<number>) => {
    const sr = ac.sampleRate
    const cycles = Math.max(1, Math.round(f0))
    const buf = ac.createBuffer(1, sr, sr)
    const data = buf.getChannelData(0)
    let peak = 1e-9
    for (let i = 0; i < p.length; i++) peak = Math.max(peak, Math.abs(p[i]))
    const n = p.length
    for (let i = 0; i < sr; i++) {
      const ph = ((i * cycles) / sr) * n
      const i0 = Math.floor(ph) % n
      const fr = ph - Math.floor(ph)
      data[i] = ((1 - fr) * p[i0] + fr * p[(i0 + 1) % n]) / peak
    }
    const src = ac.createBufferSource()
    src.buffer = buf
    src.loop = true
    const g = ac.createGain()
    g.gain.value = 0
    src.connect(g).connect(out)
    src.start()
    g.gain.setTargetAtTime(1, ac.currentTime, 0.02)
    return { src, g }
  }

  let cur = makeSource(period)
  return {
    stop() {
      out.gain.setTargetAtTime(0, ac.currentTime, 0.03)
      const c = cur
      setTimeout(() => {
        c.src.stop()
        out.disconnect()
      }, 200)
    },
    update(p) {
      const old = cur
      old.g.gain.setTargetAtTime(0, ac.currentTime, 0.02)
      setTimeout(() => old.src.stop(), 150)
      cur = makeSource(p)
    },
  }
}
