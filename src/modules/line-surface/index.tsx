import { ModuleShell } from '../ModuleShell'
import { moduleById } from '../registry'
import { Flux } from './Flux'
import { LineIntegral } from './LineIntegral'

export default function Module() {
  return (
    <ModuleShell
      meta={moduleById('line-surface')!}
      sims={[
        { id: 'work', label: 'Work along a path', Component: LineIntegral },
        { id: 'flux', label: 'Flux through a surface', Component: Flux },
      ]}
    />
  )
}
