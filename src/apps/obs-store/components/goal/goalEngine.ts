import { EventDataTypes, GuardLevel } from '@/api/generated/model'

import type { GoalMilestone, GoalState, GoalTimeRule } from './types'

export interface GoalIncomingEvent {
  type: EventDataTypes
  /** 折合人民币元数 */
  priceYuan: number
  guardLevel?: GuardLevel
  num?: number
  /** 礼物名称（用于单品礼物计数或规则匹配） */
  giftName?: string
}

export interface GoalPatchResult {
  patch: Partial<GoalState>
  addedProgress: number
  addedSeconds: number
  isCrit: boolean
  deltaText: string
}

export interface GoalCountdownClockState {
  remainingMs: number
  overtimeMs: number
  isOvertime: boolean
  isZero: boolean
  formatted: string
}

/** 计算进度条填充百分比 (0~100) */
export function computeGoalProgressPercent(current: number, target: number): number {
  if (!target || target <= 0) return 0
  return Math.min(100, Math.max(0, (current / target) * 100))
}

/** 格式化剩余倒计时 (HH:MM:SS) */
export function formatCountdownClock(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000))
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  return [hours, minutes, seconds].map((n) => String(n).padStart(2, '0')).join(':')
}

/** 格式化时间增减标签（兼容正负值与暴击标注） */
export function formatDeltaSecondsLabel(seconds: number, isCrit = false, critMultiplier = 2): string {
  const sign = seconds >= 0 ? '+' : '-'
  const abs = Math.abs(seconds)
  const mins = Math.floor(abs / 60)
  const secs = Number((abs % 60).toFixed(2))
  const core = mins > 0 && secs === 0 ? `${sign}${mins}m` : `${sign}${Number(abs.toFixed(2))}s`
  return isCrit ? `暴击 ×${critMultiplier} ${core}` : core
}

/** 返回按目标值升序排列的有效里程碑 */
export function getSortedMilestones(milestones?: GoalMilestone[]): GoalMilestone[] {
  if (!milestones?.length) return []
  return milestones
    .filter((m) => Number.isFinite(m.target) && m.target > 0 && m.label.trim().length > 0)
    .toSorted((a, b) => a.target - b.target)
}

/** 获取下一个尚未达成的里程碑 */
export function getNextMilestone(current: number, milestones?: GoalMilestone[]): GoalMilestone | null {
  const sorted = getSortedMilestones(milestones)
  return sorted.find((m) => current < m.target) ?? null
}

function matchTimeRule(rule: GoalTimeRule, event: GoalIncomingEvent, priceYuan: number): boolean {
  if (!rule.enabled || !Number.isFinite(rule.deltaSeconds) || rule.deltaSeconds === 0) return false
  if (rule.trigger === 'gift') {
    if (event.type !== EventDataTypes.Gift) return false
    if ((rule.minYuan ?? 0) > 0 && priceYuan < (rule.minYuan ?? 0)) return false
    const kw = rule.keyword?.trim().toLowerCase()
    if (kw && !(event.giftName ?? '').toLowerCase().includes(kw)) return false
    return true
  }
  if (rule.trigger === 'sc') {
    if (event.type !== EventDataTypes.SC) return false
    return priceYuan >= Math.max(0, rule.minYuan ?? 0)
  }
  if (rule.trigger === 'guard') {
    if (event.type !== EventDataTypes.Guard) return false
    if (rule.guardLevel && rule.guardLevel > 0 && event.guardLevel !== rule.guardLevel) return false
    return true
  }
  return false
}

