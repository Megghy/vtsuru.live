import {
  QueueSortType,
  SongRequestFrom,
  SongRequestStatus,
  type PublicSongRequestSetting,
  type ResponseSongrequestResponseAndSettings,
  type ResponseSongRequestModel,
} from '@vtsuru/api/generated'
import { sortQueue, type QueueOrder } from '@vtsuru/danmaku/engines'

export type LiveRequestMode = 'active' | 'today'

const queueOrders = {
  [QueueSortType.GuardFirst]: 'guard',
  [QueueSortType.PaymentFist]: 'price',
  [QueueSortType.TimeFirst]: 'time',
  [QueueSortType.FansMedalFirst]: 'medal',
} satisfies Record<QueueSortType, QueueOrder>

function timestampMs(value?: number | null): number {
  if (!value) return 0
  return value < 1e12 ? value * 1000 : value
}

function getRequirements(setting: PublicSongRequestSetting) {
  const guards = [
    setting.needTidu && '提督',
    setting.needZongdu && '总督',
    setting.needJianzhang && '舰长',
  ]
    .filter(Boolean)
    .join('/')
  const medal = setting.fanMedalMinLevel > 0 ? `> ${setting.fanMedalMinLevel}` : '佩戴'
  return [
    { label: '前缀', value: setting.orderPrefix || '无' },
    { label: '允许', value: setting.allowAllDanmaku ? '所有弹幕' : guards || '无' },
    { label: 'SC点歌', value: setting.allowSC ? `> ¥${setting.scMinPrice ?? 0}` : '不允许' },
    { label: '粉丝牌', value: setting.needWearFanMedal ? medal : '无需' },
  ]
}

function toDisplayItem(
  song: ResponseSongRequestModel,
  setting: PublicSongRequestSetting,
  active: boolean,
) {
  const isManual = song.from === SongRequestFrom.Manual
  const requester = isManual ? '主播添加' : song.user?.name || '未知用户'
  const medalLevel = song.user?.fans_medal_level ?? 0
  const medalName = song.user?.fans_medal_name ?? ''
  const credit = setting.showUserName ? requester : undefined
  const priceType = song.from === SongRequestFrom.Gift ? '礼物' : 'SC'
  return {
    id: song.id,
    title: song.songName || '未知歌曲',
    requester: credit,
    notes: [
      active && setting.showAuthor && song.song?.author.join('/'),
      active && setting.showDescription && song.song?.description,
    ]
      .filter(Boolean)
      .join(' · '),
    medal:
      setting.showFanMadelInfo && medalLevel > 0 ? `${medalName} ${medalLevel}`.trim() : undefined,
    price:
      active && setting.showPrice && song.price && song.price > 0
        ? `${priceType} ¥${song.price}`
        : undefined,
    isPriority: active && song.priorityLevel > 0,
  }
}

function latestCompleted(songs: readonly ResponseSongRequestModel[]) {
  return songs.reduce<ResponseSongRequestModel | undefined>((latest, song) => {
    const finishedAt = timestampMs(song.finishAt) || timestampMs(song.createAt)
    const latestAt = timestampMs(latest?.finishAt) || timestampMs(latest?.createAt)
    return !latest || finishedAt > latestAt ? song : latest
  }, undefined)
}

export function getLiveRequestDisplay(
  snapshot: ResponseSongrequestResponseAndSettings,
  mode: LiveRequestMode,
) {
  const { songs, setting } = snapshot
  const active = mode === 'active'
  const sorted = sortQueue(songs, queueOrders[setting.sortType], setting.isReverse, (song) => ({
    createdAt: timestampMs(song.createAt),
    guardLevel: song.user?.guard_level,
    price: song.price,
    medalLevel: song.user?.fans_medal_level,
    wearingMedal: song.user?.fans_medal_wearing_status,
    priorityLevel: song.priorityLevel,
    sortOrder: active ? song.sortOrder : undefined,
    isPinned: active && song.isPinned,
  }))
  const current = active
    ? sorted.find((song) => song.status === SongRequestStatus.Singing)
    : latestCompleted(songs)
  return {
    title: active ? (setting.obsTitle ?? '点播') : setting.obsTitleToday?.trim() || '今日已唱',
    hideWhenEmpty: active && setting.hideWhenEmpty,
    current: current && toDisplayItem(current, setting, active),
    items: sorted
      .filter((song) => !active || song.status === SongRequestStatus.Waiting)
      .map((song) => toDisplayItem(song, setting, active)),
    footerTags: active && setting.showRequireInfo ? getRequirements(setting) : [],
  }
}
