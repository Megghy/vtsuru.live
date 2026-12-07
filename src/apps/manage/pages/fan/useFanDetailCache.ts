import type { FanDetailResponse } from '@/api/fanProfile'

const MAX_CACHE_ENTRIES = 20
const detailCache = new Map<string, FanDetailResponse>()

export function getCachedFanDetail(ouid?: string | null): FanDetailResponse | undefined {
  if (!ouid) return undefined
  const hit = detailCache.get(ouid)
  if (!hit) return undefined
  // 刷新 LRU 顺序
  detailCache.delete(ouid)
  detailCache.set(ouid, hit)
  return hit
}

export function setCachedFanDetail(detail: FanDetailResponse) {
  const key = detail.canonicalOUId
  if (!key) return
  if (detailCache.has(key)) {
    detailCache.delete(key)
  }
  detailCache.set(key, detail)
  while (detailCache.size > MAX_CACHE_ENTRIES) {
    const oldestKey = detailCache.keys().next().value
    if (oldestKey !== undefined) {
      detailCache.delete(oldestKey)
    } else {
      break
    }
  }
}

export function invalidateCachedFanDetail(ouid?: string | null) {
  if (!ouid) {
    detailCache.clear()
    return
  }
  detailCache.delete(ouid)
}
