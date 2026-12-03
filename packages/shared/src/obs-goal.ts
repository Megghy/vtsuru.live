import { boolVal, numVal, strProp as strVal } from './record'

type GoalState = Record<string, unknown>

interface GoalEvent {
  id?: string
  kind: string
  item?: string
  count?: number
  priceYuan?: number
  guardLevel?: number
}

export const defaultGoalCountdownMs = 3600_000

export function goalRemainingTime(state: GoalState, now: number) {
  const remaining = boolVal(state, 'countdownPaused', true)
    ? numVal(state, 'pausedRemainingMs', defaultGoalCountdownMs)
    : numVal(state, 'countdownEndAt') - now
  return Math.max(0, remaining)
}

export function goalTimeDelta(state: GoalState, seconds: number, now: number) {
  const remaining = Math.max(0, goalRemainingTime(state, now) + seconds * 1000)
  return boolVal(state, 'countdownPaused', true)
    ? { pausedRemainingMs: remaining }
    : { countdownEndAt: now + remaining }
}

export function goalProgressDelta(state: GoalState, amount: number) {
  const next = Math.max(0, Number((numVal(state, 'current', 0) + amount).toFixed(2)))
  return {
    current: boolVal(state, 'allowOverflow', true)
      ? next
      : Math.min(next, numVal(state, 'target', 30)),
  }
}

const paidEventKinds = new Set(['gift', 'sc', 'guard'])

function eventProgress(state: GoalState, event: GoalEvent, count: number, price: number) {
  switch (strVal(state, 'metric', 'guard')) {
    case 'guard':
      return event.kind === 'guard' ? count : 0
    case 'amount':
      return paidEventKinds.has(event.kind) ? Number(price.toFixed(2)) : 0
    case 'gift_count': {
      const keyword = strVal(state, 'targetGiftName').trim().toLowerCase()
      return event.kind === 'gift' && (event.item ?? '').toLowerCase().includes(keyword) ? count : 0
    }
    case 'fans':
      return event.kind === 'follow' ? count : 0
    case 'likes':
      return event.kind === 'like' ? count : 0
    default:
      return 0
  }
}

function eventSeconds(state: GoalState, event: GoalEvent, count: number, price: number) {
  if (event.kind === 'guard') {
    switch (event.guardLevel) {
      case 1:
        return Math.round(numVal(state, 'secondsPerZongdu', 1800) * count)
      case 2:
        return Math.round(numVal(state, 'secondsPerTidu', 900) * count)
      default:
        return Math.round(numVal(state, 'secondsPerJianzhang', 300) * count)
    }
  }
  return paidEventKinds.has(event.kind)
    ? Math.round(numVal(state, 'secondsPerYuan', 15) * price)
    : 0
}

export function goalDeltaLabel(amount: number, unit: string) {
  return `${amount > 0 ? '+' : ''}${amount}${unit}`
}

export function goalEventPatch(state: GoalState, event: GoalEvent, now = Date.now()) {
  const recentIds = Array.isArray(state.recentGoalEventIds) ? state.recentGoalEventIds : []
  if (event.id && recentIds.includes(event.id)) return null
  const mode = strVal(state, 'mode', 'combo')
  const count = Math.max(1, event.count ?? 1)
  const price = Math.max(0, event.priceYuan ?? 0)
  const progress = mode === 'subathon' ? 0 : eventProgress(state, event, count, price)
  const seconds = mode === 'goal' ? 0 : eventSeconds(state, event, count, price)
  if (progress <= 0 && seconds <= 0) return null
  const labels = []
  if (progress > 0) labels.push(goalDeltaLabel(progress, strVal(state, 'unit')))
  if (seconds > 0) labels.push(goalDeltaLabel(seconds, ' 秒'))
  return {
    ...(progress > 0 && goalProgressDelta(state, progress)),
    ...(seconds > 0 && goalTimeDelta(state, seconds, now)),
    ...(event.id && { recentGoalEventIds: [...recentIds.slice(-63), event.id] }),
    lastDeltaTick: now,
    lastDeltaText: labels.join(' / '),
  }
}
