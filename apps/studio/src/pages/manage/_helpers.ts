export function getStudioOrigin(): string {
  if (typeof window === 'undefined') return 'https://vtsuru.live'
  return window.location.origin
}

export function buildObsUrl(
  path: string,
  params: Record<string, string | number | boolean | undefined>,
): string {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === '') continue
    search.set(key, String(value))
  }
  const qs = search.toString()
  return `${getStudioOrigin()}${path}${qs ? `?${qs}` : ''}`
}
