import { lazy, type ComponentType, type LazyExoticComponent } from 'react'

/** Code-split entry point per module. Add a line here when a module ships. */
export const MODULE_LOADERS: Record<string, LazyExoticComponent<ComponentType>> = {
  fourier: lazy(() => import('./fourier')),
  inertia: lazy(() => import('./inertia')),
  phasors: lazy(() => import('./phasors')),
  convolution: lazy(() => import('./convolution')),
  pid: lazy(() => import('./pid')),
  heat: lazy(() => import('./heat')),
  'linear-algebra': lazy(() => import('./linear-algebra')),
  'line-surface': lazy(() => import('./line-surface')),
  theorems: lazy(() => import('./theorems')),
  gyroscope: lazy(() => import('./gyroscope')),
  'rotating-frames': lazy(() => import('./rotating-frames')),
}
