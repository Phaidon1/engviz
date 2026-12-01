import { ModuleShell } from '../ModuleShell'
import { moduleById } from '../registry'
import { Convolution } from './Convolution'

export default function Module() {
  return <ModuleShell meta={moduleById('convolution')!} sims={[{ id: 'convolution', label: 'Convolution', Component: Convolution }]} />
}
