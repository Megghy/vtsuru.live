export function imageSize(value: unknown): string | undefined {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) return `${value}px`
  if (typeof value === 'string' && /^\d+(?:\.\d+)?(?:px|%)$/.test(value.trim())) return value.trim()
  return undefined
}
