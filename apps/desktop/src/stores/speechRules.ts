import type { DanmakuEventModel } from '@vtsuru/danmaku'

import { describeGiftBatch } from './speechGiftBatch'

export const SPEECH_EVENTS = {
  message: '普通弹幕',
  gift: '礼物',
  joinFansClub: '加入粉丝团',
  sc: '醒目留言',
  guard: '大航海',
  enter: '入场',
  follow: '关注',
} as const
export type SpeechEvent = keyof typeof SPEECH_EVENTS
export const SPEECH_FIELDS = {
  price: '金额',
  count: '数量',
  guard_level: '大航海等级',
  fans_medal_level: '粉丝牌等级',
  message_length: '消息长度',
  message: '消息',
  gift_name: '礼物名称',
} as const
export const SPEECH_OPERATORS = {
  '>=': '大于等于',
  '<=': '小于等于',
  '==': '等于',
  contains: '包含',
  regex: '正则匹配',
} as const

export type SpeechCondition = {
  field: keyof typeof SPEECH_FIELDS
  op: keyof typeof SPEECH_OPERATORS
  value: string | number
}
export type SpeechRule = { template: string; conditions: SpeechCondition[] }
type SpeechRules = Record<SpeechEvent, { rules: SpeechRule[] }>
type Replacement = { pattern: string; replacement: string; isRegex: boolean }
export interface SpeechPolicy {
  templates: SpeechRules
  enabledEvents: Record<SpeechEvent, boolean>
  blacklistUsers: string[]
  blacklistKeywords: string[]
  textReplacements: Replacement[]
  minGiftPrice: number
  maxTextLength: number
  antiSpamInterval: number
  deduplicateIdentical: boolean
  priorityEvents: SpeechEvent[]
  maxQueueSize: number
  queueFullStrategy: 'drop-oldest' | 'reject-new'
}

export const singleRule = (template: string) => ({ rules: [{ template, conditions: [] }] })

function eventType(event: DanmakuEventModel): SpeechEvent | undefined {
  switch (event.kind) {
    case 'danmaku':
      return 'message'
    case 'gift':
      return isJoinFansClub(event) ? 'joinFansClub' : 'gift'
    case 'sc':
    case 'guard':
    case 'enter':
    case 'follow':
      return event.kind
  }
}

function isJoinFansClub(event: DanmakuEventModel) {
  if (event.giftName !== '粉丝团灯牌') return false
  if (event.fansMedalLevel === 0) return true
  const raw = event.raw
  const openGift =
    raw && typeof raw === 'object' && 'cmd' in raw && raw.cmd === 'LIVE_OPEN_PLATFORM_SEND_GIFT'
  return (
    openGift &&
    (event.fansMedalLevel === undefined || (event.fansMedalLevel === 1 && event.num === 1))
  )
}

function values(event: DanmakuEventModel) {
  return {
    price: event.price ?? 0,
    count: event.num ?? 1,
    guard_level: event.guardLevel,
    fans_medal_level: event.fansMedalLevel ?? 0,
    message_length: (event.msg ?? '').length,
    message: event.msg ?? '',
    gift_name: event.giftName ?? '',
  }
}

export function isSpeechRegex(pattern: string): boolean {
  try {
    new RegExp(pattern)
    return true
  } catch {
    return false
  }
}

function matches({ field, op, value }: SpeechCondition, data: ReturnType<typeof values>) {
  const actual = data[field]
  switch (op) {
    case '>=':
      return value !== '' && Number(actual) >= Number(value)
    case '<=':
      return value !== '' && Number(actual) <= Number(value)
    case '==':
      return typeof actual === 'number'
        ? value !== '' && actual === Number(value)
        : actual === String(value)
    case 'contains':
      return String(actual).includes(String(value))
    case 'regex':
      return isSpeechRegex(String(value)) && new RegExp(String(value), 'i').test(String(actual))
  }
}

