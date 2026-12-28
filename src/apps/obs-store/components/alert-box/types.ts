import type { ObsWidgetTheme } from '@/apps/obs-store/components/shared/theme'

export type AlertEventKind = 'guard' | 'sc' | 'gift' | 'enter' | 'point_redeem' | 'checkin' | 'follow'

export type AlertAnimation = 'slide' | 'scale' | 'pop'
export type AlertLayoutMode = 'card' | 'fullscreen' | 'chibi'
export type AlertOrientation = 'landscape' | 'portrait'

export interface AlertRuleConfig {
  enabled: boolean
  title: string
  template: string
  accentColor: string
  mediaUrl: string
  audioUrl?: string
}

/** 多档位分档播报规则（支持按礼物金额/名称、大航海等级或进场条件覆盖立绘、音频与版式） */
export interface AlertTierRule {
  id: string
  label: string
  enabled: boolean
  kind: 'gift' | 'sc' | 'guard' | 'enter'
  minYuan: number
  giftNameKeyword: string
  /** 0=不限, 1=总督, 2=提督, 3=舰长 */
  guardLevel: number
  title: string
  template: string
  accentColor: string
  mediaUrl: string
  audioUrl: string
  layoutOverride?: AlertLayoutMode | ''
  durationMs?: number
}

/** 粉丝档案防改名专属规则（按 OUID / UID 绑定，绕过常规门槛触发定制进场或礼遇播报） */
export interface AlertVipRule {
  id: string
  ouid: string
  uid?: number
  uname: string
  badgeTitle: string
  greeting: string
  accentColor: string
  mediaUrl: string
  audioUrl: string
  bypassMinPrice: boolean
  triggerOnEnter: boolean
  triggerOnGift: boolean
  triggerOnGuard: boolean
}

/** 当日生日 / 上舰纪念日粉丝自动庆贺缓存（仅存展示所需昵称与纪念名称） */
export interface AlertCelebrationEntry {
  ouid: string
  uid?: number
  uname: string
  kind: 'birthday' | 'anniversary'
  title: string
  years?: number
}

export interface AlertPayload {
  id: string
  kind: AlertEventKind
  user: string
  ouid?: string
  uid?: number
  avatar?: string
  item?: string
  count?: number
  price?: number
  guardLevel?: number
  medalLevel?: number
  extra?: string
  timestamp: number
  /** 规则解析覆盖字段（可由控制台预处理或播报端实时解析） */
  badgeOverride?: string
  titleOverride?: string
  accentOverride?: string
  mediaUrlOverride?: string
  audioUrlOverride?: string
  layoutOverride?: AlertLayoutMode
  durationMsOverride?: number
  celebrationKind?: 'birthday' | 'anniversary'
  isVip?: boolean
}

export interface AlertBoxState {
  theme: ObsWidgetTheme
  layoutMode: AlertLayoutMode
  orientation: AlertOrientation
  lightBackdrop: boolean
  animation: AlertAnimation
  durationMs: number
  playSound: boolean
  soundVolume: number
  /** 当命中自定义上传语音时，等待语音完整播完再切换下一条 */
  waitForAudioEnd: boolean
  minGiftYuan: number
  /** 进场特效默认触发条件 */
  enterGuardLevels: number[]
  enterMinMedalLevel: number
  enterAllVisitors: boolean
  /** 生日与上舰纪念日联动进场庆贺 */
  autoBirthdayAlert: boolean
  autoAnniversaryAlert: boolean
  birthdayTemplate: string
  anniversaryTemplate: string
  showAvatar: boolean
  showProgressBar: boolean
  fontFamily: string
  rules: Record<AlertEventKind, AlertRuleConfig>
  tiers: AlertTierRule[]
  vipRules: AlertVipRule[]
  todayCelebrations: AlertCelebrationEntry[]
  /** 本地 YYYY-MM-DD，用于跨午夜失效校验 */
  todayCelebrationsDate?: string
}

export function getLocalDateKey(date = new Date()): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export type AlertBoxAction =
  | { type: 'TRIGGER_ALERT'; payload: AlertPayload }
  | { type: 'CLEAR_QUEUE' }

export interface AlertKindMeta {
  kind: AlertEventKind
  label: string
  shortLabel: string
  badge: string
  defaultRule: AlertRuleConfig
}