/** 根据传入直播事件计算 Goal / Subathon 状态增量（支持规则加减时与暴击倍率） */
export function computeGoalEventDelta(
  state: GoalState,
  event: GoalIncomingEvent,
  now = Date.now(),
  randomRoll = Math.random(),
): GoalPatchResult | null {
  const count = Math.max(1, event.num ?? 1)
  const priceYuan = Math.max(0, event.priceYuan || 0)

  let addedProgress = 0
  if (state.mode !== 'subathon') {
    if (state.metric === 'guard' && event.type === EventDataTypes.Guard) {
      addedProgress = count
    } else if (
      state.metric === 'amount' &&
      (event.type === EventDataTypes.Gift || event.type === EventDataTypes.SC || event.type === EventDataTypes.Guard)
    ) {
      addedProgress = Number(priceYuan.toFixed(2))
    } else if (state.metric === 'gift_count' && event.type === EventDataTypes.Gift) {
      const keyword = state.targetGiftName?.trim().toLowerCase()
      const name = (event.giftName ?? '').toLowerCase()
      if (!keyword || name.includes(keyword)) {
        addedProgress = count
      }
    } else if (state.metric === 'likes' && event.type === EventDataTypes.Like) {
      addedProgress = count
    } else if (state.metric === 'fans' && event.type === EventDataTypes.Follow) {
      addedProgress = count
    }
  }

  let addedSeconds = 0
  let isCrit = false
  if (state.mode === 'subathon' || state.mode === 'combo') {
    const matchedRules = (state.timeRules ?? []).filter((rule) => matchTimeRule(rule, event, priceYuan))
    if (matchedRules.length > 0) {
      for (const rule of matchedRules) {
        const multiplier = rule.multiplyByCount === false ? 1 : count
        addedSeconds = Number((addedSeconds + rule.deltaSeconds * multiplier).toFixed(2))
      }
    } else if (event.type === EventDataTypes.Guard) {
      if (event.guardLevel === GuardLevel.Zongdu) {
        addedSeconds = Math.round(state.secondsPerZongdu * count)
      } else if (event.guardLevel === GuardLevel.Tidu) {
        addedSeconds = Math.round(state.secondsPerTidu * count)
      } else {
        addedSeconds = Math.round(state.secondsPerJianzhang * count)
      }
    } else if ((event.type === EventDataTypes.Gift || event.type === EventDataTypes.SC) && priceYuan > 0) {
      addedSeconds = Number((priceYuan * Math.max(0, state.secondsPerYuan)).toFixed(2))
    }

    const critChance = Math.min(100, Math.max(0, Number(state.critChance ?? 0)))
    const critMultiplier = Math.max(1, Number(state.critMultiplier ?? 2))
    if (addedSeconds !== 0 && critChance > 0 && critMultiplier > 1 && randomRoll * 100 < critChance) {
      addedSeconds = Number((addedSeconds * critMultiplier).toFixed(2))
      isCrit = true
    }
  }

  if (addedProgress === 0 && addedSeconds === 0) {
    return null
  }

  const nextCurrent = state.allowOverflow
    ? Number((state.current + addedProgress).toFixed(2))
    : Math.min(state.target > 0 ? state.target : Infinity, Number((state.current + addedProgress).toFixed(2)))

  const parts: string[] = []
  if (addedProgress > 0) parts.push(`+${addedProgress}${state.unit ? ` ${state.unit}` : ''}`)
  if (addedSeconds !== 0) {
    parts.push(formatDeltaSecondsLabel(addedSeconds, isCrit, Math.max(1, Number(state.critMultiplier ?? 2))))
  }
  const deltaText = parts.join(' / ')

  const patch: Partial<GoalState> = {
    current: nextCurrent,
    lastDeltaTick: now,
    lastDeltaText: deltaText,
  }

  if (addedSeconds !== 0) {
    const addMs = addedSeconds * 1000
    if (state.countdownPaused) {
      const nextPaused = state.pausedRemainingMs + addMs
      patch.pausedRemainingMs = state.overtimeMode ? nextPaused : Math.max(0, nextPaused)
    } else if (state.overtimeMode) {
      const baseEnd = state.countdownEndAt || now
      patch.countdownEndAt = baseEnd + addMs
    } else {
      const baseEnd = Math.max(now, state.countdownEndAt || now)
      patch.countdownEndAt = Math.max(now, baseEnd + addMs)
    }
  }

  return {
    patch,
    addedProgress,
    addedSeconds,
    isCrit,
    deltaText,
  }
}

/** 计算当前可见剩余毫秒数 */
export function getVisibleRemainingMs(state: GoalState, now = Date.now()): number {
  if (state.countdownPaused) {
    return Math.max(0, state.pausedRemainingMs)
  }
  return Math.max(0, state.countdownEndAt - now)
}

/** 计算含超时正计时与归零标记的时钟状态 */
export function getCountdownClockState(state: GoalState, now = Date.now()): GoalCountdownClockState {
  if (state.countdownPaused) {
    if (state.overtimeMode && state.pausedRemainingMs < 0) {
      const overtimeMs = Math.abs(state.pausedRemainingMs)
      return {
        remainingMs: 0,
        overtimeMs,
        isOvertime: true,
        isZero: false,
        formatted: `+${formatCountdownClock(overtimeMs)}`,
      }
    }
    const remainingMs = Math.max(0, state.pausedRemainingMs)
    return {
      remainingMs,
      overtimeMs: 0,
      isOvertime: false,
      isZero: false,
      formatted: formatCountdownClock(remainingMs),
    }
  }

  const diff = state.countdownEndAt - now
  if (diff <= 0 && state.countdownEndAt > 0) {
    if (state.overtimeMode) {
      const overtimeMs = Math.abs(diff)
      return {
        remainingMs: 0,
        overtimeMs,
        isOvertime: true,
        isZero: false,
        formatted: `+${formatCountdownClock(overtimeMs)}`,
      }
    }
    return {
      remainingMs: 0,
      overtimeMs: 0,
      isOvertime: false,
      isZero: true,
      formatted: '00:00:00',
    }
  }

  const remainingMs = Math.max(0, diff)
  return {
    remainingMs,
    overtimeMs: 0,
    isOvertime: false,
    isZero: false,
    formatted: formatCountdownClock(remainingMs),
  }
}
