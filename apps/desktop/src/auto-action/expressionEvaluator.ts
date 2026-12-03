import { desktopKvGet, desktopKvKeys, desktopKvRemove, desktopKvSet } from '../tauri/storage'
import { TriggerType } from './types'

export const AUTO_ACTION_USER_DATA_PREFIX = 'autoAction.userData.'
const RUNTIME_STORAGE_PREFIX = 'autoaction_runtime_'
const FORBIDDEN_PATH_TOKENS = new Set(['__proto__', 'constructor', 'prototype'])
const SINGLE_PASS_TOKEN_REGEX = /\{\{(js\+|js-run|js):([\s\S]*?)\}\}|\{\{([^}]+)\}\}/g

export interface TemplatePlaceholderDoc {
  token: string
  description: string
}

export const TRIGGER_PLACEHOLDERS: Record<TriggerType, TemplatePlaceholderDoc[]> = {
  [TriggerType.DANMAKU]: [
    { token: '{{user.name}}', description: '发送者昵称' },
    { token: '{{user.uid}}', description: '发送者 UID' },
    { token: '{{danmaku.msg}}', description: '弹幕正文内容' },
    { token: '{{user.medalName}}', description: '佩戴粉丝牌名称' },
    { token: '{{user.medalLevel}}', description: '佩戴粉丝牌等级' },
  ],
  [TriggerType.GIFT]: [
    { token: '{{user.name}}', description: '送礼观众昵称' },
    { token: '{{gift.name}}', description: '礼物名称' },
    { token: '{{gift.count}}', description: '礼物数量' },
    { token: '{{gift.price}}', description: '礼物总价（元）' },
  ],
  [TriggerType.GUARD]: [
    { token: '{{user.name}}', description: '上舰观众昵称' },
    { token: '{{gift.name}}', description: '舰长/提督/总督等级名' },
    { token: '{{gift.price}}', description: '上舰金额（元）' },
    { token: '{{guard.giftCode}}', description: '按大航海等级分配的私信礼品码' },
  ],
  [TriggerType.SUPER_CHAT]: [
    { token: '{{user.name}}', description: 'SC 发送者昵称' },
    { token: '{{danmaku.msg}}', description: 'SC 内容' },
    { token: '{{gift.price}}', description: 'SC 金额（元）' },
  ],
  [TriggerType.FOLLOW]: [{ token: '{{user.name}}', description: '关注观众昵称' }],
  [TriggerType.ENTER]: [{ token: '{{user.name}}', description: '进房观众昵称' }],
  [TriggerType.SCHEDULED]: [
    { token: '{{time.hour}}', description: '当前小时（两位）' },
    { token: '{{time.minute}}', description: '当前分钟（两位）' },
    { token: '{{room.title}}', description: '当前直播间标题' },
  ],
  [TriggerType.POINT_REDEEM]: [
    { token: '{{user.name}}', description: '兑换用户' },
    { token: '{{point.goodsName}}', description: '兑换商品名' },
  ],
  [TriggerType.SONG_REQUEST]: [
    { token: '{{user.name}}', description: '点歌用户' },
    { token: '{{song.name}}', description: '歌曲名称' },
  ],
  [TriggerType.SONG_START]: [{ token: '{{song.name}}', description: '开始播放/演唱的歌曲' }],
  [TriggerType.QUEUE_JOIN]: [{ token: '{{user.name}}', description: '进队观众' }],
  [TriggerType.QUEUE_NEXT_BATCH]: [{ token: '{{queue.users}}', description: '本批叫号用户名列表' }],
  [TriggerType.LIVE_START]: [{ token: '{{room.title}}', description: '开播标题' }],
  [TriggerType.LIVE_END]: [{ token: '{{room.title}}', description: '下播标题' }],
  [TriggerType.DANMAKU_DISCONNECTED]: [{ token: '{{reason}}', description: '断连原因' }],
  [TriggerType.COOKIE_INVALID]: [{ token: '{{account.name}}', description: '失效账号名称' }],
}

export interface ExecutionContext {
  event?: Record<string, unknown>
  variables: Record<string, unknown>
  dryRun: boolean
  dryRuntimeMap: Map<string, unknown>
  dryStorageMap: Map<string, unknown>
}

