export interface WidgetPanelProps {
  state: Record<string, unknown>
  userId: string
  channel: string
  isDemoMode: boolean
  patchState: (patch: Record<string, unknown>) => void
  pushState: (overrideState?: Record<string, unknown>, silent?: boolean) => Promise<void>
  pushPatch: (patch: Record<string, unknown>, silent: boolean) => Promise<void>
  sendAction: (action: Record<string, unknown>) => void
}

export { strProp as strVal, numVal, boolVal } from '@vtsuru/shared'

export function arrVal<T = Record<string, unknown>>(
  state: Record<string, unknown>,
  key: string,
): T[] {
  const v = state[key]
  return Array.isArray(v) ? (v as T[]) : []
}

export function recVal(state: Record<string, unknown>, key: string): Record<string, unknown> {
  const v = state[key]
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {}
}
