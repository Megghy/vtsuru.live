import { useAccount } from '@/api/account'
import { getObsSyncState, ObsSyncConflict, updateObsSyncState } from '@/api/obs-store'
import { DEFAULT_CHECKLIST_STATE, type ChecklistAction, type ChecklistState } from '@/apps/obs-store/components/checklist/types'
import { DEFAULT_CLOCK_STATE, type ClockAction, type ClockState } from '@/apps/obs-store/components/clock/types'
import { DEFAULT_COUNTER_STATE, type CounterAction, type CounterState } from '@/apps/obs-store/components/counter/types'
import { DEFAULT_GOAL_STATE, type GoalAction, type GoalState } from '@/apps/obs-store/components/goal/types'
import { DEFAULT_WHEEL_STATE, type WheelAction, type WheelSpinRecord, type WheelState } from '@/apps/obs-store/components/wheel/types'
import { computeSpinTargetAngle, pickWeightedIndex } from '@/apps/obs-store/components/wheel/wheelPhysics'
import type { AlertBoxAction, AlertEventKind } from '@/apps/obs-store/components/alert-box/types'
import type { EmoteHypeAction } from '@/apps/obs-store/components/emote-hype/types'
import type { TypingCatAction } from '@/apps/obs-store/components/typing-cat/types'
import { isObsSyncChannel, resolveObsSyncChannel } from '@/apps/obs-store/sync'
import { getRealtimeBus } from '@/shared/realtime'

export type SupportedObsWidgetComponent =
  | 'counter'
  | 'clock'
  | 'goal'
  | 'wheel'
  | 'checklist'
  | 'typing-cat'
  | 'emote-hype'
  | 'alert-box'

export type ObsWidgetActionId =
  // counter
  | 'counter:increment'
  | 'counter:decrement'
  | 'counter:set'
  | 'counter:reset'
  // clock
  | 'clock:start'
  | 'clock:pause'
  | 'clock:toggle'
  | 'clock:reset'
  | 'clock:add_time'
  // goal
  | 'goal:add_progress'
  | 'goal:add_time'
  | 'goal:reset'
  // wheel
  | 'wheel:spin'
  | 'wheel:reset_rotation'
  // checklist
  | 'checklist:advance_next'
  | 'checklist:reset_all'
  // typing-cat
  | 'typing-cat:pet'
  | 'typing-cat:spin'
  | 'typing-cat:sleep'
  | 'typing-cat:wake'
  | 'typing-cat:stretch'
  | 'typing-cat:yawn'
  | 'typing-cat:lick'
  | 'typing-cat:pounce'
  | 'typing-cat:loaf'
  | 'typing-cat:burst'
  // emote-hype
  | 'emote-hype:hype_add'
  | 'emote-hype:trigger_fever'
  | 'emote-hype:reset_hype'
  // alert-box
  | 'alert-box:trigger_alert'
  | 'alert-box:clear_queue'

export interface ObsWidgetActionPayload {
  componentId: SupportedObsWidgetComponent
  channelId?: string
  actionId: ObsWidgetActionId
  /** 数值参数：计数增减/设定值、目标进度增量、倒计时/耐久加减秒数、热度增量 */
  amount?: number
  /** 文本参数：目标飘字提示、播报事件主内容/商品名 */
  label?: string
  /** 播报弹窗事件类型 */
  alertKind?: AlertEventKind
  /** 播报弹窗用户名 */
  alertUser?: string
  /** 播报弹窗附言/补充说明 */
  alertExtra?: string
}

export interface ObsWidgetActionOption {
  id: ObsWidgetActionId
  componentId: SupportedObsWidgetComponent
  label: string
  shortLabel: string
  needsAmount?: { label: string; defaultValue: number; min?: number; max?: number; unit?: string }
  needsLabel?: { label: string; placeholder: string }
  needsAlertFields?: boolean
}

export interface ObsWidgetComponentMeta {
  id: SupportedObsWidgetComponent
  label: string
  actions: ObsWidgetActionOption[]
}

