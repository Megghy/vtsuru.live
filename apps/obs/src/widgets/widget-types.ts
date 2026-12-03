import { acquireGoogleFont, getGoogleFontFamilyCss } from '@vtsuru/shared'
import { useEffect } from 'react'

export interface ObsWidgetRenderProps {
  widgetId: string
  userId?: string
  channel?: string
  connected?: boolean
  isReady?: boolean
  roomCode?: string
  debug?: boolean
  embedded?: boolean
  mock?: boolean
  config: Record<string, unknown>
  runtime: Record<string, unknown>
  subscribeFrame?: (listener: (payload: Record<string, unknown>) => void) => () => void
  subscribeAction?: (listener: (action: Record<string, unknown>) => void) => () => void
  gamepadParams?: {
    type?: string
    bodyId?: string
    pressedColor?: string
    viewBox?: string
    stickSensitivity?: number
    deadzone?: number
  }
}

export type WidgetThemeName = 'card' | 'minimal' | 'neon' | 'glass'

export function parseWidgetTheme(raw?: unknown): WidgetThemeName {
  const s = typeof raw === 'string' ? raw.trim().toLowerCase() : ''
  if (s === 'minimal' || s === 'neon' || s === 'glass') return s
  return 'card'
}

export function getWidgetThemeSurfaceClass(theme: WidgetThemeName): string {
  switch (theme) {
    case 'minimal':
      return 'border-transparent bg-transparent shadow-none [text-shadow:0_1px_4px_rgba(0,0,0,0.85)]'
    case 'neon':
      return 'border-sky-400/55 bg-slate-950/88 shadow-[0_0_24px_rgba(56,189,248,0.22)]'
    case 'glass':
      return 'border-white/22 bg-slate-900/52 backdrop-blur-md shadow-xl'
    default:
      return 'border-white/12 bg-slate-900/86 shadow-xl'
  }
}

export function useWidgetGoogleFont(fontFamily: string): string | undefined {
  useEffect(() => {
    if (!fontFamily) return
    return acquireGoogleFont(fontFamily)
  }, [fontFamily])
  return fontFamily ? getGoogleFontFamilyCss(fontFamily) : undefined
}
