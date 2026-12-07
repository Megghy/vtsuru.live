import { computed, ref, watch } from 'vue'
import type { Ref } from 'vue'

import { persistLoaded, usePersistedStorage } from '@/shared/storage/persist'

import { executeActions } from './actionUtils'
import type { AutoActionItem, RuntimeState } from './types.js'
import { TriggerType } from './types.js'
export function createScheduledActions({
  isLive,
  roomId,
  isTianXuanActive,
  scheduledHandlers,
  autoActions,
  isActionsLoaded,
  runtimeState,
  enabledTriggerTypes,
  isTriggersLoaded,
}: {
  isLive: Ref<boolean>
  roomId: Ref<number | undefined>
  isTianXuanActive: Ref<boolean>
  scheduledHandlers: Parameters<typeof executeActions>[5]
  isActionsLoaded: Ref<boolean>
  isTriggersLoaded: Ref<boolean>
  autoActions: Ref<AutoActionItem[]>
  runtimeState: Ref<RuntimeState>
  enabledTriggerTypes: Ref<Record<TriggerType, boolean>>
}) {
  // 全局定时器设置
  const globalIntervalSeconds = usePersistedStorage<number>('autoAction.globalInterval', 300)
  const isIntervalLoaded = persistLoaded(globalIntervalSeconds)
  const globalSchedulingMode = usePersistedStorage<'random' | 'sequential'>('autoAction.globalMode', 'random')
  const isModeLoaded = persistLoaded(globalSchedulingMode)
  const lastGlobalActionIndex = usePersistedStorage<number>('autoAction.lastGlobalIndex', -1)
  const isIndexLoaded = persistLoaded(lastGlobalActionIndex)

  const globalTimer = ref<any | null>(null)

  /**
   * 全局定时器触发处理函数
   */
  function handleGlobalTimerTick() {
    if (!roomId.value || !isActionsLoaded.value) {
      console.warn('[AutoAction] 全局定时器触发跳过: 房间ID或操作项未就绪.')
      return
    }
    if (!enabledTriggerTypes.value || !enabledTriggerTypes.value[TriggerType.SCHEDULED]) {
      console.log('[AutoAction] 全局定时器触发跳过: 定时任务类型已禁用.')
      return
    }

    const eligibleActions = autoActions.value.filter(
      (action) =>
        action.triggerType === TriggerType.SCHEDULED &&
        action.enabled &&
        action.triggerConfig.useGlobalTimer &&
        (!action.triggerConfig.onlyDuringLive || isLive.value) &&
        (!action.triggerConfig.ignoreTianXuan || !isTianXuanActive.value),
    )

    if (eligibleActions.length > 0) {
      let actionToExecute: AutoActionItem | null = null
      if (globalSchedulingMode.value === 'random') {
        const randomIndex = Math.floor(Math.random() * eligibleActions.length)
        actionToExecute = eligibleActions[randomIndex]
      } else {
        lastGlobalActionIndex.value = (lastGlobalActionIndex.value + 1) % eligibleActions.length
        actionToExecute = eligibleActions[lastGlobalActionIndex.value]
      }

      if (actionToExecute) {
        executeActions(
          [actionToExecute],
          null,
          TriggerType.SCHEDULED,
          roomId.value,
          runtimeState.value,
          scheduledHandlers,
        )
      }
    } else {
      console.log('[AutoAction] 当前没有符合条件的全局定时任务可执行，跳过本次执行。')
    }

    const intervalMs = globalIntervalSeconds.value * 1000
    if (intervalMs > 0) {
      if (globalTimer.value) {
        clearTimeout(globalTimer.value)
      }
      globalTimer.value = setTimeout(handleGlobalTimerTick, intervalMs)
      runtimeState.value.globalTimerStartTime = Date.now()
    } else {
      console.warn('[AutoAction] 全局定时器间隔无效，无法安排下一次触发。')
    }
  }

  /**
   * 启动全局定时器
   */
  function startGlobalTimer() {
    if (globalTimer.value || !isActionsLoaded.value) return
    if (!enabledTriggerTypes.value || !enabledTriggerTypes.value[TriggerType.SCHEDULED]) return

    const needsGlobalTimer = autoActions.value.some(
      (action) => action.triggerType === TriggerType.SCHEDULED && action.triggerConfig.useGlobalTimer,
    )

    if (needsGlobalTimer && globalIntervalSeconds.value > 0) {
      const intervalMs = globalIntervalSeconds.value * 1000
      if (globalTimer.value) clearTimeout(globalTimer.value)
      globalTimer.value = setTimeout(handleGlobalTimerTick, intervalMs)
      runtimeState.value.globalTimerStartTime = Date.now()
    } else {
      stopGlobalTimer()
    }
  }

  /**
   * 停止全局定时器
   */
  function stopGlobalTimer() {
    if (globalTimer.value) {
      console.log('[AutoAction] 停止全局定时器.')
      clearTimeout(globalTimer.value)
      globalTimer.value = null
      lastGlobalActionIndex.value = -1
      runtimeState.value.globalTimerStartTime = null
    }
  }

  /**
   * 重启全局定时器
   */
  function restartGlobalTimer() {
    stopGlobalTimer()
    if (isActionsLoaded.value) {
      startGlobalTimer()
    }
  }

  /**
   * 停止指定的独立定时器
   */
  function stopIndividualTimer(actionId: string) {
    const timer = runtimeState.value.scheduledTimers[actionId]
    if (timer) {
      clearTimeout(timer)
      delete runtimeState.value.scheduledTimers[actionId]
      delete runtimeState.value.timerStartTimes[actionId]
    }
  }

  /**
   * 为指定的独立定时任务启动定时器
   */
  function startIndividualTimer(action: AutoActionItem) {
    if (runtimeState.value.scheduledTimers[action.id] || !action.enabled || action.triggerConfig.useGlobalTimer) return

    const intervalSeconds = action.triggerConfig.intervalSeconds || 300
    if (intervalSeconds <= 0) return

    const intervalMs = intervalSeconds * 1000

    const timerFunc = () => {
      const currentAction = autoActions.value.find((a) => a.id === action.id)
      if (!currentAction) {
        stopIndividualTimer(action.id)
        return
      }
      const shouldExecute =
        currentAction.enabled &&
        !currentAction.triggerConfig.useGlobalTimer &&
        (!currentAction.triggerConfig.onlyDuringLive || isLive.value) &&
        (!currentAction.triggerConfig.ignoreTianXuan || !isTianXuanActive.value)

      if (shouldExecute && roomId.value) {
        executeActions(
          [currentAction],
          null,
          TriggerType.SCHEDULED,
          roomId.value,
          runtimeState.value,
          scheduledHandlers,
          {
            useSequentialTemplate: currentAction.triggerConfig.schedulingMode === 'sequential',
          },
        )
      }

      if (currentAction.enabled && !currentAction.triggerConfig.useGlobalTimer) {
        const rescheduleIntervalMs = (currentAction.triggerConfig.intervalSeconds || 300) * 1000
        runtimeState.value.scheduledTimers[action.id] = setTimeout(timerFunc, rescheduleIntervalMs)
        runtimeState.value.timerStartTimes[action.id] = Date.now()
      } else {
        stopIndividualTimer(action.id)
      }
    }
    runtimeState.value.scheduledTimers[action.id] = setTimeout(timerFunc, intervalMs)
    runtimeState.value.timerStartTimes[action.id] = Date.now()
  }

  /**
   * 启动所有已启用的独立定时任务
   */
  function startIndividualScheduledActions() {
    if (!roomId.value || !autoActions.value) return
    if (!enabledTriggerTypes.value[TriggerType.SCHEDULED]) return

    const individualActions = autoActions.value.filter(
      (action) =>
        action.triggerType === TriggerType.SCHEDULED && action.enabled && !action.triggerConfig.useGlobalTimer,
    )
    individualActions.forEach((action) => startIndividualTimer(action))
  }

  /**
   * 停止所有独立定时任务的定时器
   */
  function stopAllIndividualScheduledActions() {
    console.log('[AutoAction] 停止所有独立定时器.')
    Object.keys(runtimeState.value.scheduledTimers).forEach(stopIndividualTimer)
  }

  function syncScheduledTimers() {
    if (!isActionsLoaded.value || !isTriggersLoaded.value) return
    const scheduledEnabled = Boolean(enabledTriggerTypes.value?.[TriggerType.SCHEDULED])

    if (!scheduledEnabled) {
      stopGlobalTimer()
      stopAllIndividualScheduledActions()
      return
    }

    const scheduledActions = autoActions.value.filter((a) => a.triggerType === TriggerType.SCHEDULED)
    const validIndividualIds = new Set<string>()

    for (const action of scheduledActions) {
      if (action.enabled && !action.triggerConfig.useGlobalTimer) {
        validIndividualIds.add(action.id)
      }
    }

    // 停掉已删除、已禁用或改用全局定时的独立定时器
    for (const runningId of Object.keys(runtimeState.value.scheduledTimers)) {
      if (!validIndividualIds.has(runningId)) {
        stopIndividualTimer(runningId)
      }
    }

    // 启动未运行的独立定时器
    for (const action of scheduledActions) {
      if (validIndividualIds.has(action.id) && !runtimeState.value.scheduledTimers[action.id]) {
        startIndividualTimer(action)
      }
    }

    // 同步全局定时器启停
    const needsGlobal = scheduledActions.some((a) => a.enabled && a.triggerConfig.useGlobalTimer)
    if (needsGlobal) {
      startGlobalTimer()
    } else {
      stopGlobalTimer()
    }
  }

  // 自动监听定时规则的关键配置变化，避免编辑器直接修改字段后与运行中定时器失步
  const scheduledConfigSnapshot = computed(() =>
    autoActions.value
      .filter((a) => a.triggerType === TriggerType.SCHEDULED)
      .map((a) => ({
        id: a.id,
        enabled: a.enabled,
        useGlobal: Boolean(a.triggerConfig?.useGlobalTimer),
        interval: a.triggerConfig?.intervalSeconds || 300,
      })),
  )

  watch(
    scheduledConfigSnapshot,
    (nextList, prevList) => {
      if (!isActionsLoaded.value || !isTriggersLoaded.value) return
      const prevMap = new Map((prevList ?? []).map((item) => [item.id, item]))
      for (const item of nextList) {
        const prev = prevMap.get(item.id)
        // 独立定时器间隔变化时重启对应定时器
        if (prev && !item.useGlobal && item.enabled && prev.interval !== item.interval) {
          stopIndividualTimer(item.id)
        }
      }
      syncScheduledTimers()
    },
    { deep: true },
  )

  /**
   * 获取定时任务的计时器信息
   */
  function getScheduledTimerInfo(
    actionId: string,
  ): { actionId: string; intervalMs: number; remainingMs: number } | null {
    const action = autoActions.value.find((a) => a.id === actionId)
    if (!action || action.triggerType !== TriggerType.SCHEDULED || !action.enabled) {
      return null
    }

    const usingGlobal = action.triggerConfig.useGlobalTimer ?? false
    let intervalSeconds: number
    let isActive = false
    let startTime: number | null = null

    if (usingGlobal) {
      intervalSeconds = globalIntervalSeconds.value
      isActive = globalTimer.value !== null
      startTime = runtimeState.value.globalTimerStartTime
    } else {
      intervalSeconds = action.triggerConfig.intervalSeconds || 300
      isActive = !!runtimeState.value.scheduledTimers[actionId]
      startTime = runtimeState.value.timerStartTimes[actionId] ?? null
    }

    if (!isActive || intervalSeconds <= 0 || startTime === null) {
      return null
    }

    const intervalMs = intervalSeconds * 1000
    const now = Date.now()
    const remainingMs = Math.max(0, startTime + intervalMs - now)

    return {
      actionId,
      intervalMs,
      remainingMs,
    }
  }

  /**
   * 获取下一个将在全局顺序模式下执行的操作
   */
  const nextScheduledAction = computed<AutoActionItem | null>(() => {
    if (globalSchedulingMode.value !== 'sequential' || !autoActions.value) {
      return null
    }

    const eligibleActions = autoActions.value.filter(
      (action) =>
        action.triggerType === TriggerType.SCHEDULED &&
        action.enabled &&
        action.triggerConfig.useGlobalTimer &&
        (!action.triggerConfig.onlyDuringLive || isLive.value) &&
        (!action.triggerConfig.ignoreTianXuan || !isTianXuanActive.value),
    )

    if (eligibleActions.length === 0) {
      return null
    }

    const nextIndex = (lastGlobalActionIndex.value + 1) % eligibleActions.length
    return eligibleActions[nextIndex]
  })

  /**
   * 手动设置下一个在全局顺序模式下执行的操作
   */
  function setNextGlobalAction(actionId: string) {
    const targetAction = autoActions.value.find((a) => a.id === actionId)
    if (
      !targetAction ||
      targetAction.triggerType !== TriggerType.SCHEDULED ||
      !targetAction.triggerConfig.useGlobalTimer
    ) {
      console.warn(
        `[AutoAction] setNextGlobalAction: 无法设置 ID 为 ${actionId} 的操作为下一个全局操作 (不存在、类型错误或未使用全局定时器)`,
      )
      return
    }
    if (globalSchedulingMode.value !== 'sequential') {
      console.warn(
        `[AutoAction] setNextGlobalAction: 只有在顺序模式下才能手动指定下一个操作。当前模式: ${globalSchedulingMode.value}`,
      )
      return
    }

    const eligibleActions = autoActions.value.filter(
      (action) =>
        action.triggerType === TriggerType.SCHEDULED &&
        action.enabled &&
        action.triggerConfig.useGlobalTimer &&
        (!action.triggerConfig.onlyDuringLive || isLive.value) &&
        (!action.triggerConfig.ignoreTianXuan || !isTianXuanActive.value),
    )

    const targetIndex = eligibleActions.findIndex((a) => a.id === actionId)

    if (targetIndex === -1) {
      console.warn(`[AutoAction] setNextGlobalAction: 指定的操作 ID ${actionId} 当前不符合执行条件，无法设置为下一个。`)
      return
    }

    lastGlobalActionIndex.value = (targetIndex - 1 + eligibleActions.length) % eligibleActions.length
    restartGlobalTimer()
  }

  function watchGlobalInterval() {
    watch(globalIntervalSeconds, (newInterval, oldInterval) => {
      if (newInterval !== oldInterval && newInterval > 0) {
        console.log('[AutoAction] 全局间隔已更改, 重启全局定时器.')
        restartGlobalTimer()
      }
    })
  }

  return {
    globalIntervalSeconds,
    isIntervalLoaded,
    globalSchedulingMode,
    isModeLoaded,
    lastGlobalActionIndex,
    isIndexLoaded,
    startGlobalTimer,
    stopGlobalTimer,
    restartGlobalTimer,
    stopIndividualTimer,
    startIndividualTimer,
    startIndividualScheduledActions,
    stopAllIndividualScheduledActions,
    syncScheduledTimers,
    getScheduledTimerInfo,
    nextScheduledAction,
    setNextGlobalAction,
    watchGlobalInterval,
  }
}