export const OBS_WIDGET_ACTION_CATALOG: ObsWidgetComponentMeta[] = [
  {
    id: 'counter',
    label: '挑战计数器',
    actions: [
      {
        id: 'counter:increment',
        componentId: 'counter',
        label: '计数 +N',
        shortLabel: '计数 +N',
        needsAmount: { label: '增加数量', defaultValue: 1, min: 1, max: 9999 },
      },
      {
        id: 'counter:decrement',
        componentId: 'counter',
        label: '计数 -N',
        shortLabel: '计数 -N',
        needsAmount: { label: '减少数量', defaultValue: 1, min: 1, max: 9999 },
      },
      {
        id: 'counter:set',
        componentId: 'counter',
        label: '设定计数为指定值',
        shortLabel: '设定计数',
        needsAmount: { label: '目标数值', defaultValue: 0, min: 0, max: 999999 },
      },
      { id: 'counter:reset', componentId: 'counter', label: '计数归零', shortLabel: '计数归零' },
    ],
  },
  {
    id: 'wheel',
    label: '直播大转盘',
    actions: [
      { id: 'wheel:spin', componentId: 'wheel', label: '触发转盘抽取', shortLabel: '转盘抽取' },
      { id: 'wheel:reset_rotation', componentId: 'wheel', label: '复位转盘角度', shortLabel: '复位转盘' },
    ],
  },
  {
    id: 'clock',
    label: '时钟与倒计时',
    actions: [
      { id: 'clock:toggle', componentId: 'clock', label: '启动 / 暂停计时', shortLabel: '启停计时' },
      { id: 'clock:start', componentId: 'clock', label: '启动计时', shortLabel: '启动计时' },
      { id: 'clock:pause', componentId: 'clock', label: '暂停计时', shortLabel: '暂停计时' },
      { id: 'clock:reset', componentId: 'clock', label: '重置计时', shortLabel: '重置计时' },
      {
        id: 'clock:add_time',
        componentId: 'clock',
        label: '增减倒计时秒数',
        shortLabel: '加减秒数',
        needsAmount: { label: '增减秒数（可填负数）', defaultValue: 60, min: -86400, max: 86400, unit: '秒' },
      },
    ],
  },
  {
    id: 'goal',
    label: '目标进度与耐久加钟',
    actions: [
      {
        id: 'goal:add_progress',
        componentId: 'goal',
        label: '增减目标进度',
        shortLabel: '增减进度',
        needsAmount: { label: '变化数值（可填负数）', defaultValue: 1, min: -999999, max: 999999 },
        needsLabel: { label: '飘字文案（可选）', placeholder: '如：{{user.name}} +1' },
      },
      {
        id: 'goal:add_time',
        componentId: 'goal',
        label: '增减耐久加钟秒数',
        shortLabel: '耐久加钟',
        needsAmount: { label: '变化秒数（可填负数）', defaultValue: 60, min: -86400, max: 86400, unit: '秒' },
        needsLabel: { label: '飘字文案（可选）', placeholder: '如：+60s {{user.name}}' },
      },
      { id: 'goal:reset', componentId: 'goal', label: '重置当前进度', shortLabel: '重置进度' },
    ],
  },
  {
    id: 'checklist',
    label: '话题待办清单',
    actions: [
      { id: 'checklist:advance_next', componentId: 'checklist', label: '完成当前并推进下一项', shortLabel: '推进待办' },
      { id: 'checklist:reset_all', componentId: 'checklist', label: '全部重置为待办', shortLabel: '重置待办' },
    ],
  },
  {
    id: 'typing-cat',
    label: '小猫打字',
    actions: [
      { id: 'typing-cat:pet', componentId: 'typing-cat', label: '摸头互动', shortLabel: '摸小猫' },
      { id: 'typing-cat:spin', componentId: 'typing-cat', label: '转圈互动', shortLabel: '小猫转圈' },
      { id: 'typing-cat:burst', componentId: 'typing-cat', label: '撒花爆发', shortLabel: '小猫撒花' },
      { id: 'typing-cat:pounce', componentId: 'typing-cat', label: '扑击动作', shortLabel: '小猫扑击' },
      { id: 'typing-cat:stretch', componentId: 'typing-cat', label: '伸懒腰', shortLabel: '伸懒腰' },
      { id: 'typing-cat:yawn', componentId: 'typing-cat', label: '打哈欠', shortLabel: '打哈欠' },
      { id: 'typing-cat:lick', componentId: 'typing-cat', label: '舔毛', shortLabel: '舔毛' },
      { id: 'typing-cat:loaf', componentId: 'typing-cat', label: '揣手手', shortLabel: '揣手' },
      { id: 'typing-cat:sleep', componentId: 'typing-cat', label: '切换睡觉', shortLabel: '小猫睡觉' },
      { id: 'typing-cat:wake', componentId: 'typing-cat', label: '唤醒小猫', shortLabel: '唤醒小猫' },
    ],
  },
  {
    id: 'emote-hype',
    label: '氛围热度槽',
    actions: [
      {
        id: 'emote-hype:hype_add',
        componentId: 'emote-hype',
        label: '增加热度值',
        shortLabel: '增加热度',
        needsAmount: { label: '增加热度', defaultValue: 15, min: 1, max: 100 },
      },
      { id: 'emote-hype:trigger_fever', componentId: 'emote-hype', label: '直接触发 FEVER', shortLabel: '触发 FEVER' },
      { id: 'emote-hype:reset_hype', componentId: 'emote-hype', label: '重置热度槽', shortLabel: '重置热度' },
    ],
  },
  {
    id: 'alert-box',
    label: '事件播报弹窗',
    actions: [
      {
        id: 'alert-box:trigger_alert',
        componentId: 'alert-box',
        label: '发送播报弹窗',
        shortLabel: '发送播报',
        needsAlertFields: true,
      },
      { id: 'alert-box:clear_queue', componentId: 'alert-box', label: '清空播报队列', shortLabel: '清空播报' },
    ],
  },
]

