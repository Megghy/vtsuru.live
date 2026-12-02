import { createContext, useContext, type ReactNode } from 'react'

import type { PlatformAdapter } from './types'

const PlatformContext = createContext<PlatformAdapter | null>(null)

export interface PlatformProviderProps {
  adapter: PlatformAdapter
  children: ReactNode
}

export function PlatformProvider({ adapter, children }: PlatformProviderProps) {
  return <PlatformContext.Provider value={adapter}>{children}</PlatformContext.Provider>
}

export function usePlatform(): PlatformAdapter {
  const adapter = useContext(PlatformContext)
  if (!adapter) {
    throw new Error('usePlatform() must be used inside <PlatformProvider>')
  }
  return adapter
}
