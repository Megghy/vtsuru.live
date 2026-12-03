import { type ReactNode, useEffect } from 'react'
import { create } from 'zustand'

interface ObsStudioApi {
  pluginVersion?: string
  onVisibilityChange?: (visible: boolean) => void
  onActiveChange?: (active: boolean) => void
  getCurrentScene?: (cb: (scene: { name: string; width: number; height: number }) => void) => void
}

declare global {
  interface Window {
    obsstudio?: ObsStudioApi
  }
}

interface ObsStudioState {
  active: boolean
  visible: boolean
  inObs: boolean
}

function readObsStudioState(): ObsStudioState {
  return {
    active: true,
    visible: document.visibilityState !== 'hidden',
    inObs: Boolean(window.obsstudio),
  }
}

export const useObsStudio = create<ObsStudioState>()(readObsStudioState)

function bindObsStudio(): () => void {
  useObsStudio.setState(readObsStudioState())
  const obs = window.obsstudio
  const previousVisibility = obs?.onVisibilityChange
  const previousActive = obs?.onActiveChange

  function updateVisible(visible: boolean) {
    if (useObsStudio.getState().visible !== visible) useObsStudio.setState({ visible })
  }

  function onVisibilityChange(visible: boolean) {
    updateVisible(visible)
    previousVisibility?.call(obs, visible)
  }

  function onActiveChange(active: boolean) {
    if (useObsStudio.getState().active !== active) useObsStudio.setState({ active })
    previousActive?.call(obs, active)
  }

  if (obs) {
    obs.onVisibilityChange = onVisibilityChange
    obs.onActiveChange = onActiveChange
  }

  const onDocumentVisibility = () => updateVisible(document.visibilityState !== 'hidden')
  document.addEventListener('visibilitychange', onDocumentVisibility)
  return () => {
    document.removeEventListener('visibilitychange', onDocumentVisibility)
    if (obs?.onVisibilityChange === onVisibilityChange) obs.onVisibilityChange = previousVisibility
    if (obs?.onActiveChange === onActiveChange) obs.onActiveChange = previousActive
  }
}

export function useObsRunning(): boolean {
  return useObsStudio(({ active, visible }) => active && visible)
}

export function OBSLayout({ children }: { children: ReactNode }) {
  const active = useObsStudio((state) => state.active)
  const visible = useObsStudio((state) => state.visible)
  useEffect(bindObsStudio, [])

  return (
    <main
      data-host="obs"
      data-obs-active={active ? '1' : '0'}
      data-obs-visible={visible ? '1' : '0'}
      className="relative h-screen w-screen overflow-hidden bg-transparent"
    >
      {children}
    </main>
  )
}