export const ALERT_KIND_LIST: AlertKindMeta[] = [
  {
    kind: 'guard',
    label: '新上舰 / 续费',
    shortLabel: '模拟上舰',
    badge: '大航海',
    defaultRule: {
      enabled: true,
      title: '欢迎登船 · 大航海成员',
      template: '感谢 {user} 开通了 {item} ×{count}，{extra}',
      accentColor: '#38bdf8',
      mediaUrl: '',
      audioUrl: '',
    },
  },
  {
    kind: 'enter',
    label: '贵宾进场特效',
    shortLabel: '模拟贵宾进场',
    badge: 'VIP 进场',
    defaultRule: {
      enabled: true,
      title: '贵宾光临直播间',
      template: '欢迎 {item} {user} 来到直播间 {extra}',
      accentColor: '#eab308',
      mediaUrl: '',
      audioUrl: '',
    },
  },
  {
    kind: 'sc',
    label: '醒目留言 SC',
    shortLabel: '模拟 SC',
    badge: 'SUPER CHAT',
    defaultRule: {
      enabled: true,
      title: '收到醒目留言',
      template: '{user} 发送了 ￥{price} 醒目留言：{extra}',
      accentColor: '#f59e0b',
      mediaUrl: '',
      audioUrl: '',
    },
  },
  {
    kind: 'gift',
    label: '礼物投喂',
    shortLabel: '模拟大礼物',
    badge: '投喂礼物',
    defaultRule: {
      enabled: true,
      title: '收到豪华投喂',
      template: '感谢 {user} 投喂 {item} ×{count}（￥{price}）',
      accentColor: '#f43f5e',
      mediaUrl: '',
      audioUrl: '',
    },
  },
  {
    kind: 'point_redeem',
    label: '积分商城兑换',
    shortLabel: '模拟积分兑换',
    badge: '积分兑换',
    defaultRule: {
      enabled: true,
      title: '积分商城新订单',
      template: '{user} 兑换了 {item} ×{count}（消耗 {price} 积分）{extra}',
      accentColor: '#a855f7',
      mediaUrl: '',
      audioUrl: '',
    },
  },
  {
    kind: 'checkin',
    label: '弹幕签到',
    shortLabel: '模拟签到',
    badge: '每日签到',
    defaultRule: {
      enabled: true,
      title: '弹幕签到成功',
      template: '{user} 签到成功，获得 {price} 积分 · {extra}',
      accentColor: '#10b981',
      mediaUrl: '',
      audioUrl: '',
    },
  },
  {
    kind: 'follow',
    label: '新增关注',
    shortLabel: '模拟关注',
    badge: '新粉丝',
    defaultRule: {
      enabled: true,
      title: '感谢新关注',
      template: '欢迎 {user} 关注直播间，{extra}',
      accentColor: '#ec4899',
      mediaUrl: '',
      audioUrl: '',
    },
  },
]

export const ALERT_KIND_MAP: Record<AlertEventKind, AlertKindMeta> = Object.fromEntries(
  ALERT_KIND_LIST.map((item) => [item.kind, item]),
) as Record<AlertEventKind, AlertKindMeta>

export const DEFAULT_ALERT_RULES: Record<AlertEventKind, AlertRuleConfig> = Object.fromEntries(
  ALERT_KIND_LIST.map((item) => [item.kind, { ...item.defaultRule }]),
) as Record<AlertEventKind, AlertRuleConfig>

export const DEFAULT_ALERT_TIERS: AlertTierRule[] = [
  {
    id: 'tier-gift-50',
    label: '高额礼物档 (≥¥50)',
    enabled: false,
    kind: 'gift',
    minYuan: 50,
    giftNameKeyword: '',
    guardLevel: 0,
    title: '豪华投喂致谢',
    template: '重磅感谢 {user} 送出 {item} ×{count}（￥{price}）',
    accentColor: '#f43f5e',
    mediaUrl: '',
    audioUrl: '',
    layoutOverride: '',
    durationMs: 6000,
  },
  {
    id: 'tier-guard-tidu',
    label: '提督 / 总督全屏庆典',
    enabled: false,
    kind: 'guard',
    minYuan: 0,
    giftNameKeyword: '',
    guardLevel: 2,
    title: '荣耀登船庆典',
    template: '热烈欢迎 {user} 开通 {item} ×{count}，全舱致敬',
    accentColor: '#eab308',
    mediaUrl: '',
    audioUrl: '',
    layoutOverride: 'fullscreen',
    durationMs: 7500,
  },
]

export const DEFAULT_ALERT_BOX_STATE: AlertBoxState = {
  theme: 'card',
  layoutMode: 'card',
  orientation: 'landscape',
  lightBackdrop: false,
  animation: 'pop',
  durationMs: 4500,
  playSound: true,
  soundVolume: 45,
  waitForAudioEnd: true,
  minGiftYuan: 10,
  enterGuardLevels: [1, 2, 3],
  enterMinMedalLevel: 20,
  enterAllVisitors: false,
  autoBirthdayAlert: true,
  autoAnniversaryAlert: true,
  birthdayTemplate: '今天是 {user} 的生日，祝生日快乐，万事胜意',
  anniversaryTemplate: '今天是与 {user} 的「{extra}」，感谢一路相伴',
  showAvatar: true,
  showProgressBar: true,
  fontFamily: '',
  rules: structuredClone(DEFAULT_ALERT_RULES),
  tiers: structuredClone(DEFAULT_ALERT_TIERS),
  vipRules: [],
  todayCelebrations: [],
  todayCelebrationsDate: '',
}

