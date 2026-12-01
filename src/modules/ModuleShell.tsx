import type { ComponentType, ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Segmented } from '../kit/controls'
import type { ModuleMeta } from './registry'

export interface SubSimProps {
  meta: ModuleMeta
  /** The tab switcher, rendered by SimLayout under the title. */
  tabs: ReactNode
}

export interface SubSim {
  id: string
  label: string
  Component: ComponentType<SubSimProps>
}

/**
 * A module is a set of sub-sims behind a segmented switcher. Only one sim is
 * mounted at a time. The active tab lives in the URL (?s=…) so it deep-links
 * and survives reloads.
 */
export function ModuleShell({ meta, sims }: { meta: ModuleMeta; sims: SubSim[] }) {
  const [params, setParams] = useSearchParams()
  const active = sims.find((s) => s.id === params.get('s')) ?? sims[0]
  const tabs =
    sims.length > 1 ? (
      <Segmented
        label={`${meta.title} simulations`}
        value={active.id}
        onChange={(id) => setParams({ s: id }, { replace: true })}
        options={sims.map((s) => ({ id: s.id, label: s.label }))}
      />
    ) : null
  const { Component } = active
  // key forces a clean mount per sim: own state, own tour, own loop.
  return <Component key={active.id} meta={meta} tabs={tabs} />
}