export function buildExecutionContext(
  event?: Record<string, unknown>,
  extraVars: Record<string, unknown> = {},
  dryRun = false,
): ExecutionContext {
  const now = new Date()
  const hour = String(now.getHours()).padStart(2, '0')
  const minute = String(now.getMinutes()).padStart(2, '0')
  const uName = String(event?.uname ?? event?.username ?? extraVars.uname ?? '观众')
  const uid = Number(event?.uid ?? extraVars.uid ?? 0)
  const msg = String(event?.msg ?? event?.message ?? extraVars.msg ?? '')
  const giftName = String(event?.giftName ?? extraVars.giftName ?? '礼物')
  const giftCount = Number(event?.num ?? event?.giftCount ?? extraVars.giftCount ?? 1)
  const price = Number(event?.price ?? extraVars.price ?? 0)
  const medalLevel = Number(event?.fansMedalLevel ?? event?.medalLevel ?? 0)
  const medalName = String(event?.fansMedalName ?? event?.medalName ?? '')
  const guardLevel = Number(event?.guardLevel ?? 0)

  const variables: Record<string, unknown> = {
    user: { name: uName, uid, medalName, medalLevel, guardLevel },
    danmaku: { msg },
    gift: { name: giftName, count: giftCount, price, code: '' },
    guard: { name: giftName, level: guardLevel, count: giftCount, price, giftCode: '' },
    time: { hour, minute, timestamp: now.getTime() },
    room: extraVars.room ?? { title: '直播中' },
    hasMedal: Boolean(event?.fansMedalWearing || medalLevel > 0),
    medalLevel,
    isCaptain: guardLevel > 0,
    giftValue: price,
    giftName,
    giftCount,
    ...extraVars,
  }

  return {
    event,
    variables,
    dryRun,
    dryRuntimeMap: new Map(),
    dryStorageMap: new Map(),
  }
}

function getByPath(root: Record<string, unknown>, path: string): unknown {
  const parts = path.trim().split('.')
  let cur: unknown = root
  for (const part of parts) {
    if (!part || FORBIDDEN_PATH_TOKENS.has(part)) return undefined
    if (cur === null || typeof cur !== 'object') return undefined
    cur = (cur as Record<string, unknown>)[part]
  }
  return cur
}

function createRuntimeStorageHelpers(ctx: ExecutionContext) {
  const storageCache = new Map<string, unknown>()
  return {
    getData(key: string, fallback?: unknown) {
      if (ctx.dryRun && ctx.dryRuntimeMap.has(key)) return ctx.dryRuntimeMap.get(key)
      try {
        const raw = sessionStorage.getItem(`${RUNTIME_STORAGE_PREFIX}${key}`)
        return raw !== null ? JSON.parse(raw) : fallback
      } catch {
        return fallback
      }
    },
    setData(key: string, val: unknown) {
      if (ctx.dryRun) {
        ctx.dryRuntimeMap.set(key, val)
        return
      }
      try {
        sessionStorage.setItem(`${RUNTIME_STORAGE_PREFIX}${key}`, JSON.stringify(val))
      } catch {
        // ignore
      }
    },
    containsData(key: string) {
      if (ctx.dryRun && ctx.dryRuntimeMap.has(key)) return true
      return sessionStorage.getItem(`${RUNTIME_STORAGE_PREFIX}${key}`) !== null
    },
    removeData(key: string) {
      if (ctx.dryRun) {
        ctx.dryRuntimeMap.delete(key)
        return
      }
      sessionStorage.removeItem(`${RUNTIME_STORAGE_PREFIX}${key}`)
    },
    async getStorageData(key: string, fallback?: unknown) {
      if (ctx.dryRun && ctx.dryStorageMap.has(key)) return ctx.dryStorageMap.get(key)
      if (storageCache.has(key)) return storageCache.get(key)
      const val = await desktopKvGet(`${AUTO_ACTION_USER_DATA_PREFIX}${key}`)
      return val ?? fallback
    },
    async setStorageData(key: string, val: unknown) {
      if (ctx.dryRun) {
        ctx.dryStorageMap.set(key, val)
        return
      }
      storageCache.set(key, val)
      await desktopKvSet(`${AUTO_ACTION_USER_DATA_PREFIX}${key}`, val)
    },
    async hasStorageData(key: string) {
      if (ctx.dryRun && ctx.dryStorageMap.has(key)) return true
      const val = await desktopKvGet(`${AUTO_ACTION_USER_DATA_PREFIX}${key}`)
      return val !== null
    },
    async removeStorageData(key: string) {
      if (ctx.dryRun) {
        ctx.dryStorageMap.delete(key)
        return
      }
      storageCache.delete(key)
      await desktopKvRemove(`${AUTO_ACTION_USER_DATA_PREFIX}${key}`)
    },
    async clearStorageData() {
      if (ctx.dryRun) {
        ctx.dryStorageMap.clear()
        return
      }
      const keys = await desktopKvKeys(AUTO_ACTION_USER_DATA_PREFIX)
      await Promise.all(keys.map((k) => desktopKvRemove(k)))
    },
  }
}

