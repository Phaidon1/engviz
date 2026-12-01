import { ModuleShell } from '../ModuleShell'
import { moduleById } from '../registry'
import { Pid } from './Pid'

export default function Module() {
  return <ModuleShell meta={moduleById('pid')!} sims={[{ id: 'pid', label: 'PID', Component: Pid }]} />
}
