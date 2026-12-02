import {
  GuardLevel,
  KeywordMatchType,
  QueueFrom,
  QueueGiftFilterType,
  QueueSortType,
  QueueStatus,
  type ResponseQueueModel,
  type ResponseQueueStatsModel,
  type SettingQueue,
} from '@vtsuru/api/generated'
import type { DanmakuEventModel } from '@vtsuru/danmaku'

import { createDefaultSettingQueue } from '../../../auth/account'

export const QUEUE_STATUS_LABELS: Record<QueueStatus, string> = {
  [QueueStatus.Waiting]: '等待中',
  [QueueStatus.Progressing]: '处理中',
  [QueueStatus.Finish]: '已完成',
  [QueueStatus.Cancel]: '已取消',
}

export function normalizeQueueSettings(
  raw: Partial<SettingQueue> | null | undefined,
): SettingQueue {
  const base = createDefaultSettingQueue()
  return {
    ...base,
    ...raw,
    keyword: raw?.keyword ?? base.keyword,
    leaveKeyword: raw?.leaveKeyword ?? base.leaveKeyword,
    pointPriorityKeyword: raw?.pointPriorityKeyword ?? base.pointPriorityKeyword,
    teamSize: Math.max(1, Math.min(20, Math.round(Number(raw?.teamSize ?? base.teamSize) || 1))),
    queueMaxSize: Math.max(0, Number(raw?.queueMaxSize ?? base.queueMaxSize) || 0),
    fanMedalMinLevel: raw?.fanMedalMinLevel ?? base.fanMedalMinLevel ?? 0,
    minGiftPrice: raw?.minGiftPrice ?? base.minGiftPrice ?? 0,
    giftNames: Array.isArray(raw?.giftNames) ? [...raw.giftNames] : [...(base.giftNames ?? [])],
    scIgnoreLimit: raw?.scIgnoreLimit ?? base.scIgnoreLimit ?? true,
  }
}

export function normalizeTimestampMs(ts?: number | null): number {
  if (!ts) return 0
  return ts < 1e12 ? ts * 1000 : ts
}

export function isSameDayMs(ts?: number | null, ref = Date.now()): boolean {
  const ms = normalizeTimestampMs(ts)
  if (!ms) return false
  const a = new Date(ms)
  const b = new Date(ref)
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  )
}

export function formatRelativeQueueTime(ts?: number | null): string {
  const ms = normalizeTimestampMs(ts)
  if (!ms) return '-'
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000))
  if (diffSec < 60) return '刚刚'
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}分钟前`
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}小时前`
  return `${Math.floor(diffSec / 86400)}天前`
}

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

