import { sortQueue } from './queue-order'

export { sortQueue, type QueueOrder } from './queue-order'

export type QueueSortType = 'time' | 'guard' | 'price' | 'priority'

export interface QueueSortableItem {
  id: string | number
  createdAt?: number
  guardLevel?: number
  price?: number
  isPriority?: boolean
}

/**
 * 排队 / 点播通用排序引擎：优先插队 > 策略排序（舰长等级 / 金额 / 报名时间）。
 */
export function sortByQueueType<T extends QueueSortableItem>(items: readonly T[], sortType: QueueSortType): T[] {
  return sortQueue(items, sortType === 'priority' ? 'time' : sortType, false, (item) => ({
    createdAt: item.createdAt ?? 0,
    guardLevel: item.guardLevel,
    price: item.price,
    priorityLevel: Number(Boolean(item.isPriority)),
  }))
}

export function getGuardColor(guardLevel: number): string {
  if (guardLevel === 1) return '#ef4444'
  if (guardLevel === 2) return '#a855f7'
  if (guardLevel === 3) return '#3b82f6'
  return '#94a3b8'
}

export function getGuardLabel(guardLevel: number): string {
  if (guardLevel === 1) return '总督'
  if (guardLevel === 2) return '提督'
  if (guardLevel === 3) return '舰长'
  return ''
}

export function getSuperChatColor(price: number): { bg: string; header: string } {
  if (price >= 2000) return { bg: '#ab1a32', header: '#ffd8d8' }
  if (price >= 1000) return { bg: '#e54d4d', header: '#ffe5e5' }
  if (price >= 500) return { bg: '#e09443', header: '#fff1e0' }
  if (price >= 100) return { bg: '#e2b52b', header: '#fff8db' }
  if (price >= 50) return { bg: '#427d9e', header: '#e2f4ff' }
  return { bg: '#2a60b2', header: '#dbeafe' }
}

export function normalizeSongMatchKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[\s\-_.,，。！？!?:：'"“”‘’()（）【】[\]《》<>·]/g, '')
}

export interface VoteOptionInput {
  id: string | number
  label: string
  votes: number
  color?: string
}

export interface VoteStandingItem extends VoteOptionInput {
  percent: number
  rank: number
}

export function computeVoteStandings(options: readonly VoteOptionInput[]): {
  totalVotes: number
  standings: VoteStandingItem[]
} {
  const totalVotes = options.reduce((sum, item) => sum + Math.max(0, item.votes), 0)
  const sorted = [...options].sort((a, b) => b.votes - a.votes)
  const rankMap = new Map<string | number, number>()
  sorted.forEach((item, index) => rankMap.set(item.id, index + 1))

  return {
    totalVotes,
    standings: options.map((item) => ({
      ...item,
      votes: Math.max(0, item.votes),
      percent: totalVotes > 0 ? Math.round((Math.max(0, item.votes) / totalVotes) * 1000) / 10 : 0,
      rank: rankMap.get(item.id) ?? options.length,
    })),
  }
}

const OBS_CHANNEL_RE = /^[a-zA-Z0-9_-]{1,64}$/

export function resolveObsSyncChannel(raw?: string | null): string {
  const trimmed = raw?.trim() ?? ''
  return OBS_CHANNEL_RE.test(trimmed) ? trimmed : 'default'
}
