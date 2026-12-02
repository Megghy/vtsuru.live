import { readLocalPref, writeLocalPref } from '@vtsuru/platform'
import { useEffect, useState } from 'react'

export type StudioThemeMode = 'system' | 'light' | 'dark'

const THEME_STORAGE_KEY = 'vtsuru:studio:theme'

function applyThemeToDom(mode: StudioThemeMode): void {
  if (typeof document === 'undefined') return
  const prefersDark =
    typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches
  const isDark = mode === 'dark' || (mode === 'system' && prefersDark)
  document.documentElement.classList.toggle('dark', isDark)
  document.documentElement.style.colorScheme = isDark ? 'dark' : 'light'
}

export function useStudioTheme() {
  const [mode, setMode] = useState<StudioThemeMode>(() =>
    readLocalPref<StudioThemeMode>(THEME_STORAGE_KEY, 'system'),
  )

  useEffect(() => {
    applyThemeToDom(mode)
    writeLocalPref(THEME_STORAGE_KEY, mode)

    if (mode !== 'system' || typeof window === 'undefined') return
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = () => applyThemeToDom('system')
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [mode])

  const cycleTheme = () => {
    setMode((prev) => (prev === 'system' ? 'light' : prev === 'light' ? 'dark' : 'system'))
  }

  return { mode, setMode, cycleTheme }
}
