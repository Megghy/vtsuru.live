import {
  AUTO_ACTION_USER_DATA_PREFIX,
  persistedGetJson,
  persistedListKeys,
  persistedRemoveItem,
  persistedRemoveKeys,
  persistedSetJson,
} from '@/shared/storage/persist'

import { createDefaultRule } from './migration'
import type { AutoActionRule, ExecutionContext, RuntimeState } from './types'
import { TriggerType } from './types'

function userDataKey(key: string): string {
  return key.startsWith(AUTO_ACTION_USER_DATA_PREFIX) ? key : `${AUTO_ACTION_USER_DATA_PREFIX}${key}`
}

export const RUNTIME_STORAGE_PREFIX = 'autoaction_runtime_'

export function createDefaultRuntimeState(): RuntimeState {
  return {
    lastExecutionTime: {},
    lastUserExecutionTime: {},
    scheduledTimers: {},
    timerStartTimes: {},
    globalTimerStartTime: null,
    sentActionUsers: {},
    sequentialLineIndex: {},
    sessionHitCounts: {},
    batchBuffers: {},
  }
}

export function createDefaultAutoAction(triggerType: TriggerType): AutoActionRule {
  return createDefaultRule(triggerType)
}

export function getRandomTemplate(template: string): string | null {
  if (!template) return null
  const lines = template
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0)
  if (lines.length === 0) return null
  if (lines.length === 1) return lines[0]
  return lines[Math.floor(Math.random() * lines.length)]
}

export function getSequentialTemplate(template: string, currentIndex = 0): { line: string; nextIndex: number } | null {
  if (!template) return null
  const lines = template
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0)
  if (lines.length === 0) return null
  const safeIndex = ((currentIndex % lines.length) + lines.length) % lines.length
  return {
    line: lines[safeIndex],
    nextIndex: (safeIndex + 1) % lines.length,
  }
}

const VALID_JS_IDENTIFIER_RE = /^[a-zA-Z_$][a-zA-Z0-9_$]*$/

export function validateLogicalExpression(expression: string): string | null {
  if (!expression || expression.trim() === '') return null
  try {
    // eslint-disable-next-line ts/no-implied-eval, no-new-func
    void new Function(`return (${expression});`)
    return null
  } catch (error) {
    return error instanceof Error ? error.message : String(error)
  }
}

export function evaluateExpression(expression: string, context: ExecutionContext): boolean {
  if (!expression || expression.trim() === '') return true

  try {
    const utils = {
      inDanmaku: (keyword: string) => {
        if (!context.event?.msg) return false
        return context.event.msg.includes(keyword)
      },
      giftValue: () => {
        if (!context.event) return 0
        return Math.abs(context.event.price || 0)
      },
      giftName: () => context.event?.msg || '',
      giftCount: () => context.event?.num || 0,
      hasMedal: () => context.event?.fans_medal_wearing_status || false,
      medalLevel: () => context.event?.fans_medal_level || 0,
      isCaptain: () => (context.event?.guard_level || 0) > 0,
      getData: context.getData,
      containsData: context.containsData,
      time: {
        hour: new Date().getHours(),
        minute: new Date().getMinutes(),
      },
      str: {
        includes: (str: string, search: string) => str.includes(search),
        startsWith: (str: string, search: string) => str.startsWith(search),
        endsWith: (str: string, search: string) => str.endsWith(search),
      },
    }

    const reservedNames = new Set(['context', 'event', ...Object.keys(utils)])
    const variableEntries = Object.entries(context.variables ?? {}).filter(
      ([key]) => VALID_JS_IDENTIFIER_RE.test(key) && !reservedNames.has(key),
    )

    const scopeKeys = [...Object.keys(utils), ...variableEntries.map(([k]) => k)]
    const scopeValues = [...Object.values(utils), ...variableEntries.map(([, v]) => v)]

    // eslint-disable-next-line ts/no-implied-eval, no-new-func
    const evalFunc = new Function(
      'context',
      'event',
      ...scopeKeys,
      `try { return (${expression}); } catch(e) { console.error('表达式评估错误:', e); return false; }`,
    )

    return Boolean(evalFunc(context, context.event ?? null, ...scopeValues))
  } catch (error) {
    console.error('表达式评估错误:', error)
    return false
  }
}

