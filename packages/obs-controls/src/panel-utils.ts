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

export function strVal(state: Record<string, unknown>, key: string, fallback = ''): string {
  const v = state[key]
  return typeof v === 'string' ? v : fallback
}

export function numVal(state: Record<string, unknown>, key: string, fallback = 0): number {
  const v = state[key]
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback
}

export function boolVal(state: Record<string, unknown>, key: string, fallback = false): boolean {
  const v = state[key]
  return typeof v === 'boolean' ? v : fallback
}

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
