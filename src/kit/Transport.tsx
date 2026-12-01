import { Segmented } from './controls'
import { useSimContext, type EditMode } from './sim'

/**
 * Play / pause, restart-to-initial-conditions and the Live / Set up switch.
 * Rendered by SimLayout at the bottom of the stage for time-based sims.
 */
export function Transport({ hint }: { hint?: { live?: string; setup?: string } }) {
  const sim = useSimContext()
  const text =
    sim.edit === 'live'
      ? (hint?.live ?? 'Live: changes apply while it runs.')
      : (hint?.setup ?? 'Set up: edits rewind to the start. Press Play when ready.')
  return (
    <div className="transport" role="group" aria-label="Playback">
      <button
        className="icon-btn icon-btn-primary"
        onClick={() => sim.setPlaying(!sim.playing)}
        aria-label={sim.playing ? 'Pause' : 'Play'}
        title={sim.playing ? 'Pause' : 'Play'}
      >
        {sim.playing ? (
          <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden>
            <rect x="2.5" y="1.5" width="3" height="11" rx="1" fill="currentColor" />
            <rect x="8.5" y="1.5" width="3" height="11" rx="1" fill="currentColor" />
          </svg>
        ) : (
          <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden>
            <path d="M3.5 1.8v10.4a.6.6 0 0 0 .9.5l8.3-5.2a.6.6 0 0 0 0-1L4.4 1.3a.6.6 0 0 0-.9.5Z" fill="currentColor" />
          </svg>
        )}
      </button>
      <button className="icon-btn" onClick={sim.restart} aria-label="Restart from the initial conditions" title="Restart from the initial conditions">
        <svg width="15" height="15" viewBox="0 0 16 16" aria-hidden>
          <path d="M3 8a5 5 0 1 0 1.6-3.7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M2.6 1.8v3.4H6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      <span className="transport-hint">{text}</span>
      <div className="transport-mode">
        <Segmented<EditMode>
          label="Edit mode"
          value={sim.edit}
          onChange={(e) => {
            sim.setEdit(e)
            if (e === 'setup') sim.restart()
          }}
          options={[
            { id: 'live', label: 'Live' },
            { id: 'setup', label: 'Set up' },
          ]}
        />
      </div>
    </div>
  )
}