export function getAlertRule(state: AlertBoxState, kind: AlertEventKind): AlertRuleConfig {
  const fallback = DEFAULT_ALERT_RULES[kind]
  const current = state.rules?.[kind]
  if (!current) return fallback
  return {
    ...fallback,
    ...current,
  }
}

export function matchVipRule(state: AlertBoxState, ouid?: string, uid?: number): AlertVipRule | null {
  const list = state.vipRules ?? []
  if (!list.length) return null
  const normalizedOuid = (ouid || '').trim().toLowerCase()
  return (
    list.find(
      (rule) =>
        (normalizedOuid && rule.ouid && rule.ouid.trim().toLowerCase() === normalizedOuid) ||
        (uid && uid > 0 && rule.uid && rule.uid === uid),
    ) ?? null
  )
}

export function matchTodayCelebration(
  state: AlertBoxState,
  ouid?: string,
  uid?: number,
  nowDate = new Date(),
): AlertCelebrationEntry | null {
  if (!state.todayCelebrationsDate || state.todayCelebrationsDate !== getLocalDateKey(nowDate)) {
    return null
  }
  const list = state.todayCelebrations ?? []
  if (!list.length) return null
  const normalizedOuid = (ouid || '').trim().toLowerCase()
  return (
    list.find((entry) => {
      if (entry.kind === 'birthday' && !state.autoBirthdayAlert) return false
      if (entry.kind === 'anniversary' && !state.autoAnniversaryAlert) return false
      return (
        (normalizedOuid && entry.ouid && entry.ouid.trim().toLowerCase() === normalizedOuid) ||
        (uid && uid > 0 && entry.uid && entry.uid === uid)
      )
    }) ?? null
  )
}

export function matchBestTierRule(state: AlertBoxState, payload: AlertPayload): AlertTierRule | null {
  const tiers = (state.tiers ?? []).filter((t) => t.enabled && t.kind === payload.kind)
  if (!tiers.length) return null

  const matched = tiers.filter((tier) => {
    if (tier.minYuan > 0 && (payload.price ?? 0) < tier.minYuan) return false
    if (tier.giftNameKeyword.trim()) {
      const kw = tier.giftNameKeyword.trim().toLowerCase()
      if (!(payload.item || '').toLowerCase().includes(kw)) return false
    }
    if (tier.guardLevel > 0) {
      const gl = payload.guardLevel ?? 0
      // 大航海数值：1 总督 > 2 提督 > 3 舰长，小于等于目标等级视为满足更高或同等礼遇
      if (gl <= 0 || gl > tier.guardLevel) return false
    }
    return true
  })

  if (!matched.length) return null
  // 优先精确礼物名匹配，其次高金额阈值，其次高大航海等级
  return matched.toSorted((a, b) => {
    const aKw = a.giftNameKeyword.trim() ? 1 : 0
    const bKw = b.giftNameKeyword.trim() ? 1 : 0
    if (aKw !== bKw) return bKw - aKw
    if (a.minYuan !== b.minYuan) return b.minYuan - a.minYuan
    if (a.guardLevel !== b.guardLevel) {
      if (a.guardLevel === 0) return 1
      if (b.guardLevel === 0) return -1
      return a.guardLevel - b.guardLevel
    }
    return 0
  })[0] ?? null
}

export interface ResolvedAlertPresentation {
  badge: string
  title: string
  template: string
  accentColor: string
  mediaUrl: string
  audioUrl: string
  layoutMode: AlertLayoutMode
  durationMs: number
  celebrationKind?: 'birthday' | 'anniversary'
  isVip: boolean
}

