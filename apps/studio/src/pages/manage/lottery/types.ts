import {
  LiveLotteryTypes,
  type LiveLotteryUserInfo,
  type LotteryUserInfo,
} from '@vtsuru/api/generated'
import type { DanmakuEventModel } from '@vtsuru/danmaku'

import { buildObsUrl } from '../_helpers'

export type LiveLotteryGameMode = 'single' | 'half' | 'flip' | 'wheel' | 'cards' | 'elimination'
type LiveLotteryTriggerType = 'danmaku' | 'gift'
type LiveLotteryFilterType = 'all' | 'contains' | 'regex'
export type LotteryObsStyle = 'slate' | 'transparent' | 'champagne' | 'classic'
export type LotteryObsMode = 'card' | 'banner' | 'compact' | 'grid'

export interface LiveLotteryOption {
  resultCount: number
  lotteryType: LiveLotteryGameMode
  type: LiveLotteryTriggerType
  danmakuFilterType: LiveLotteryFilterType
  danmakuKeyword: string
  needFanMedal: boolean
  needWearFanMedal: boolean
  needGuard: boolean
  fanCardLevel: number
  giftMinPrice: number
  giftName: string
  pointCost: number
  animationSpeed: number
}

export interface LiveLotteryHistoryItem {
  users: LiveLotteryUserInfo[]
  time: number
}

export interface ManualUserFormModel {
  name: string
  avatar: string
  fans_medal_level: number
  fans_medal_name: string
  guard_level: number
}

export interface DynamicLotteryOption {
  resultCount: number
  lotteryType: 'single' | 'half'
  needVIP: boolean
  needFanCard: boolean
  needGuard: boolean
  needCharge: boolean
  fanCardLevel: number
}

export interface DynamicLotteryHistoryItem {
  users: LotteryUserInfo[]
  time: number
  type: 'comment' | 'forward'
  url: string
}

export const STORAGE_KEY_LIVE_OPTION = 'Settings.OpenLive.LotteryOption'
export const STORAGE_KEY_LIVE_HISTORY = 'OpenLive.LotteryHistory'
export const STORAGE_KEY_DYNAMIC_OPTION = 'Settings.LotteryOption'
export const STORAGE_KEY_DYNAMIC_HISTORY = 'LotteryHistory'

export const DEFAULT_LIVE_LOTTERY_OPTION: LiveLotteryOption = {
  resultCount: 1,
  type: 'danmaku',
  lotteryType: 'single',
  danmakuFilterType: 'all',
  danmakuKeyword: '',
  needFanMedal: false,
  needWearFanMedal: false,
  needGuard: false,
  fanCardLevel: 1,
  giftMinPrice: 0,
  giftName: '',
  pointCost: 0,
  animationSpeed: 1000,
}

export const DEFAULT_DYNAMIC_LOTTERY_OPTION: DynamicLotteryOption = {
  resultCount: 1,
  lotteryType: 'single',
  needVIP: false,
  needFanCard: false,
  needGuard: false,
  needCharge: false,
  fanCardLevel: 1,
}

const DEFAULT_LOTTERY_AVATAR =
  'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" fill="%2364748b"><circle cx="24" cy="24" r="24" fill="%23334155"/><path d="M24 23a7 7 0 1 0 0-14 7 7 0 0 0 0 14Zm0 4c-6.67 0-14 3.34-14 8v1a2 2 0 0 0 2 2h24a2 2 0 0 0 2-2v-1c0-4.66-7.33-8-14-8Z" fill="%2394a3b8"/></svg>'

export function readLocalJson<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return fallback
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

export function writeLocalJson<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // ignore storage quota errors
  }
}

export function getSecureRandomInt(max: number): number {
  if (max <= 1) return 0
  return crypto.getRandomValues(new Uint32Array(1))[0]! % max
}

