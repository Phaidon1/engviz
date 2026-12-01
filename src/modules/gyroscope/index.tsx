import { ModuleShell } from '../ModuleShell'
import { moduleById } from '../registry'
import { Gyroscope } from './Gyroscope'

export default function Module() {
  return <ModuleShell meta={moduleById('gyroscope')!} sims={[{ id: 'gyroscope', label: 'Gyroscope', Component: Gyroscope }]} />
}