function buildSandboxScope(ctx: ExecutionContext): Record<string, unknown> {
  const helpers = createRuntimeStorageHelpers(ctx)
  const msg = String((ctx.variables.danmaku as { msg?: string } | undefined)?.msg ?? '')
  return {
    ...ctx.variables,
    event: ctx.event ?? {},
    context: ctx.variables,
    ...helpers,
    inDanmaku: (kw: string) => msg.includes(kw),
    str: {
      includes: (s: string, sub: string) => String(s).includes(sub),
      startsWith: (s: string, sub: string) => String(s).startsWith(sub),
      endsWith: (s: string, sub: string) => String(s).endsWith(sub),
    },
  }
}

export function evaluateExpression(expr: string, ctx: ExecutionContext): boolean {
  const trimmed = expr.trim()
  if (!trimmed) return true
  if (/(?:__proto__|constructor|prototype)/.test(trimmed)) return false
  try {
    const scope = buildSandboxScope(ctx)
    const keys = Object.keys(scope)
    const values = keys.map((k) => scope[k])
    // eslint-disable-next-line no-new-func
    const fn = new Function(...keys, `"use strict"; return Boolean(${trimmed});`)
    return Boolean(fn(...values))
  } catch {
    return false
  }
}

export async function renderTemplate(template: string, ctx: ExecutionContext): Promise<string> {
  if (!template) return ''
  const scope = buildSandboxScope(ctx)
  const scopeKeys = Object.keys(scope)
  const scopeVals = scopeKeys.map((k) => scope[k])

  const replacements: Array<{ start: number; end: number; value: string }> = []
  let match: RegExpExecArray | null
  SINGLE_PASS_TOKEN_REGEX.lastIndex = 0

  while ((match = SINGLE_PASS_TOKEN_REGEX.exec(template)) !== null) {
    const start = match.index
    const end = match.index + match[0].length
    const jsKind = match[1]
    const jsBody = match[2]
    const varPath = match[3]

    if (jsKind && jsBody !== undefined) {
      if (/(?:__proto__|constructor|prototype)/.test(jsBody)) {
        replacements.push({ start, end, value: '' })
        continue
      }
      try {
        const isBlock = jsKind === 'js+' || jsKind === 'js-run'
        const code = isBlock ? jsBody : `return (${jsBody});`
        // eslint-disable-next-line no-new-func
        const fn = new Function(...scopeKeys, `"use strict"; return (async () => { ${code} })();`)
        const out = await fn(...scopeVals)
        replacements.push({
          start,
          end,
          value: out === undefined || out === null ? '' : String(out),
        })
      } catch {
        replacements.push({ start, end, value: '' })
      }
    } else if (varPath) {
      const val = getByPath(ctx.variables, varPath)
      replacements.push({ start, end, value: val === undefined || val === null ? '' : String(val) })
    }
  }

  let output = ''
  let cursor = 0
  for (const rep of replacements) {
    output += template.slice(cursor, rep.start) + rep.value
    cursor = rep.end
  }
  output += template.slice(cursor)
  return output
}