export function formatQueueDateTime(ts?: number | null): string {
  const ms = normalizeTimestampMs(ts)
  if (!ms) return '-'
  const d = new Date(ms)
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`
}

export function formatQueueShortTime(ts?: number | null): string {
  const ms = normalizeTimestampMs(ts)
  if (!ms) return ''
  const d = new Date(ms)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

export function getGuardLabel(level?: number | null): string | null {
  switch (level) {
    case GuardLevel.Zongdu:
      return '总督'
    case GuardLevel.Tidu:
      return '提督'
    case GuardLevel.Jianzhang:
      return '舰长'
    default:
      return null
  }
}

export function getPaymentSummary(
  item: Pick<ResponseQueueModel, 'giftPrice' | 'mysteryBoxName' | 'mysteryBoxPrice'>,
): {
  hasPayment: boolean
  giftPriceText: string | null
  mysteryText: string | null
} {
  const price = item.giftPrice ?? 0
  const hasMystery = Boolean(item.mysteryBoxName)
  return {
    hasPayment: price > 0 || hasMystery,
    giftPriceText: price > 0 ? (Number.isInteger(price) ? String(price) : price.toFixed(1)) : null,
    mysteryText: hasMystery
      ? item.mysteryBoxPrice
        ? `${item.mysteryBoxName} ¥${item.mysteryBoxPrice}`
        : String(item.mysteryBoxName)
      : null,
  }
}

export function getQueueSourceText(item: ResponseQueueModel): string {
  const payment = getPaymentSummary(item)
  switch (item.from) {
    case QueueFrom.Danmaku:
      return payment.giftPriceText ? `弹幕 | ¥${payment.giftPriceText}` : '弹幕'
    case QueueFrom.Gift:
      return payment.mysteryText
        ? `礼物 | ${payment.mysteryText}`
        : payment.giftPriceText
          ? `礼物 | ¥${payment.giftPriceText}`
          : '礼物'
    case QueueFrom.SC:
      return payment.giftPriceText ? `SC | ¥${payment.giftPriceText}` : 'SC'
    case QueueFrom.Web:
      return '网页排队'
    case QueueFrom.Manual:
      return '手动添加'
    default:
      return '未知'
  }
}

export function formatQueueCopyText(items: readonly ResponseQueueModel[]): string {
  return items
    .map((q, idx) => {
      const name = q.user?.name?.trim() || '未知用户'
      const note = q.content?.trim()
      return note ? `${idx + 1}. ${name} - ${note}` : `${idx + 1}. ${name}`
    })
    .join('\n')
}

function compareByRule(
  a: ResponseQueueModel,
  b: ResponseQueueModel,
  sortType: QueueSortType | undefined,
): number {
  switch (sortType) {
    case QueueSortType.GuardFirst: {
      const diff = (a.user?.guard_level || 4) - (b.user?.guard_level || 4)
      if (diff !== 0) return diff
      break
    }
    case QueueSortType.PaymentFist: {
      const diff = (b.giftPrice ?? 0) - (a.giftPrice ?? 0)
      if (diff !== 0) return diff
      break
    }
    case QueueSortType.FansMedalFirst: {
      const wearDiff =
        (b.user?.fans_medal_wearing_status ? 1 : 0) - (a.user?.fans_medal_wearing_status ? 1 : 0)
      if (wearDiff !== 0) return wearDiff
      const lvlDiff = (b.user?.fans_medal_level ?? 0) - (a.user?.fans_medal_level ?? 0)
      if (lvlDiff !== 0) return lvlDiff
      break
    }
    case QueueSortType.TimeFirst:
    default:
      break
  }
  return a.createAt - b.createAt
}

export function sortQueueItems(
  items: readonly ResponseQueueModel[],
  sortType: QueueSortType | undefined,
  isReverse: boolean,
): ResponseQueueModel[] {
  const sorted = [...items].toSorted((a, b) => {
    const pinnedA = Boolean(a.isPinned)
    const pinnedB = Boolean(b.isPinned)
    if (pinnedA !== pinnedB) return pinnedA ? -1 : 1

    const orderA = a.sortOrder
    const orderB = b.sortOrder
    const hasA = orderA !== null && orderA !== undefined
    const hasB = orderB !== null && orderB !== undefined
    if (hasA && hasB) {
      if (orderA !== orderB) return orderA - orderB
      const priorityDiff = (b.priorityLevel ?? 0) - (a.priorityLevel ?? 0)
      if (priorityDiff !== 0) return priorityDiff
      return compareByRule(a, b, sortType)
    }
    if (hasA !== hasB) return hasA ? -1 : 1

    const priorityDiff = (b.priorityLevel ?? 0) - (a.priorityLevel ?? 0)
    if (priorityDiff !== 0) return priorityDiff

    const ruleDiff = compareByRule(a, b, sortType)
    if (ruleDiff === 0) return 0
    return isReverse ? -ruleDiff : ruleDiff
  })

  return sorted.toSorted((a, b) => {
    if (a.status === QueueStatus.Progressing && b.status !== QueueStatus.Progressing) return -1
    if (b.status === QueueStatus.Progressing && a.status !== QueueStatus.Progressing) return 1
    return 0
  })
}

function matchKeyword(text: string, keyword: string, matchType: KeywordMatchType): boolean {
  const key = keyword.trim()
  if (!key) return false
  const clean = text.trim()
  switch (matchType) {
    case KeywordMatchType.Full:
      return clean.toLowerCase() === key.toLowerCase()
    case KeywordMatchType.Contains:
      return clean.toLowerCase().includes(key.toLowerCase())
    case KeywordMatchType.Prefix:
      return clean.toLowerCase().startsWith(key.toLowerCase())
    case KeywordMatchType.Regex:
      try {
        return new RegExp(keyword).test(text)
      } catch {
        return false
      }
    default:
      return false
  }
}

export function shouldForwardQueueDanmakuEvent(
  event: DanmakuEventModel,
  settings: SettingQueue,
  isStreaming?: boolean,
): boolean {
  if (settings.enableOnStreaming && isStreaming !== true) {
    return false
  }

  if (event.kind === 'danmaku') {
    const text = (event.msg ?? '').trim()
    if (!text) return false
    const leaveKw = settings.leaveKeyword?.trim()
    if (
      leaveKw &&
      (text.toLowerCase() === leaveKw.toLowerCase() ||
        text.toLowerCase().startsWith(`${leaveKw.toLowerCase()} `))
    ) {
      return true
    }
    const priorityKw = settings.allowPointPriority ? settings.pointPriorityKeyword?.trim() : ''
    if (priorityKw && text.toLowerCase().startsWith(priorityKw.toLowerCase())) {
      return true
    }
    if (!settings.keyword?.trim()) return false
    return matchKeyword(text, settings.keyword, settings.matchType)
  }

  if (event.kind === 'sc') {
    if (!settings.allowSC) return false
    const minSC = settings.minSCPrice ?? 0
    return minSC <= 0 || (event.price ?? 0) >= minSC
  }

  if (event.kind === 'gift') {
    if (!settings.allowGift && !settings.allowIncreasePaymentBySendGift) {
      return false
    }
    const giftNames = (settings.giftNames ?? []).map((n) => n.trim()).filter(Boolean)
    const hasNames = giftNames.length > 0
    const minPrice = settings.minGiftPrice ?? 0
    const hasPrice = minPrice > 0
    const giftLabel = (event.giftName ?? event.msg ?? '').trim().toLowerCase()
    const nameMatch = hasNames && giftNames.some((n) => giftLabel === n.toLowerCase())
    const priceMatch = hasPrice && (event.price ?? 0) >= minPrice

    if (settings.allowGift) {
      let matched = true
      if (hasNames && hasPrice) {
        matched =
          settings.giftFilterType === QueueGiftFilterType.Or
            ? nameMatch || priceMatch
            : nameMatch && priceMatch
      } else if (hasNames) {
        matched = nameMatch
      } else if (hasPrice) {
        matched = priceMatch
      }
      if (matched) return true
    }

    if (settings.allowIncreasePaymentBySendGift) {
      return Boolean(settings.allowIncreaseByAnyPayment || nameMatch)
    }
    return false
  }

  return false
}

export const SAMPLE_MOCK_NAMES = [
  '小鱼干爱好者',
  '星尘远航者',
  '橘子汽水',
  '秋风扫落叶',
  '可乐要加冰',
  '月下漫步',
]

export const SAMPLE_MOCK_NOTES = [
  '艾欧尼亚 #2333',
  '黑色玫瑰 #1024',
  '瓦罗兰特 ID: Nova#CN1',
  '祖安大区',
  '上单/打野补位',
]

export function createDemoQueueItems(): ResponseQueueModel[] {
  const now = Date.now()
  return [
    {
      id: 101,
      status: QueueStatus.Progressing,
      from: QueueFrom.Danmaku,
      giftPrice: 19.9,
      pointCost: 0,
      pointRefunded: false,
      priorityLevel: 0,
      sortOrder: null,
      isPinned: false,
      content: '艾欧尼亚 #8821',
      batchNo: 3,
      createAt: now - 18 * 60_000,
      startAt: now - 6 * 60_000,
      finishAt: null,
      requestBy: 'danmaku',
      user: {
        name: '星尘旅人',
        uid: 1092831,
        guard_level: GuardLevel.Jianzhang,
        fans_medal_level: 21,
        fans_medal_name: '星辰',
        fans_medal_wearing_status: true,
        face: '',
      },
    },
    {
      id: 102,
      status: QueueStatus.Waiting,
      from: QueueFrom.SC,
      giftPrice: 30,
      pointCost: 0,
      pointRefunded: false,
      priorityLevel: 1,
      sortOrder: null,
      isPinned: true,
      content: '黑色玫瑰 #4099 · 打野补位',
      batchNo: null,
      createAt: now - 12 * 60_000,
      startAt: null,
      finishAt: null,
      requestBy: 'sc',
      user: {
        name: '林间雪',
        uid: 3918231,
        guard_level: GuardLevel.Tidu,
        fans_medal_level: 26,
        fans_medal_name: '星辰',
        fans_medal_wearing_status: true,
        face: '',
      },
    },
    {
      id: 103,
      status: QueueStatus.Waiting,
      from: QueueFrom.Web,
      giftPrice: null,
      pointCost: 100,
      pointRefunded: false,
      priorityLevel: 0,
      sortOrder: null,
      isPinned: false,
      content: 'Nova#CN1',
      batchNo: null,
      createAt: now - 9 * 60_000,
      startAt: null,
      finishAt: null,
      requestBy: 'web',
      user: {
        name: '白雾',
        uid: 2093812,
        guard_level: GuardLevel.None,
        fans_medal_level: 14,
        fans_medal_name: '星辰',
        fans_medal_wearing_status: true,
        face: '',
      },
    },
    {
      id: 104,
      status: QueueStatus.Waiting,
      from: QueueFrom.Gift,
      giftPrice: 52,
      pointCost: 0,
      pointRefunded: false,
      priorityLevel: 0,
      sortOrder: null,
      isPinned: false,
      content: '祖安 #1145',
      batchNo: null,
      createAt: now - 6 * 60_000,
      startAt: null,
      finishAt: null,
      requestBy: 'gift',
      user: {
        name: '青柚子',
        uid: 4123987,
        guard_level: GuardLevel.Jianzhang,
        fans_medal_level: 18,
        fans_medal_name: '星辰',
        fans_medal_wearing_status: false,
        face: '',
      },
    },
    {
      id: 105,
      status: QueueStatus.Waiting,
      from: QueueFrom.Manual,
      giftPrice: null,
      pointCost: 0,
      pointRefunded: false,
      priorityLevel: 0,
      sortOrder: null,
      isPinned: false,
      content: '双人下路组合',
      batchNo: null,
      createAt: now - 3 * 60_000,
      startAt: null,
      finishAt: null,
      requestBy: 'manual',
      user: {
        name: '晚风',
        uid: 5812931,
        guard_level: GuardLevel.None,
        fans_medal_level: 8,
        fans_medal_name: '星辰',
        fans_medal_wearing_status: true,
        face: '',
      },
    },
    {
      id: 98,
      status: QueueStatus.Finish,
      from: QueueFrom.Danmaku,
      giftPrice: null,
      pointCost: 0,
      pointRefunded: false,
      priorityLevel: 0,
      sortOrder: null,
      isPinned: false,
      content: '艾欧尼亚 #7710',
      batchNo: 2,
      createAt: now - 45 * 60_000,
      startAt: now - 38 * 60_000,
      finishAt: now - 22 * 60_000,
      requestBy: 'danmaku',
      user: {
        name: '深夜听众',
        uid: 5510293,
        guard_level: GuardLevel.Jianzhang,
        fans_medal_level: 25,
        fans_medal_name: '星辰',
        fans_medal_wearing_status: true,
        face: '',
      },
    },
    {
      id: 97,
      status: QueueStatus.Finish,
      from: QueueFrom.Web,
      giftPrice: null,
      pointCost: 100,
      pointRefunded: false,
      priorityLevel: 0,
      sortOrder: null,
      isPinned: false,
      content: '比尔吉沃特 #3302',
      batchNo: 1,
      createAt: now - 72 * 60_000,
      startAt: now - 65 * 60_000,
      finishAt: now - 48 * 60_000,
      requestBy: 'web',
      user: {
        name: '抹茶麻薯',
        uid: 6621094,
        guard_level: GuardLevel.None,
        fans_medal_level: 11,
        fans_medal_name: '星辰',
        fans_medal_wearing_status: true,
        face: '',
      },
    },
    {
      id: 96,
      status: QueueStatus.Cancel,
      from: QueueFrom.Web,
      giftPrice: null,
      pointCost: 100,
      pointRefunded: true,
      priorityLevel: 0,
      sortOrder: null,
      isPinned: false,
      content: null,
      batchNo: null,
      createAt: now - 95 * 60_000,
      startAt: null,
      finishAt: now - 82 * 60_000,
      requestBy: 'web',
      user: {
        name: '云端折纸',
        uid: 7742100,
        guard_level: GuardLevel.None,
        fans_medal_level: 5,
        fans_medal_name: '星辰',
        fans_medal_wearing_status: false,
        face: '',
      },
    },
  ]
}

export function createDemoQueueStats(
  items: readonly ResponseQueueModel[],
): ResponseQueueStatsModel {
  const finished = items.filter((q) => q.status === QueueStatus.Finish)
  const waiting = items.filter((q) => q.status === QueueStatus.Waiting)
  const totalGiftPrice = items.reduce((sum, q) => sum + (q.giftPrice ?? 0), 0)
  const totalPointCost = items.reduce(
    (sum, q) => sum + (!q.pointRefunded && q.pointCost ? q.pointCost : 0),
    0,
  )
  return {
    totalCount: items.length,
    waitingCount: waiting.length,
    todayJoinCount: items.length,
    todayFinishedCount: finished.length,
    totalGiftPrice,
    totalPointCost,
    topUsers: [
      { name: '星尘旅人', count: 5 },
      { name: '林间雪', count: 4 },
      { name: '深夜听众', count: 3 },
      { name: '青柚子', count: 2 },
    ],
  }
}