export function renderEventSpeech(
  event: DanmakuEventModel,
  rules: SpeechRule[],
  policy: SpeechPolicy,
): string {
  const data = values(event)
  const candidates = rules.filter(({ template }) => template.trim())
  const conditional = candidates.find(
    ({ conditions }) =>
      conditions.length && conditions.every((condition) => matches(condition, data)),
  )
  const generic = candidates.filter(({ conditions }) => !conditions.length)
  const rule = conditional ?? generic[Math.floor(Math.random() * generic.length)]
  if (!rule) return ''
  const name = event.uname
  const message = event.kind === 'danmaku' ? data.message.replace(/\[[^\]]+\]/g, ' ') : data.message
  const gift = data.gift_name || (event.kind === 'guard' ? '大航海' : '礼物')
  const vars: Record<string, string | number> = {
    ...data,
    name,
    uname: name,
    message,
    msg: message,
    gift_name: gift,
    gift,
    num: data.count,
    guard_num: data.count,
    guard_level: ['', '总督', '提督', '舰长'][event.guardLevel]!,
  }
  let text = rule.template.replace(/\{\s*([\w]+)\s*\}/gi, (token, key: string) =>
    String(vars[key.toLowerCase()] ?? token),
  )
  for (const { pattern, replacement, isRegex } of policy.textReplacements) {
    if (!pattern) continue
    if (!isRegex) text = text.replaceAll(pattern, () => replacement)
    else if (isSpeechRegex(pattern)) text = text.replace(new RegExp(pattern, 'gi'), replacement)
  }
  text = text.replace(/\s+/g, ' ').trim()
  return policy.maxTextLength > 0 ? Array.from(text).slice(0, policy.maxTextLength).join('') : text
}

export function createSpeechFilter() {
  const lastUser = new Map<string, number>()
  const lastText = new Map<string, number>()
  function check(
    event: DanmakuEventModel,
    policy: SpeechPolicy,
    now = Date.now(),
    deferGift = false,
  ) {
    const type = eventType(event)
    if (!type) return
    const message = event.msg ?? ''
    const reject = (reason: string) => ({ reason, text: message || event.giftName || event.uname })
    if (!policy.enabledEvents[type]) return reject('事件已关闭')
    if (type === 'message' && (/^(\[\w+\])+$/.test(message.trim()) || event.emojiUrl))
      return reject('纯表情弹幕')
    if (
      policy.blacklistUsers.some((user) =>
        [event.uname.toLowerCase(), String(event.uid)].includes(user.toLowerCase()),
      )
    )
      return reject('用户黑名单')
    if (
      (type === 'message' || type === 'sc') &&
      policy.blacklistKeywords.some(
        (word) => word && message.toLowerCase().includes(word.toLowerCase()),
      )
    )
      return reject('关键词黑名单')
    if (type === 'gift') {
      if (deferGift) return { text: describeGiftBatch(event), batchEvent: event, type }
      if ((event.price ?? 0) < policy.minGiftPrice) return reject('低于礼物金额门槛')
    }
    const text = renderEventSpeech(event, policy.templates[type].rules, policy)
    if (!text) return reject('无匹配模板或内容为空')
    if (type === 'sc' || type === 'guard' || type === 'gift' || type === 'joinFansClub')
      return { text, type }
    const user = `${event.roomId}:${event.openId || event.uid || event.uname}`
    const interval = policy.antiSpamInterval * 1000
    if (interval > 0 && (lastUser.get(user) ?? -Infinity) + interval > now)
      return reject('防刷屏间隔')
    const key = `${type}:${user}:${message}`
    if (policy.deduplicateIdentical && (lastText.get(key) ?? -Infinity) + 10_000 > now)
      return reject('重复内容')
    if (interval > 0) lastUser.set(user, now)
    if (policy.deduplicateIdentical) lastText.set(key, now)
    for (const [map, duration] of [
      [lastUser, interval],
      [lastText, 10_000],
    ] as const) {
      for (const [entry, timestamp] of map) {
        if (timestamp + duration > now && map.size <= 2048) break
        map.delete(entry)
      }
    }
    return { text, type }
  }
  return {
    check,
    clear: () => {
      lastUser.clear()
      lastText.clear()
    },
  }
}
