import { createContext, type ReactNode, useContext, useEffect, useState } from 'react'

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

export interface ObsStudioState {
  active: boolean
  visible: boolean
  inObs: boolean
}

const ObsStudioContext = createContext<ObsStudioState>({
  active: true,
  visible: true,
  inObs: false,
})

export function useObsStudio(): ObsStudioState {
  return useContext(ObsStudioContext)
}

export interface OBSLayoutProps {
  children: ReactNode
}

export function OBSLayout({ children }: OBSLayoutProps) {
  const [state, setState] = useState<ObsStudioState>(() => ({
    active: true,
    visible: typeof document !== 'undefined' ? document.visibilityState !== 'hidden' : true,
    inObs: typeof window !== 'undefined' && Boolean(window.obsstudio),
  }))

  useEffect(() => {
    if (typeof window === 'undefined') return

    const obs = window.obsstudio
    const prevVisibility = obs?.onVisibilityChange
    const prevActive = obs?.onActiveChange

    if (obs) {
      obs.onVisibilityChange = (visible: boolean) => {
        setState((prev) => (prev.visible === visible ? prev : { ...prev, visible, inObs: true }))
        prevVisibility?.(visible)
      }
      obs.onActiveChange = (active: boolean) => {
        setState((prev) => (prev.active === active ? prev : { ...prev, active, inObs: true }))
        prevActive?.(active)
      }
    }

    const onDocumentVisibility = () => {
      const nextVisible = document.visibilityState !== 'hidden'
      setState((prev) => (prev.visible === nextVisible ? prev : { ...prev, visible: nextVisible }))
    }

    document.addEventListener('visibilitychange', onDocumentVisibility)

    return () => {
      document.removeEventListener('visibilitychange', onDocumentVisibility)
      if (obs) {
        obs.onVisibilityChange = prevVisibility
        obs.onActiveChange = prevActive
      }
    }
  }, [])

  return (
    <ObsStudioContext.Provider value={state}>
      <main
        data-host="obs"
        data-obs-active={state.active ? '1' : '0'}
        data-obs-visible={state.visible ? '1' : '0'}
        className="relative h-screen w-screen overflow-hidden bg-transparent"
      >
        {children}
      </main>
    </ObsStudioContext.Provider>
  )
}
