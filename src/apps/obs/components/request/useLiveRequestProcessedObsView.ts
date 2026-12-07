import { computed, type MaybeRefOrGetter, ref, toValue, watch } from 'vue'

import type { SongRequestInfo } from '@/api/client-types'
import { getApiLiveRequestGetToday } from '@/api/generated/live-request/live-request'
import type { PublicSongRequestSetting } from '@/api/generated/model'
import { SongRequestFrom } from '@/api/generated/model'
import type { ObsDisplayCurrent, ObsDisplayFooterTag, ObsDisplayItem } from '@/apps/obs/components/shared/obsDisplay'
import { parsePositiveId } from '@/shared/obs/obsUrl'
import { normalizeTimestampMs, sortByQueueType } from '@/shared/utils/queue'

function formatFinishTime(raw?: number | null): string | undefined {
  const ts = normalizeTimestampMs(raw)
  if (!ts) return undefined
  const d = new Date(ts)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

export function useLiveRequestProcessedObsView(currentId: MaybeRefOrGetter<string | number | null | undefined>) {
  const originSongs = ref<SongRequestInfo[]>([])
  const settings = ref<PublicSongRequestSetting>({} as PublicSongRequestSetting)

  const songs = computed(() =>
    sortByQueueType(originSongs.value, settings.value.sortType, Boolean(settings.value.isReverse), {
      createAt: (q) => q.createAt,
      guardLevel: (q) => q.user?.guard_level,
      price: (q) => q.price,
      fansMedalLevel: (q) => q.user?.fans_medal_level,
      fansMedalWearing: (q) => q.user?.fans_medal_wearing_status,
      priorityLevel: (q) => q.priorityLevel,
    }),
  )

  const title = computed(() => settings.value.obsTitleToday?.trim() || '今日已唱')
  const countText = computed(() => `${songs.value.length} 首`)

  const latestSong = computed(() => {
    if (originSongs.value.length === 0) return undefined
    return [...originSongs.value].toSorted((a, b) => {
      const bTs = normalizeTimestampMs(b.finishAt) || normalizeTimestampMs(b.createAt)
      const aTs = normalizeTimestampMs(a.finishAt) || normalizeTimestampMs(a.createAt)
      return bTs - aTs
    })[0]
  })

  const current = computed<ObsDisplayCurrent>(() => {
    if (!latestSong.value) {
      return {
        active: false,
        emptyText: '今日暂无已唱曲目',
      }
    }
    return {
      active: true,
      title: latestSong.value.songName || '未知歌曲',
      subtitle:
        latestSong.value.from === SongRequestFrom.Manual
          ? '主播添加 · 最新完成'
          : `${latestSong.value.user?.name || '未知用户'} · 最新完成`,
      avatarUrl: latestSong.value.user?.face,
      hideAvatar: latestSong.value.from === SongRequestFrom.Manual,
      emptyText: '今日暂无已唱曲目',
    }
  })

  const items = computed<ObsDisplayItem[]>(() => {
    return songs.value.map((song) => {
      const secondaryParts: string[] = []
      if (settings.value.showAuthor && song.song?.author?.length) {
        secondaryParts.push(song.song.author.join('/'))
      }
      if (settings.value.showDescription && song.song?.description) {
        secondaryParts.push(song.song.description)
      }

      return {
        id: song.id,
        primary: song.songName || '未知歌曲',
        secondary: secondaryParts.length > 0 ? secondaryParts.join(' · ') : undefined,
        timestampText: formatFinishTime(song.finishAt ?? song.createAt),
        badges: [
          settings.value.showPrice && song.price && song.price > 0
            ? {
                text: `${song.from === SongRequestFrom.Gift ? '礼物' : 'SC'} ¥${song.price}`,
                tone: 'accent',
              }
            : null,
          settings.value.showUserName
            ? {
                text: song.from === SongRequestFrom.Manual ? '主播添加' : song.user?.name || '未知用户',
                tone: song.from === SongRequestFrom.Manual ? 'accent' : 'muted',
              }
            : null,
          settings.value.showFanMadelInfo && (song.user?.fans_medal_level ?? 0) > 0
            ? {
                text: `${song.user?.fans_medal_name || ''} ${song.user?.fans_medal_level || ''}`.trim(),
                tone: 'muted',
              }
            : null,
        ].filter(Boolean) as NonNullable<ObsDisplayItem['badges']>,
      }
    })
  })

  const footerTags = computed<ObsDisplayFooterTag[]>(() => [])
  const isEmpty = computed(() => songs.value.length === 0)

  let requestSeq = 0

  async function update() {
    const seq = ++requestSeq
    try {
      const validId = parsePositiveId(toValue(currentId))
      const data = await getApiLiveRequestGetToday(validId ? { id: Number(validId) } : {})
      if (seq !== requestSeq) return
      if (data.code === 200 && data.data) {
        originSongs.value = (data.data.songs ?? []).toSorted(
          (a, b) => normalizeTimestampMs(b.createAt) - normalizeTimestampMs(a.createAt),
        )
        settings.value = data.data.setting ?? ({} as PublicSongRequestSetting)
      }
    } catch (err) {
      console.error(err)
    }
  }

  watch(
    () => toValue(currentId),
    () => {
      void update()
    },
  )

  return {
    songs,
    settings,
    title,
    countText,
    current,
    items,
    footerTags,
    isEmpty,
    update,
  }
}
