import { ModuleShell } from '../ModuleShell'
import { moduleById } from '../registry'
import { RotatingFrames } from './RotatingFrames'

export default function Module() {
  return <ModuleShell meta={moduleById('rotating-frames')!} sims={[{ id: 'rotating-frames', label: 'Rotating frames', Component: RotatingFrames }]} />
}