export function parseDynamicId(rawInput: string): string | null {
  const trimmed = rawInput.trim()
  if (!trimmed) return null
  if (/^\d+$/.test(trimmed)) return trimmed
  try {
    const url = new URL(trimmed)
    if (url.hostname.endsWith('bilibili.com')) {
      const parts = url.pathname.split('/').filter(Boolean)
      const last = parts[parts.length - 1]
      if (last && /^\d+$/.test(last)) return last
    }
  } catch {
    return null
  }
  return null
}

export function getLiveLotteryUserKey(user: Pick<LiveLotteryUserInfo, 'openId' | 'uId'>): string {
  const oid = user.openId?.trim()
  if (oid) return `oid:${oid}`
  return user.uId && user.uId > 0 ? `uid:${user.uId}` : ''
}

export function formatLotteryAvatar(avatar?: string, size = 48): string {
  if (!avatar || typeof avatar !== 'string') return DEFAULT_LOTTERY_AVATAR
  const trimmed = avatar.trim()
  if (
    !trimmed ||
    trimmed.includes('noface') ||
    (!trimmed.startsWith('http://') &&
      !trimmed.startsWith('https://') &&
      !trimmed.startsWith('data:image/'))
  ) {
    return DEFAULT_LOTTERY_AVATAR
  }
  if (
    (trimmed.includes('hdslb.com') || trimmed.includes('biliimg.com')) &&
    !trimmed.includes('@')
  ) {
    return `${trimmed}@${size}w_${size}h`
  }
  return trimmed
}

export function getAvatarUrl(avatar?: string): string {
  if (!avatar) return DEFAULT_LOTTERY_AVATAR
  const trimmed = avatar.trim()
  if (!trimmed || trimmed.includes('noface')) return DEFAULT_LOTTERY_AVATAR
  if (trimmed.includes('@')) return trimmed.replace(/@\w+/, '@96w_96h')
  if (trimmed.includes('hdslb.com') || trimmed.includes('biliimg.com')) {
    return `${trimmed}@96w_96h`
  }
  return trimmed
}

export function buildLiveLotteryObsUrl(params: {
  userId?: number | null
  code?: string | null
  style?: LotteryObsStyle
  mode?: LotteryObsMode
}): string {
  const extra: Record<string, string | number | undefined> = {}
  if (params.userId && params.userId > 0) {
    extra.id = params.userId
  } else if (params.code?.trim()) {
    extra.code = params.code.trim()
  } else {
    return ''
  }
  if (params.style && params.style !== 'slate') extra.style = params.style
  if (params.mode && params.mode !== 'card') extra.mode = params.mode
  return buildObsUrl('/obs/live-lottery', extra)
}

export function isLiveUserValid(
  user: LiveLotteryUserInfo,
  event: DanmakuEventModel,
  option: LiveLotteryOption,
): boolean {
  if (option.needWearFanMedal && !user.fans_medal_wearing_status) return false
  if (option.needFanMedal) {
    if (user.fans_medal_level <= 0) return false
    if (option.fanCardLevel > 0 && user.fans_medal_level < option.fanCardLevel) return false
  }
  if (option.needGuard && user.guard_level === 0) return false

  if (option.danmakuKeyword && event.kind === 'danmaku') {
    const msg = event.msg ?? ''
    if (option.danmakuFilterType === 'contains') {
      if (!msg.includes(option.danmakuKeyword)) return false
    } else if (option.danmakuFilterType === 'regex') {
      try {
        if (!new RegExp(option.danmakuKeyword).test(msg)) return false
      } catch {
        return false
      }
    } else if (msg !== option.danmakuKeyword) {
      return false
    }
  }

  if (event.kind === 'gift') {
    if (option.giftMinPrice > 0 && (event.price ?? 0) < option.giftMinPrice) return false
    if (option.giftName.trim() && (event.giftName ?? event.msg ?? '') !== option.giftName.trim()) {
      return false
    }
  }

  return true
}

