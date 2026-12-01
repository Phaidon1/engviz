import { ModuleShell } from '../ModuleShell'
import { moduleById } from '../registry'
import { BuildWave } from './BuildWave'
import { Epicycles } from './Epicycles'
import { SeriesToTransform } from './SeriesToTransform'
import { Spectrum } from './Spectrum'

export default function Fourier() {
  return (
    <ModuleShell
      meta={moduleById('fourier')!}
      sims={[
        { id: 'build', label: 'Build', Component: BuildWave },
        { id: 'epicycles', label: 'Epicycles', Component: Epicycles },
        { id: 'spectrum', label: 'Spectrum', Component: Spectrum },
        { id: 'transform', label: 'Transform', Component: SeriesToTransform },
      ]}
    />
  )
}
