import { ModuleShell } from '../ModuleShell'
import { moduleById } from '../registry'
import { Divergence } from './Divergence'
import { Green } from './Green'
import { Stokes } from './Stokes'

export default function Module() {
  return (
    <ModuleShell
      meta={moduleById('theorems')!}
      sims={[
        { id: 'green', label: 'Green', Component: Green },
        { id: 'stokes', label: 'Stokes', Component: Stokes },
        { id: 'divergence', label: 'Divergence', Component: Divergence },
      ]}
    />
  )
}