export function resolveAlertPresentation(
  state: AlertBoxState,
  payload: AlertPayload,
): ResolvedAlertPresentation {
  const baseRule = getAlertRule(state, payload.kind)
  const tier = matchBestTierRule(state, payload)
  const vip = matchVipRule(state, payload.ouid, payload.uid)
  const celebration = payload.kind === 'enter' ? matchTodayCelebration(state, payload.ouid, payload.uid) : null

  const vipActive = Boolean(
    payload.isVip ||
      (vip &&
        ((payload.kind === 'enter' && vip.triggerOnEnter) ||
          (payload.kind === 'gift' && vip.triggerOnGift) ||
          (payload.kind === 'guard' && vip.triggerOnGuard))),
  )

  let badge = ALERT_KIND_MAP[payload.kind]?.badge ?? 'EVENT'
  let title = baseRule.title
  let template = baseRule.template
  let accentColor = baseRule.accentColor
  let mediaUrl = baseRule.mediaUrl
  let audioUrl = baseRule.audioUrl || ''
  let layoutMode: AlertLayoutMode = state.layoutMode || 'card'
  let durationMs = state.durationMs || 4500

  if (tier) {
    if (tier.title) title = tier.title
    if (tier.template) template = tier.template
    if (tier.accentColor) accentColor = tier.accentColor
    if (tier.mediaUrl) mediaUrl = tier.mediaUrl
    if (tier.audioUrl) audioUrl = tier.audioUrl
    if (tier.layoutOverride) layoutMode = tier.layoutOverride
    if (tier.durationMs && tier.durationMs >= 1500) durationMs = tier.durationMs
  }

  if (vip && vipActive) {
    if (vip.badgeTitle) badge = vip.badgeTitle
    if (vip.greeting) template = vip.greeting
    if (vip.accentColor) accentColor = vip.accentColor
    if (vip.mediaUrl) mediaUrl = vip.mediaUrl
    if (vip.audioUrl) audioUrl = vip.audioUrl
  }

  if (celebration) {
    badge = celebration.kind === 'birthday' ? '生日快乐' : '纪念日庆贺'
    title = celebration.kind === 'birthday' ? '今日寿星驾到' : celebration.title
    template =
      celebration.kind === 'birthday'
        ? state.birthdayTemplate || DEFAULT_ALERT_BOX_STATE.birthdayTemplate
        : state.anniversaryTemplate || DEFAULT_ALERT_BOX_STATE.anniversaryTemplate
    accentColor = celebration.kind === 'birthday' ? '#f43f5e' : '#eab308'
  }

  return {
    badge: payload.badgeOverride || badge,
    title: payload.titleOverride || title,
    template,
    accentColor: payload.accentOverride || accentColor,
    mediaUrl: payload.mediaUrlOverride ?? mediaUrl,
    audioUrl: payload.audioUrlOverride ?? audioUrl,
    layoutMode: payload.layoutOverride || layoutMode,
    durationMs: payload.durationMsOverride || durationMs,
    celebrationKind: payload.celebrationKind || celebration?.kind,
    isVip: vipActive,
  }
}

export function formatAlertPrice(price?: number): string {
  if (price === undefined || price === null || Number.isNaN(price)) return '0'
  return Number.isInteger(price) ? String(price) : price.toFixed(1)
}

export function renderAlertTemplate(template: string, payload: AlertPayload): string {
  const vars: Record<string, string> = {
    '{user}': payload.user || '神秘观众',
    '{item}': payload.item || '',
    '{count}': String(payload.count ?? 1),
    '{price}': formatAlertPrice(payload.price),
    '{extra}': payload.extra || '',
  }
  let output = template
  for (const [token, value] of Object.entries(vars)) {
    output = output.split(token).join(value)
  }
  return output
    .replace(/\s+/g, ' ')
    .replace(/(?:\s*[·•]\s*){2,}/g, ' · ')
    .replace(/[\s:：·•\-—，,、]+$/g, '')
    .trim()
}

export function createSampleAlertPayload(kind: AlertEventKind): AlertPayload {
  const id = `sim-${kind}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
  const timestamp = Date.now()
  switch (kind) {
    case 'guard':
      return {
        id,
        kind,
        user: '星野观测员',
        item: '舰长',
        guardLevel: 3,
        count: 1,
        price: 198,
        extra: '欢迎加入大航海',
        timestamp,
      }
    case 'enter':
      return {
        id,
        kind,
        user: '星海守望者',
        item: '提督',
        guardLevel: 2,
        medalLevel: 26,
        count: 1,
        price: 0,
        extra: '前排落座',
        isVip: true,
        timestamp,
      }
    case 'sc':
      return {
        id,
        kind,
        user: '深夜打call机',
        item: '醒目留言',
        count: 1,
        price: 50,
        extra: '主播今天状态超棒，辛苦了，注意多喝热水',
        timestamp,
      }
    case 'gift':
      return {
        id,
        kind,
        user: '甜筒批发商',
        item: '璀璨星河',
        count: 2,
        price: 104,
        extra: '',
        timestamp,
      }
    case 'point_redeem':
      return {
        id,
        kind,
        user: '积分大富翁',
        item: '指定点歌券',
        count: 1,
        price: 300,
        extra: '备注：想听一首轻快的歌',
        timestamp,
      }
    case 'checkin':
      return {
        id,
        kind,
        user: '早起打卡酱',
        item: '每日签到',
        count: 1,
        price: 20,
        extra: '连续签到 14 天 · 今日第 3 名',
        timestamp,
      }
    case 'follow':
      return {
        id,
        kind,
        user: '路过的小狐狸',
        item: '关注',
        count: 1,
        price: 0,
        extra: '感谢支持',
        timestamp,
      }
  }
}
