export function asRecord(value: unknown): Record<string, unknown> {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>
  }
  return {}
}

export function strProp(props: Record<string, unknown>, key: string, fallback = ''): string {
  const val = props[key]
  return typeof val === 'string' ? val : fallback
}

export function numProp(props: Record<string, unknown>, key: string, fallback: number): number {
  const val = Number(props[key])
  return Number.isFinite(val) ? val : fallback
}

export function numVal(state: Record<string, unknown>, key: string, fallback = 0): number {
  const v = state[key]
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback
}

export function boolVal(state: Record<string, unknown>, key: string, fallback = false): boolean {
  const v = state[key]
  return typeof v === 'boolean' ? v : fallback
}