const ACTION_LOOKUP = new Map<ObsWidgetActionId, ObsWidgetActionOption>(
  OBS_WIDGET_ACTION_CATALOG.flatMap((c) => c.actions.map((a) => [a.id, a] as const)),
)

export function getObsWidgetComponentMeta(componentId?: string): ObsWidgetComponentMeta | undefined {
  return OBS_WIDGET_ACTION_CATALOG.find((c) => c.id === componentId)
}

export function getObsWidgetActionOption(actionId?: string): ObsWidgetActionOption | undefined {
  if (!actionId) return undefined
  return ACTION_LOOKUP.get(actionId as ObsWidgetActionId)
}

export function formatObsWidgetActionSummary(payload: Partial<ObsWidgetActionPayload>): string {
  const action = getObsWidgetActionOption(payload.actionId)
  const comp = getObsWidgetComponentMeta(payload.componentId ?? action?.componentId)
  if (!comp || !action) return '未配置 OBS 组件动作'
  const ch = payload.channelId && payload.channelId !== 'default' ? ` [${payload.channelId}]` : ''
  const val = action.needsAmount ? ` (${payload.amount ?? action.needsAmount.defaultValue}${action.needsAmount.unit ?? ''})` : ''
  return `${comp.label}${ch} · ${action.label}${val}`
}

/**
 * 将组件动作压缩编码为单字符串（供全局热键与快捷板 targetId 复用）
 * 格式: `${actionId}@${channelId}` 或带数值 `${actionId}@${channelId}#${amount}`
 */
export function encodeObsWidgetTarget(actionId: ObsWidgetActionId, channelId = 'default', amount?: number): string {
  const ch = resolveObsSyncChannel(channelId)
  return amount !== undefined && Number.isFinite(amount) ? `${actionId}@${ch}#${amount}` : `${actionId}@${ch}`
}

