import type { OpenLiveAuthInfo } from '../../realtime/useStudioDanmakuBridge'

export const DEMO_CODE = 'DEMO-OPEN-LIVE-CODE'
const AUTH_FIELDS = ['Code', 'Mid', 'Caller', 'CodeSign', 'Timestamp'] as const
const AUTH_NAMES = new Set(AUTH_FIELDS.map((field) => field.toLowerCase()))

export function parseOpenLiveAuth(search: string): OpenLiveAuthInfo | null {
  const params = new Map<string, string>()
  for (const [key, raw] of new URLSearchParams(search)) {
    const value = raw.trim()
    const name = key.toLowerCase()
    if (value && !params.has(name)) params.set(name, value)
  }
  const Code = params.get('code')
  if (!Code) return null
  return {
    Code,
    Mid: params.get('mid') ?? '',
    Caller: params.get('caller') ?? '',
    CodeSign: params.get('codesign') ?? '',
    Timestamp: params.get('timestamp') ?? '',
  }
}

export function openLiveSearch(auth: OpenLiveAuthInfo | null, search = ''): string {
  const params = new URLSearchParams(search)
  for (const key of new Set(params.keys())) {
    if (AUTH_NAMES.has(key.toLowerCase())) params.delete(key)
  }
  if (auth) {
    for (const field of AUTH_FIELDS) {
      if (auth[field]) params.set(field, auth[field])
    }
  }
  const query = params.toString()
  return query ? `?${query}` : ''
}

export function manualOpenLiveAuth(Code: string): OpenLiveAuthInfo {
  return { Code, Mid: '', Caller: '', CodeSign: '', Timestamp: '' }
}
