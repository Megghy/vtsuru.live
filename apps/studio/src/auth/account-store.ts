import { createStore } from 'zustand/vanilla'

import { createDemoAccount, type AccountInfo } from './account'

const DEMO_KEY = 'vtsuru:studio:demo-mode'

export function createAccountStore() {
  const isDemoMode =
    typeof window !== 'undefined' &&
    (new URLSearchParams(window.location.search).get('demo') === '1' ||
      sessionStorage.getItem(DEMO_KEY) === '1')
  return createStore<AccountLocalState>()((set) => ({
    isDemoMode,
    demoAccount: createDemoAccount(),
    setDemoMode(enabled: boolean) {
      if (typeof sessionStorage !== 'undefined') {
        if (enabled) sessionStorage.setItem(DEMO_KEY, '1')
        else sessionStorage.removeItem(DEMO_KEY)
      }
      set({ isDemoMode: enabled })
    },
  }))
}

interface AccountLocalState {
  isDemoMode: boolean
  demoAccount: AccountInfo
  setDemoMode: (enabled: boolean) => void
}
