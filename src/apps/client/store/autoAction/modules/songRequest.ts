import type { SongRequestInfo } from '@/api/client-types'
import { SongRequestFrom } from '@/api/generated/model'

export interface NormalizedSongRequestEvent {
  id: number
  name: string
  author: string
  requester: string
  requesterUid: number
  requesterOpenId: string
  source: string
  price: number
  isPriority: boolean
  keyShift: string
  queueCount: number
  timestamp: number
}

function getSourceLabel(from: SongRequestFrom | number | undefined): string {
  switch (from) {
    case SongRequestFrom.SC:
      return 'SC点歌'
    case SongRequestFrom.Gift:
      return '礼物点歌'
    case SongRequestFrom.Web:
      return '网页歌单'
    case SongRequestFrom.Manual:
      return '主播添加'
    default:
      return '弹幕点歌'
  }
}

export function normalizeSongRequestEvent(
  item: SongRequestInfo,
  queueCount = 0,
): NormalizedSongRequestEvent {
  return {
    id: item.id,
    name: item.songName || '',
    author: item.song?.author?.filter(Boolean).join(' / ') || '',
    requester: item.user?.name || '主播自选',
    requesterUid: item.user?.uid ?? 0,
    requesterOpenId: item.user?.oid || '',
    source: getSourceLabel(item.from),
    price: item.price ?? 0,
    isPriority: Boolean(item.priorityLevel && item.priorityLevel > 0),
    keyShift: item.song?.keyShift || '',
    queueCount,
    timestamp: Date.now(),
  }
}

export function buildMockSongRequestEvent(overrides?: Partial<NormalizedSongRequestEvent>): NormalizedSongRequestEvent {
  return {
    id: 99999,
    name: '测试曲目',
    author: '测试原唱',
    requester: '测试观众',
    requesterUid: 10000,
    requesterOpenId: 'test-open-id',
    source: '弹幕点歌',
    price: 0,
    isPriority: false,
    keyShift: '+2',
    queueCount: 3,
    timestamp: Date.now(),
    ...overrides,
  }
}
