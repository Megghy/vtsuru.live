import { computed, ref, toValue, watch, type MaybeRefOrGetter } from 'vue'
import { useRoute } from 'vue-router'

import type { SongPlatform } from '@/api/generated/model'
import type { ObsTextAlign } from '@/apps/obs/core/obsWidgetConfig'
import { fetchUnifiedSyncedLyric, type SyncedLyricLine } from '@/domains/music/lyric'
import { firstQueryValue } from '@/shared/obs/obsUrl'

const DEFAULT_LYRIC_CACHE_SIZE = 100

export interface BoundedLyricCache {
  get: (key: string) => SyncedLyricLine[] | undefined
  set: (key: string, lines: SyncedLyricLine[]) => void
  clear: () => void
}

export function createBoundedLyricCache(maxSize = DEFAULT_LYRIC_CACHE_SIZE): BoundedLyricCache {
  const map = new Map<string, SyncedLyricLine[]>()
  return {
    get(key: string) {
      const value = map.get(key)
      if (!value) return undefined
      map.delete(key)
      map.set(key, value)
      return value
    },
    set(key: string, lines: SyncedLyricLine[]) {
      if (map.has(key)) {
        map.delete(key)
      } else if (map.size >= maxSize) {
        const oldestKey = map.keys().next().value
        if (oldestKey !== undefined) {
          map.delete(oldestKey)
        }
      }
      map.set(key, lines)
    },
    clear() {
      map.clear()
    },
  }
}

export interface ObsLyricFetchParams {
  platform?: SongPlatform
  sourceId?: string
  id?: number
  name: string
  artist?: string
  durationMs?: number
}

export function useObsLyricQueryAlign() {
  const route = useRoute()
  return computed<ObsTextAlign | undefined>(() => {
    const a = firstQueryValue(route.query.align).trim().toLowerCase()
    if (a === 'left' || a === 'center' || a === 'right') return a
    return undefined
  })
}

export function useObsSyncedLyric(options: {
  key: MaybeRefOrGetter<string>
  disabled?: MaybeRefOrGetter<boolean>
  getParams: () => ObsLyricFetchParams | null
  cacheSize?: number
}) {
  const cache = createBoundedLyricCache(options.cacheSize ?? DEFAULT_LYRIC_CACHE_SIZE)
  const lyricLines = ref<SyncedLyricLine[]>([])
  const isLoadingLyric = ref(false)
  let reqSeq = 0

  watch(
    [() => toValue(options.key), () => Boolean(options.disabled && toValue(options.disabled))],
    async ([key, disabled]) => {
      const seq = ++reqSeq
      if (disabled || !key) {
        lyricLines.value = []
        isLoadingLyric.value = false
        return
      }
      const cached = cache.get(key)
      if (cached) {
        lyricLines.value = cached
        isLoadingLyric.value = false
        return
      }
      const params = options.getParams()
      if (!params) {
        lyricLines.value = []
        isLoadingLyric.value = false
        return
      }
      // 切歌发起请求前先清空旧歌词，避免加载期间残留上一首歌词
      lyricLines.value = []
      isLoadingLyric.value = true
      try {
        const res = await fetchUnifiedSyncedLyric(params)
        cache.set(key, res.lines)
        if (seq === reqSeq && !toValue(options.disabled) && toValue(options.key) === key) {
          lyricLines.value = res.lines
        }
      } catch (err) {
        console.warn('[useObsSyncedLyric] 获取歌词失败:', err)
        if (seq === reqSeq) {
          lyricLines.value = []
        }
      } finally {
        if (seq === reqSeq) {
          isLoadingLyric.value = false
        }
      }
    },
    { immediate: true },
  )

  return {
    lyricLines,
    isLoadingLyric,
  }
}
