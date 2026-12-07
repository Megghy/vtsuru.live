import { computed, type MaybeRefOrGetter } from 'vue'

import { SongRequestFrom } from '@/api/generated/model'
import type { ObsDisplayCurrent, ObsDisplayFooterTag, ObsDisplayItem } from '@/apps/obs/components/shared/obsDisplay'
import type { ObsPlaybackProgressResult } from '@/apps/obs/core/useObsPlaybackProgress'

import { useLiveRequestData } from './useLiveRequestData'

export function useLiveRequestObsView(
  currentId: MaybeRefOrGetter<string | number | null | undefined>,
  playback?: ObsPlaybackProgressResult,
) {
  const data = useLiveRequestData(currentId)

  const title = computed(() => data.settings.value.obsTitle?.trim() || '点播')
  const countText = computed(() => `已有 ${data.activeSongs.value.length ?? 0} 条`)

  const current = computed<ObsDisplayCurrent>(() => {
    if (!data.singing.value) {
      return {
        active: false,
        emptyText: '暂无处理中项目',
      }
    }

    const s = data.singing.value
    const badges = [
      data.settings.value.showPrice && s.price && s.price > 0
        ? {
            text: `${s.from === SongRequestFrom.Gift ? '礼物' : 'SC'} ¥${s.price}`,
            tone: 'accent' as const,
          }
        : null,
      s.song?.author?.length ? { text: s.song.author.join('/'), tone: 'muted' as const } : null,
    ].filter(Boolean) as NonNullable<ObsDisplayCurrent['badges']>

    return {
      active: true,
      title: s.songName || '未知歌曲',
      subtitle: s.from === SongRequestFrom.Manual ? '主播添加' : s.user?.name || '未知用户',
      avatarUrl: s.user?.face,
      hideAvatar: s.from === SongRequestFrom.Manual,
      emptyText: '暂无处理中项目',
      badges,
      progress: playback?.progress.value,
    }
  })

  const items = computed<ObsDisplayItem[]>(() => {
    return data.activeSongs.value.map((song) => {
      const secondaryParts: string[] = []
      if (data.settings.value.showAuthor && song.song?.author?.length) {
        secondaryParts.push(song.song.author.join('/'))
      }
      if (data.settings.value.showDescription && song.song?.description) {
        secondaryParts.push(song.song.description)
      }

      return {
        id: song.id,
        primary: song.songName || '未知歌曲',
        secondary: secondaryParts.length > 0 ? secondaryParts.join(' · ') : undefined,
        badges: [
          data.settings.value.showPrice && song.price && song.price > 0
            ? {
                text: `${song.from === SongRequestFrom.Gift ? '礼物' : 'SC'} ¥${song.price}`,
                tone: 'accent',
              }
            : null,
          data.settings.value.showUserName
            ? {
                text: song.from === SongRequestFrom.Manual ? '主播添加' : song.user?.name || '未知用户',
                tone: song.from === SongRequestFrom.Manual ? 'accent' : 'muted',
              }
            : null,
          data.settings.value.showFanMadelInfo && (song.user?.fans_medal_level ?? 0) > 0
            ? {
                text: `${song.user?.fans_medal_name || ''} ${song.user?.fans_medal_level || ''}`.trim(),
                tone: 'muted',
              }
            : null,
        ].filter(Boolean) as NonNullable<ObsDisplayItem['badges']>,
      }
    })
  })

  const hideWhenEmpty = computed(() => Boolean(data.settings.value.hideWhenEmpty))
  const isEmpty = computed(() => !data.singing.value && data.activeSongs.value.length === 0)

  const footerTags = computed<ObsDisplayFooterTag[]>(() => {
    if (!data.settings.value.showRequireInfo) {
      return []
    }

    return [
      {
        type: 'prefix',
        label: '前缀',
        value: data.settings.value.orderPrefix || '无',
      },
      {
        type: 'allow',
        label: '允许',
        value: data.settings.value.allowAllDanmaku
          ? '所有弹幕'
          : data.allowGuardTypes.value.length > 0
            ? data.allowGuardTypes.value.join('/')
            : '无',
      },
      {
        type: 'sc',
        label: 'SC点歌',
        value: data.settings.value.allowSC ? `> ¥${data.settings.value.scMinPrice}` : '不允许',
      },
      {
        type: 'medal',
        label: '粉丝牌',
        value: data.settings.value.needWearFanMedal
          ? data.settings.value.fanMedalMinLevel > 0
            ? `> ${data.settings.value.fanMedalMinLevel}`
            : '佩戴'
          : '无需',
      },
    ]
  })

  return {
    ...data,
    title,
    countText,
    current,
    items,
    footerTags,
    hideWhenEmpty,
    isEmpty,
  }
}