export function buildLiveLotterySyncBody(options: {
  code?: string
  users: LiveLotteryUserInfo[]
  resultUsers: LiveLotteryUserInfo[]
  drawing: boolean
  finished: boolean
}) {
  const code = options.code?.trim()
  return {
    ...(code ? { code } : {}),
    users: options.users,
    resultUsers: options.resultUsers,
    type: options.finished
      ? LiveLotteryTypes.Result
      : options.drawing
        ? LiveLotteryTypes.Drawing
        : LiveLotteryTypes.Waiting,
  }
}

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

export function formatLotteryTime(ts: number): string {
  const ms = ts < 1e12 ? ts * 1000 : ts
  const d = new Date(ms)
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`
}

export function createDemoLiveUsers(): LiveLotteryUserInfo[] {
  return [
    {
      name: '星尘旅人',
      uId: 100101,
      openId: 'demo_oid_1',
      avatar: '',
      fans_medal_level: 21,
      fans_medal_name: '星辰',
      fans_medal_wearing_status: true,
      guard_level: 3,
    },
    {
      name: '白雾',
      uId: 100202,
      openId: 'demo_oid_2',
      avatar: '',
      fans_medal_level: 16,
      fans_medal_name: '星辰',
      fans_medal_wearing_status: true,
      guard_level: 3,
    },
    {
      name: '林间雪',
      uId: 100303,
      openId: 'demo_oid_3',
      avatar: '',
      fans_medal_level: 11,
      fans_medal_name: '星辰',
      fans_medal_wearing_status: true,
      guard_level: 0,
    },
    {
      name: '青柚子',
      uId: 100404,
      openId: 'demo_oid_4',
      avatar: '',
      fans_medal_level: 6,
      fans_medal_name: '星辰',
      fans_medal_wearing_status: false,
      guard_level: 0,
    },
    {
      name: '深夜听众',
      uId: 100505,
      openId: 'demo_oid_5',
      avatar: '',
      fans_medal_level: 25,
      fans_medal_name: '星辰',
      fans_medal_wearing_status: true,
      guard_level: 2,
    },
    {
      name: '晚风',
      uId: 100606,
      openId: 'demo_oid_6',
      avatar: '',
      fans_medal_level: 0,
      fans_medal_name: '',
      fans_medal_wearing_status: false,
      guard_level: 0,
    },
  ]
}

export function createDemoDynamicUsers(): LotteryUserInfo[] {
  return [
    {
      name: '星尘旅人',
      uId: 100101,
      level: 6,
      avatar: '',
      isVIP: true,
      card: { name: '星辰', level: 21, guardLevel: 3, isGuard: true, isCharge: true },
    },
    {
      name: '白雾',
      uId: 100202,
      level: 5,
      avatar: '',
      isVIP: true,
      card: { name: '星辰', level: 16, guardLevel: 3, isGuard: true, isCharge: false },
    },
    {
      name: '林间雪',
      uId: 100303,
      level: 5,
      avatar: '',
      isVIP: false,
      card: { name: '星辰', level: 11, guardLevel: 0, isGuard: false, isCharge: true },
    },
    {
      name: '青柚子',
      uId: 100404,
      level: 4,
      avatar: '',
      isVIP: true,
      card: { name: '星辰', level: 6, guardLevel: 0, isGuard: false, isCharge: false },
    },
    {
      name: '深夜听众',
      uId: 100505,
      level: 6,
      avatar: '',
      isVIP: true,
      card: { name: '星辰', level: 25, guardLevel: 2, isGuard: true, isCharge: true },
    },
    {
      name: '晚风',
      uId: 100606,
      level: 3,
      avatar: '',
      isVIP: false,
    },
    {
      name: '抹茶麻薯',
      uId: 100707,
      level: 5,
      avatar: '',
      isVIP: true,
      card: { name: '星辰', level: 14, guardLevel: 0, isGuard: false, isCharge: true },
    },
    {
      name: '云端折纸',
      uId: 100808,
      level: 4,
      avatar: '',
      isVIP: false,
      card: { name: '星辰', level: 8, guardLevel: 0, isGuard: false, isCharge: false },
    },
  ]
}
