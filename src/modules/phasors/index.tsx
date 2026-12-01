import { ModuleShell } from '../ModuleShell'
import { moduleById } from '../registry'
import { Phasors } from './Phasors'

export default function Module() {
  return <ModuleShell meta={moduleById('phasors')!} sims={[{ id: 'phasors', label: 'Phasors', Component: Phasors }]} />
}
