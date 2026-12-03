import { readLocalPref, writeLocalPref } from '@vtsuru/platform'
import { create } from 'zustand'

export type StudioThemeMode = 'system' | 'light' | 'dark'

const THEME_STORAGE_KEY = 'vtsuru:studio:theme'
const NEXT_MODE: Record<StudioThemeMode, StudioThemeMode> = {
  system: 'light',
  light: 'dark',
  dark: 'system',
}

interface StudioThemeState {
  mode: StudioThemeMode
  systemDark: boolean
  cycleTheme: () => void
}

function readThemeMode(): StudioThemeMode {
  const mode = readLocalPref<unknown>(THEME_STORAGE_KEY, 'system')
  return mode === 'light' || mode === 'dark' ? mode : 'system'
}

export const useStudioTheme = create<StudioThemeState>()((set, get) => ({
  mode: readThemeMode(),
  systemDark: false,
  cycleTheme: () => {
    const mode = NEXT_MODE[get().mode]
    writeLocalPref(THEME_STORAGE_KEY, mode)
    set({ mode })
  },
}))

function selectIsDark({ mode, systemDark }: StudioThemeState): boolean {
  return mode === 'dark' || (mode === 'system' && systemDark)
}

export function useStudioIsDark(): boolean {
  return useStudioTheme(selectIsDark)
}

export function bindStudioTheme(): () => void {
  const media = window.matchMedia('(prefers-color-scheme: dark)')
  function applyTheme(state: StudioThemeState) {
    const isDark = selectIsDark(state)
    document.documentElement.classList.toggle('dark', isDark)
    document.documentElement.style.colorScheme = isDark ? 'dark' : 'light'
  }

  function onSystemThemeChange(event: MediaQueryListEvent) {
    useStudioTheme.setState({ systemDark: event.matches })
  }

  useStudioTheme.setState({ systemDark: media.matches })
  applyTheme(useStudioTheme.getState())
  const unsubscribe = useStudioTheme.subscribe(applyTheme)
  media.addEventListener('change', onSystemThemeChange)
  return () => {
    unsubscribe()
    media.removeEventListener('change', onSystemThemeChange)
  }
}
