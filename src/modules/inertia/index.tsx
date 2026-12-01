import { ModuleShell } from '../ModuleShell'
import { moduleById } from '../registry'
import { Push } from './Push'
import { RampRace } from './RampRace'
import { Rod } from './Rod'
import { Skater } from './Skater'

export default function Inertia() {
  return (
    <ModuleShell
      meta={moduleById('inertia')!}
      sims={[
        { id: 'push', label: 'Push', Component: Push },
        { id: 'rod', label: 'Rod', Component: Rod },
        { id: 'ramp', label: 'Ramp race', Component: RampRace },
        { id: 'skater', label: 'Skater', Component: Skater },
      ]}
    />
  )
}
