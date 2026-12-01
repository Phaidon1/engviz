import { ModuleShell } from '../ModuleShell'
import { moduleById } from '../registry'
import { Heat } from './Heat'

export default function Module() {
  return <ModuleShell meta={moduleById('heat')!} sims={[{ id: 'heat', label: 'Heat', Component: Heat }]} />
}
