import type { ResponsePointOrder2UserModel, ResponsePointOrder2OwnerModel } from '@/api/generated/model'

export interface SafeCollectUrl {
  href: string
  canEmbed: boolean
}

export function resolveSafeCollectUrl(raw?: string | null): SafeCollectUrl | null {
  const trimmed = raw?.trim()
  if (!trimmed) return null
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null
    }
    const currentOrigin = typeof window !== 'undefined' ? window.location.origin : ''
    const canEmbed = parsed.protocol === 'https:' && Boolean(currentOrigin) && parsed.origin !== currentOrigin
    return { href: parsed.href, canEmbed }
  } catch {
    return null
  }
}

export function extractOrderVirtualKeys(
  order?: Pick<ResponsePointOrder2UserModel | ResponsePointOrder2OwnerModel, 'assignedVirtualKeys' | 'selectedSubItems'> | null,
): string[] {
  if (!order) return []
  const seen = new Set<string>()
  const keys: string[] = []
  const pushKey = (raw?: string | null) => {
    const trimmed = raw?.trim()
    if (!trimmed || seen.has(trimmed)) return
    seen.add(trimmed)
    keys.push(trimmed)
  }
  if (order.assignedVirtualKeys?.length) {
    for (const k of order.assignedVirtualKeys) pushKey(k)
  }
  if (order.selectedSubItems?.length) {
    for (const sub of order.selectedSubItems) {
      for (const k of sub.assignedVirtualKeys ?? []) pushKey(k)
    }
  }
  return keys
}