export function buildExecutionContext(
  event: any,
  roomId: number | undefined,
  triggerType?: TriggerType,
  additionalContext?: Record<string, any>,
  options?: { dryRun?: boolean },
): ExecutionContext {
  const now = Date.now()
  const dateObj = new Date(now)
  const isDryRun = Boolean(options?.dryRun)
  const dryRuntimeMap = new Map<string, unknown>()
  const dryStorageMap = new Map<string, unknown>()

  const context: ExecutionContext = {
    event,
    roomId,
    timestamp: now,
    variables: {
      date: {
        formatted: dateObj.toLocaleString('zh-CN'),
        year: dateObj.getFullYear(),
        month: dateObj.getMonth() + 1,
        day: dateObj.getDate(),
        hour: dateObj.getHours(),
        minute: dateObj.getMinutes(),
        second: dateObj.getSeconds(),
      },
      timeOfDay: () => {
        const hour = dateObj.getHours()
        if (hour < 6) return '凌晨'
        if (hour < 9) return '早上'
        if (hour < 12) return '上午'
        if (hour < 14) return '中午'
        if (hour < 18) return '下午'
        if (hour < 22) return '晚上'
        return '深夜'
      },
    },
    getData: <T>(key: string, defaultValue?: T): T | undefined => {
      if (isDryRun) {
        if (dryRuntimeMap.has(key)) return dryRuntimeMap.get(key) as T
        const prefixedKey = RUNTIME_STORAGE_PREFIX + key
        try {
          const storedValue = sessionStorage.getItem(prefixedKey)
          if (storedValue === null) return defaultValue
          return JSON.parse(storedValue) as T
        } catch {
          return defaultValue
        }
      }
      const prefixedKey = RUNTIME_STORAGE_PREFIX + key
      try {
        const storedValue = sessionStorage.getItem(prefixedKey)
        if (storedValue === null) return defaultValue
        return JSON.parse(storedValue) as T
      } catch (error) {
        console.error(`[Runtime SessionStorage] Error getting/parsing key '${key}':`, error)
        return defaultValue
      }
    },
    setData: <T>(key: string, value: T): void => {
      if (isDryRun) {
        if (value === undefined) dryRuntimeMap.delete(key)
        else dryRuntimeMap.set(key, value)
        return
      }
      const prefixedKey = RUNTIME_STORAGE_PREFIX + key
      try {
        if (value === undefined) {
          sessionStorage.removeItem(prefixedKey)
          return
        }
        sessionStorage.setItem(prefixedKey, JSON.stringify(value))
      } catch (error) {
        console.error(`[Runtime SessionStorage] Error setting key '${key}':`, error)
        sessionStorage.removeItem(prefixedKey)
      }
    },
    containsData: (key: string): boolean => {
      if (isDryRun) {
        if (dryRuntimeMap.has(key)) return true
        return sessionStorage.getItem(RUNTIME_STORAGE_PREFIX + key) !== null
      }
      return sessionStorage.getItem(RUNTIME_STORAGE_PREFIX + key) !== null
    },
    removeData: (key: string): void => {
      if (isDryRun) {
        dryRuntimeMap.delete(key)
        return
      }
      sessionStorage.removeItem(RUNTIME_STORAGE_PREFIX + key)
    },
    getStorageData: async <T>(key: string, defaultValue?: T): Promise<T | undefined> => {
      if (isDryRun && dryStorageMap.has(key)) return dryStorageMap.get(key) as T
      const value = await persistedGetJson<T>(userDataKey(key))
      return value === undefined ? defaultValue : value
    },
    setStorageData: async <T>(key: string, value: T): Promise<void> => {
      if (isDryRun) {
        dryStorageMap.set(key, value)
        return
      }
      await persistedSetJson(userDataKey(key), value)
    },
    hasStorageData: async (key: string): Promise<boolean> => {
      if (isDryRun && dryStorageMap.has(key)) return true
      return (await persistedGetJson(userDataKey(key))) !== undefined
    },
    removeStorageData: async (key: string): Promise<void> => {
      if (isDryRun) {
        dryStorageMap.delete(key)
        return
      }
      await persistedRemoveItem(userDataKey(key))
    },
    clearStorageData: async (): Promise<void> => {
      if (isDryRun) {
        dryStorageMap.clear()
        return
      }
      await persistedRemoveKeys(await persistedListKeys(AUTO_ACTION_USER_DATA_PREFIX))
    },
  }

  if (event) {
    context.variables.user = {
      name: event.uname,
      uid: event.uid,
      guardLevel: event.guard_level ?? 0,
      hasMedal: Boolean(event.fans_medal_wearing_status),
      medalLevel: event.fans_medal_level ?? 0,
      medalName: event.fans_medal_name ?? '',
    }
    context.variables.danmaku = event
    context.variables.message = event.msg ?? ''

    if (triggerType === TriggerType.GIFT) {
      const count = event.num || 1
      const totalPrice = event.price || 0
      const summary = `${count}个${event.msg || '礼物'}`
      context.variables.gift = {
        name: event.msg,
        count,
        price: count > 0 ? totalPrice / count : totalPrice,
        totalPrice,
        summary,
      }
      context.variables.batch = {
        userNames: event.uname || '观众',
        userCount: 1,
        eventCount: 1,
        summary,
        totalPrice,
      }
    } else if (triggerType === TriggerType.ENTER) {
      context.variables.batch = {
        userNames: event.uname || '观众',
        userCount: 1,
        eventCount: 1,
        summary: event.uname || '观众',
      }
    } else if (triggerType === TriggerType.GUARD) {
      const guardLevelMap: Record<number, string> = {
        1: '总督',
        2: '提督',
        3: '舰长',
        0: '无舰长',
      }
      context.variables.guard = {
        level: event.guard_level || 0,
        levelName: guardLevelMap[event.guard_level || 0] || '未知舰长等级',
        giftCode: '',
        hasGiftCode: false,
        giftCodeRemaining: 0,
      }
    } else if (triggerType === TriggerType.SUPER_CHAT) {
      context.variables.sc = {
        message: event.msg,
        price: event.price || 0,
      }
    }
  }

  if (additionalContext) {
    context.variables = {
      ...context.variables,
      ...additionalContext,
    }
  }

  return context
}
