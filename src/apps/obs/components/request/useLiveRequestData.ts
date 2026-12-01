import { computed, ref, toValue, watch, type MaybeRefOrGetter } from 'vue'

import type { SongRequestInfo } from '@/api/client-types'
import { getApiLiveRequestGetActiveAndSettings } from '@/api/generated/live-request/live-request'
import type { PublicSongRequestSetting } from '@/api/generated/model'
import { SongRequestStatus } from '@/api/generated/model'
import { parsePositiveId } from '@/shared/obs/obsUrl'
import { normalizeTimestampMs, sortByQueueType } from '@/shared/utils/queue'

export function useLiveRequestData(currentId: MaybeRefOrGetter<string | number | null | undefined>) {
  const originSongs = ref<SongRequestInfo[]>([])
  const settings = ref<PublicSongRequestSetting>({} as PublicSongRequestSetting)
  const key = ref(Date.now())

  // 计算属性
  const songs = computed(() => {
    return sortByQueueType(originSongs.value, settings.value.sortType, Boolean(settings.value.isReverse), {
      createAt: (q) => q.createAt,
      guardLevel: (q) => q.user?.guard_level,
      price: (q) => q.price,
      fansMedalLevel: (q) => q.user?.fans_medal_level,
      fansMedalWearing: (q) => q.user?.fans_medal_wearing_status,
      priorityLevel: (q) => q.priorityLevel,
      sortOrder: (q) => q.sortOrder,
      isPinned: (q) => q.isPinned,
    })
  })

  const singing = computed(() => {
    return songs.value.find((s) => s.status == SongRequestStatus.Singing)
  })

  const activeSongs = computed(() => {
    return songs.value.filter((s) => s.status == SongRequestStatus.Waiting)
  })

  const allowGuardTypes = computed(() => {
    const types: string[] = []
    if (settings.value.needTidu) {
      types.push('提督')
    }
    if (settings.value.needZongdu) {
      types.push('总督')
    }
    if (settings.value.needJianzhang) {
      types.push('舰长')
    }
    return types
  })

  // 数据获取方法
  async function get() {
    try {
      const validId = parsePositiveId(toValue(currentId))
      const params = validId ? { id: Number(validId) } : {}

      const data = await getApiLiveRequestGetActiveAndSettings(params)
      if (data.code == 200) {
        return data.data
      }
    } catch (err) {
      console.log(err)
    }
    return {
      songs: [],
      setting: {} as PublicSongRequestSetting,
    } as { songs: SongRequestInfo[]; setting: PublicSongRequestSetting }
  }

  let requestSeq = 0

  async function update() {
    const seq = ++requestSeq
    const r = await get()
    if (seq !== requestSeq) return
    if (r) {
      const isCountChange = originSongs.value.length != (r.songs?.length ?? 0)
      originSongs.value = (r.songs ?? []).toSorted((a, b) => {
        return normalizeTimestampMs(b.createAt) - normalizeTimestampMs(a.createAt)
      })
      settings.value = r.setting ?? ({} as PublicSongRequestSetting)
      if (isCountChange) {
        key.value = Date.now()
      }
    }
  }

  watch(
    () => toValue(currentId),
    () => {
      void update()
    },
  )

  return {
    originSongs,
    songs,
    settings,
    singing,
    activeSongs,
    allowGuardTypes,
    key,
    get,
    update,
  }
}