export function decodeObsWidgetTarget(raw?: string): ObsWidgetActionPayload | null {
  if (!raw?.trim()) return null
  const [left, amountPart] = raw.trim().split('#')
  const [actionIdRaw, channelRaw] = left.split('@')
  const meta = getObsWidgetActionOption(actionIdRaw)
  if (!meta) return null
  const parsedAmount = amountPart !== undefined && amountPart !== '' ? Number(amountPart) : undefined
  return {
    componentId: meta.componentId,
    actionId: meta.id,
    channelId: resolveObsSyncChannel(channelRaw),
    amount: parsedAmount !== undefined && Number.isFinite(parsedAmount) ? parsedAmount : meta.needsAmount?.defaultValue,
  }
}

export interface ObsWidgetActionResult {
  summary: string
  detail?: Record<string, unknown>
}

async function broadcastObsAction(userId: number, componentId: string, channelId: string, action: unknown) {
  const topic = `obs-store:state:${userId}:${componentId}:${channelId}`
  try {
    await getRealtimeBus().publish(topic, 'Action', action)
  } catch (error) {
    console.warn(`[obsWidgetActions] SignalR 广播 ${topic} 失败`, error)
  }
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      const bc = new BroadcastChannel(`vtsuru:obs:${userId}:${componentId}:${channelId}`)
      bc.postMessage({ type: 'ACTION', action })
      bc.close()
    } catch {
      // ignore local channel errors
    }
  }
}

async function mutateObsStateWithRetry<TState extends Record<string, any>>(
  userId: number,
  componentId: SupportedObsWidgetComponent,
  channelId: string,
  defaultState: TState,
  mutator: (current: TState) => { patch: Partial<TState>; action?: unknown; summary: string; detail?: Record<string, unknown> },
): Promise<ObsWidgetActionResult> {
  const maxAttempts = 3
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const snapshot = await getObsSyncState(componentId, channelId, '', userId)
    let parsed: Partial<TState> = {}
    if (snapshot.data) {
      let rawParsed: unknown
      try {
        rawParsed = JSON.parse(snapshot.data)
      } catch {
        throw new Error('OBS 组件云端配置已损坏，已中止写入以防覆盖原数据')
      }
      if (!rawParsed || typeof rawParsed !== 'object' || Array.isArray(rawParsed)) {
        throw new Error('OBS 组件云端配置格式异常，已中止写入以防覆盖原数据')
      }
      parsed = rawParsed as Partial<TState>
    }
    const current: TState = { ...structuredClone(defaultState), ...parsed }
    const { patch, action, summary, detail } = mutator(current)
    const nextState: TState = { ...current, ...patch }

    try {
      await updateObsSyncState(componentId, channelId, JSON.stringify(nextState), snapshot.hash || '')
      if (typeof BroadcastChannel !== 'undefined') {
        try {
          const bc = new BroadcastChannel(`vtsuru:obs:${userId}:${componentId}:${channelId}`)
          bc.postMessage({ type: 'STATE_UPDATE', state: nextState })
          bc.close()
        } catch {
          // ignore
        }
      }
      if (action !== undefined) {
        await broadcastObsAction(userId, componentId, channelId, action)
      }
      return { summary, detail }
    } catch (error) {
      if (error instanceof ObsSyncConflict && attempt < maxAttempts - 1) {
        continue
      }
      throw error
    }
  }
  throw new Error('OBS 组件状态并发冲突，请重试')
}

