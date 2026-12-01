import { ModuleShell } from '../ModuleShell'
import { moduleById } from '../registry'
import { LinearMaps } from './LinearMaps'

export default function Module() {
  return <ModuleShell meta={moduleById('linear-algebra')!} sims={[{ id: 'linear-algebra', label: 'Linear maps', Component: LinearMaps }]} />
}