export async function executeObsWidgetAction(
  payload: ObsWidgetActionPayload,
  overrideUserId?: number,
): Promise<ObsWidgetActionResult> {
  const account = useAccount()
  const userId = overrideUserId ?? account.value.id
  if (!userId) throw new Error('尚未登录 VTsuru 账号，无法操作 OBS 组件')

  const meta = getObsWidgetActionOption(payload.actionId)
  if (!meta) throw new Error(`不支持的 OBS 组件动作: ${payload.actionId}`)

  const channelId = resolveObsSyncChannel(payload.channelId)
  if (!isObsSyncChannel(channelId)) throw new Error('OBS 组件实例标识格式无效')

  const num = (fallback: number) =>
    payload.amount !== undefined && Number.isFinite(Number(payload.amount)) ? Number(payload.amount) : fallback

  switch (meta.id) {
    case 'counter:increment': {
      const amount = Math.max(1, Math.round(num(1)))
      return mutateObsStateWithRetry<CounterState>(userId, 'counter', channelId, DEFAULT_COUNTER_STATE, (state) => {
        const nextCount = (Number(state.count) || 0) + amount
        const action: CounterAction = { type: 'INCREMENT', amount }
        return { patch: { count: nextCount }, action, summary: `计数器 +${amount} → ${nextCount}`, detail: { count: nextCount } }
      })
    }

    case 'counter:decrement': {
      const amount = Math.max(1, Math.round(num(1)))
      return mutateObsStateWithRetry<CounterState>(userId, 'counter', channelId, DEFAULT_COUNTER_STATE, (state) => {
        const nextCount = Math.max(0, (Number(state.count) || 0) - amount)
        const action: CounterAction = { type: 'DECREMENT', amount }
        return { patch: { count: nextCount }, action, summary: `计数器 -${amount} → ${nextCount}`, detail: { count: nextCount } }
      })
    }

    case 'counter:set': {
      const target = Math.max(0, Math.round(num(0)))
      return mutateObsStateWithRetry<CounterState>(userId, 'counter', channelId, DEFAULT_COUNTER_STATE, (state) => {
        const delta = target - (Number(state.count) || 0)
        const action: CounterAction = delta >= 0 ? { type: 'INCREMENT', amount: delta } : { type: 'DECREMENT', amount: -delta }
        return { patch: { count: target }, action, summary: `计数器设为 ${target}`, detail: { count: target } }
      })
    }

    case 'counter:reset': {
      return mutateObsStateWithRetry<CounterState>(userId, 'counter', channelId, DEFAULT_COUNTER_STATE, () => {
        const action: CounterAction = { type: 'RESET' }
        return { patch: { count: 0 }, action, summary: '计数器已归零', detail: { count: 0 } }
      })
    }

    case 'clock:start':
    case 'clock:pause':
    case 'clock:toggle': {
      return mutateObsStateWithRetry<ClockState>(userId, 'clock', channelId, DEFAULT_CLOCK_STATE, (state) => {
        const now = Date.now()
        const shouldStart = meta.id === 'clock:start' || (meta.id === 'clock:toggle' && !state.timerRunning)
        if (shouldStart) {
          if (state.timerRunning) {
            return { patch: {}, summary: '计时器已在运行' }
          }
          const action: ClockAction = { type: 'START_TIMER', timestamp: now }
          return {
            patch: { timerRunning: true, timerStartTime: now },
            action,
            summary: '计时器已启动',
          }
        }
        const elapsed = state.timerElapsed + (state.timerRunning && state.timerStartTime > 0 ? now - state.timerStartTime : 0)
        const action: ClockAction = { type: 'PAUSE_TIMER', elapsed }
        return {
          patch: { timerRunning: false, timerStartTime: 0, timerElapsed: elapsed },
          action,
          summary: '计时器已暂停',
        }
      })
    }

    case 'clock:reset': {
      return mutateObsStateWithRetry<ClockState>(userId, 'clock', channelId, DEFAULT_CLOCK_STATE, () => {
        const action: ClockAction = { type: 'RESET_TIMER' }
        return {
          patch: { timerRunning: false, timerStartTime: 0, timerElapsed: 0 },
          action,
          summary: '计时器已重置',
        }
      })
    }

    case 'clock:add_time': {
      const seconds = Math.round(num(60))
      return mutateObsStateWithRetry<ClockState>(userId, 'clock', channelId, DEFAULT_CLOCK_STATE, (state) => {
        const nextDuration = Math.max(0, (Number(state.countdownDuration) || 0) + seconds)
        const action: ClockAction = { type: 'QUICK_ADD_TIME', seconds }
        return {
          patch: { countdownDuration: nextDuration },
          action,
          summary: `倒计时 ${seconds >= 0 ? '+' : ''}${seconds}s → ${nextDuration}s`,
          detail: { countdownDuration: nextDuration },
        }
      })
    }

    case 'goal:add_progress': {
      const amount = num(1)
      const label = payload.label?.trim() || `${amount >= 0 ? '+' : ''}${amount}`
      return mutateObsStateWithRetry<GoalState>(userId, 'goal', channelId, DEFAULT_GOAL_STATE, (state) => {
        const nextCurrent = Math.max(0, Number(((Number(state.current) || 0) + amount).toFixed(2)))
        const action: GoalAction = { type: 'DELTA_PROGRESS', amount, label }
        return {
          patch: {
            current: nextCurrent,
            lastDeltaTick: Date.now(),
            lastDeltaText: label,
          },
          action,
          summary: `目标进度 ${amount >= 0 ? '+' : ''}${amount} → ${nextCurrent}/${state.target}`,
          detail: { current: nextCurrent },
        }
      })
    }

    case 'goal:add_time': {
      const seconds = Math.round(num(60))
      const label = payload.label?.trim() || `${seconds >= 0 ? '+' : ''}${seconds}s`
      return mutateObsStateWithRetry<GoalState>(userId, 'goal', channelId, DEFAULT_GOAL_STATE, (state) => {
        const now = Date.now()
        const deltaMs = seconds * 1000
        const patch: Partial<GoalState> = {
          lastDeltaTick: now,
          lastDeltaText: label,
        }
        if (state.countdownPaused) {
          patch.pausedRemainingMs = Math.max(0, (Number(state.pausedRemainingMs) || 0) + deltaMs)
        } else {
          const baseEnd = Math.max(now, Number(state.countdownEndAt) || now)
          patch.countdownEndAt = Math.max(now, baseEnd + deltaMs)
        }
        const action: GoalAction = { type: 'DELTA_TIME', seconds, label }
        return {
          patch,
          action,
          summary: `耐久加钟 ${seconds >= 0 ? '+' : ''}${seconds}s`,
        }
      })
    }

    case 'goal:reset': {
      return mutateObsStateWithRetry<GoalState>(userId, 'goal', channelId, DEFAULT_GOAL_STATE, () => {
        const action: GoalAction = { type: 'RESET' }
        return {
          patch: { current: 0, lastDeltaTick: Date.now(), lastDeltaText: '已重置' },
          action,
          summary: '目标进度已重置',
        }
      })
    }

    case 'wheel:spin': {
      return mutateObsStateWithRetry<WheelState>(userId, 'wheel', channelId, DEFAULT_WHEEL_STATE, (state) => {
        const segments = Array.isArray(state.segments) ? state.segments : []
        if (segments.length === 0) throw new Error('大转盘暂无可抽取的选项')
        const targetIndex = pickWeightedIndex(segments)
        const currentAngle = state.lastSpin?.targetAngleDeg ?? 0
        const targetAngleDeg = computeSpinTargetAngle(
          currentAngle,
          segments,
          targetIndex,
          state.proportionalAngles,
          6,
          0.2 + Math.random() * 0.6,
        )
        const spin: WheelSpinRecord = {
          spinId: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          targetIndex,
          winnerLabel: segments[targetIndex]?.label ?? '',
          targetAngleDeg,
          durationMs: state.durationMs || 4500,
          startedAt: Date.now(),
        }
        const action: WheelAction = { type: 'SPIN', spin }
        return {
          patch: { lastSpin: spin },
          action,
          summary: `大转盘抽取：${spin.winnerLabel}`,
          detail: { winnerLabel: spin.winnerLabel, targetIndex },
        }
      })
    }

    case 'wheel:reset_rotation': {
      return mutateObsStateWithRetry<WheelState>(userId, 'wheel', channelId, DEFAULT_WHEEL_STATE, () => {
        const action: WheelAction = { type: 'RESET_ROTATION' }
        return {
          patch: { lastSpin: null },
          action,
          summary: '大转盘角度已复位',
        }
      })
    }

    case 'checklist:advance_next': {
      return mutateObsStateWithRetry<ChecklistState>(userId, 'checklist', channelId, DEFAULT_CHECKLIST_STATE, (state) => {
        const items = (state.items ?? []).map((item) => ({ ...item }))
        const activeIdx = items.findIndex((i) => i.status === 'active')
        let action: ChecklistAction | undefined
        if (activeIdx !== -1) {
          items[activeIdx].status = 'done'
          action = { type: 'STATUS_CHANGED', id: items[activeIdx].id, status: 'done' }
        }
        const nextPendingIdx = items.findIndex((i) => i.status === 'pending')
        if (nextPendingIdx !== -1) {
          items[nextPendingIdx].status = 'active'
          action = { type: 'STATUS_CHANGED', id: items[nextPendingIdx].id, status: 'active' }
          return {
            patch: { items },
            action,
            summary: `待办推进至：${items[nextPendingIdx].text}`,
          }
        }
        return {
          patch: { items },
          action,
          summary: activeIdx !== -1 ? '已完成最后一项待办' : '所有待办项均已完成',
        }
      })
    }

    case 'checklist:reset_all': {
      return mutateObsStateWithRetry<ChecklistState>(userId, 'checklist', channelId, DEFAULT_CHECKLIST_STATE, (state) => {
        const items = (state.items ?? []).map((item) => ({ ...item, status: 'pending' as const }))
        const action: ChecklistAction = { type: 'RESET_ALL' }
        return { patch: { items }, action, summary: '已重置全部待办项' }
      })
    }

    case 'typing-cat:pet':
    case 'typing-cat:spin':
    case 'typing-cat:sleep':
    case 'typing-cat:wake':
    case 'typing-cat:stretch':
    case 'typing-cat:yawn':
    case 'typing-cat:lick':
    case 'typing-cat:pounce':
    case 'typing-cat:loaf':
    case 'typing-cat:burst': {
      const catActionType = meta.id.slice('typing-cat:'.length).toUpperCase() as TypingCatAction['type']
      await broadcastObsAction(userId, 'typing-cat', channelId, { type: catActionType })
      return { summary: `小猫打字 · ${meta.label}` }
    }

    case 'emote-hype:hype_add': {
      const delta = Math.max(1, Math.min(100, num(15)))
      const action: EmoteHypeAction = { type: 'HYPE_ADD', delta }
      await broadcastObsAction(userId, 'emote-hype', channelId, action)
      return { summary: `氛围热度槽 +${delta}` }
    }

    case 'emote-hype:trigger_fever': {
      const action: EmoteHypeAction = { type: 'TRIGGER_FEVER' }
      await broadcastObsAction(userId, 'emote-hype', channelId, action)
      return { summary: '氛围热度槽已触发 FEVER' }
    }

    case 'emote-hype:reset_hype': {
      const action: EmoteHypeAction = { type: 'RESET_HYPE' }
      await broadcastObsAction(userId, 'emote-hype', channelId, action)
      return { summary: '氛围热度槽已重置' }
    }

    case 'alert-box:trigger_alert': {
      const kind: AlertEventKind = payload.alertKind || 'gift'
      const user = payload.alertUser?.trim() || '系统通知'
      const item = payload.label?.trim() || '互动事件'
      const extra = payload.alertExtra?.trim() || ''
      const action: AlertBoxAction = {
        type: 'TRIGGER_ALERT',
        payload: {
          id: `auto-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          kind,
          user,
          item,
          count: 1,
          price: 0,
          extra,
          timestamp: Date.now(),
        },
      }
      await broadcastObsAction(userId, 'alert-box', channelId, action)
      return { summary: `播报弹窗：${user} · ${item}` }
    }

    case 'alert-box:clear_queue': {
      const action: AlertBoxAction = { type: 'CLEAR_QUEUE' }
      await broadcastObsAction(userId, 'alert-box', channelId, action)
      return { summary: '已清空播报弹窗队列' }
    }
  }
}
