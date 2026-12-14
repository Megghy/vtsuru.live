import { computed, ref, watch } from 'vue'
import type { Ref } from 'vue'

import { persistLoaded, usePersistedStorage } from '@/shared/storage/persist'

import { executeSingleRule } from './flowEngine'
import type { ExecuteActionHandlers } from './stepExecutor'
import type { AutoActionRule, RuntimeState } from './types'
import { TriggerType } from './types'

export function createScheduledActions({
  isLive,
  roomId,
  isTianXuanActive,
  globalPaused,
  activeProfileId,
  scheduledHandlers,
  autoActions,
  isActionsLoaded,
  runtimeState,
  enabledTriggerTypes,
  isTriggersLoaded,
  buildLiveVariables,
}: {
  isLive: Ref<boolean>
  roomId: Ref<number | undefined>
  isTianXuanActive: Ref<boolean>
  globalPaused: Ref<boolean>
  activeProfileId: Ref<string | null>
  scheduledHandlers: ExecuteActionHandlers
  isActionsLoaded: Ref<boolean>
  isTriggersLoaded: Ref<boolean>
  autoActions: Ref<AutoActionRule[]>
  runtimeState: Ref<RuntimeState>
  enabledTriggerTypes: Ref<Record<TriggerType, boolean>>
  buildLiveVariables: () => Record<string, unknown>
}) {
  const globalIntervalSeconds = usePersistedStorage<number>('autoAction.globalInterval', 300)
  const isIntervalLoaded = persistLoaded(globalIntervalSeconds)
  const globalSchedulingMode = usePersistedStorage<'random' | 'sequential'>('autoAction.globalMode', 'random')
  const isModeLoaded = persistLoaded(globalSchedulingMode)
  const lastGlobalActionIndex = usePersistedStorage<number>('autoAction.lastGlobalIndex', -1)
  const isIndexLoaded = persistLoaded(lastGlobalActionIndex)

  const globalTimer = ref<ReturnType<typeof setTimeout> | null>(null)

  function matchesProfile(rule: AutoActionRule): boolean {
    if (!activeProfileId.value) return true
    if (!rule.profileId) return true
    return rule.profileId === activeProfileId.value
  }

  function isScheduledRuleEligible(rule: AutoActionRule, requireGlobal: boolean): boolean {
    if (rule.triggerType !== TriggerType.SCHEDULED) return false
    if (!rule.enabled) return false
    if (!matchesProfile(rule)) return false
    if (Boolean(rule.triggerConfig.useGlobalTimer) !== requireGlobal) return false
    if (rule.policy.onlyDuringLive && !isLive.value) return false
    if (rule.policy.pauseInTianXuan && isTianXuanActive.value) return false
    return true
  }

  function handleGlobalTimerTick() {
    if (!roomId.value || !isActionsLoaded.value) return
    if (globalPaused.value) {
      rescheduleGlobalTimer()
      return
    }
    if (!enabledTriggerTypes.value?.[TriggerType.SCHEDULED]) return

    const eligible = autoActions.value.filter((rule) => isScheduledRuleEligible(rule, true))
    if (eligible.length > 0) {
      let ruleToRun: AutoActionRule | null = null
      if (globalSchedulingMode.value === 'random') {
        ruleToRun = eligible[Math.floor(Math.random() * eligible.length)]
      } else {
        lastGlobalActionIndex.value = (lastGlobalActionIndex.value + 1) % eligible.length
        ruleToRun = eligible[lastGlobalActionIndex.value]
      }

      if (ruleToRun) {
        void executeSingleRule(ruleToRun, {
          event: null,
          roomId: roomId.value,
          runtimeState: runtimeState.value,
          handlers: scheduledHandlers,
          extraVars: { live: buildLiveVariables() },
          skipUserFilters: true,
        })
      }
    }

    rescheduleGlobalTimer()
  }

  function rescheduleGlobalTimer() {
    const intervalMs = globalIntervalSeconds.value * 1000
    if (intervalMs > 0) {
      if (globalTimer.value) clearTimeout(globalTimer.value)
      globalTimer.value = setTimeout(handleGlobalTimerTick, intervalMs)
      runtimeState.value.globalTimerStartTime = Date.now()
    }
  }

  function startGlobalTimer() {
    if (globalTimer.value || !isActionsLoaded.value) return
    if (!enabledTriggerTypes.value?.[TriggerType.SCHEDULED]) return

    const needsGlobalTimer = autoActions.value.some(
      (rule) => rule.triggerType === TriggerType.SCHEDULED && rule.enabled && rule.triggerConfig.useGlobalTimer,
    )

    if (needsGlobalTimer && globalIntervalSeconds.value > 0) {
      rescheduleGlobalTimer()
    } else {
      stopGlobalTimer()
    }
  }

  function stopGlobalTimer() {
    if (globalTimer.value) {
      clearTimeout(globalTimer.value)
      globalTimer.value = null
      lastGlobalActionIndex.value = -1
      runtimeState.value.globalTimerStartTime = null
    }
  }

  function restartGlobalTimer() {
    stopGlobalTimer()
    if (isActionsLoaded.value) {
      startGlobalTimer()
    }
  }

  function stopIndividualTimer(actionId: string) {
    const timer = runtimeState.value.scheduledTimers[actionId]
    if (timer) {
      clearTimeout(timer)
      delete runtimeState.value.scheduledTimers[actionId]
      delete runtimeState.value.timerStartTimes[actionId]
    }
  }

  function startIndividualTimer(rule: AutoActionRule) {
    if (runtimeState.value.scheduledTimers[rule.id] || !rule.enabled || rule.triggerConfig.useGlobalTimer) return

    const intervalSeconds = rule.triggerConfig.intervalSeconds || 300
    if (intervalSeconds <= 0) return

    const timerFunc = () => {
      const currentRule = autoActions.value.find((a) => a.id === rule.id)
      if (!currentRule) {
        stopIndividualTimer(rule.id)
        return
      }

      if (!globalPaused.value && roomId.value && isScheduledRuleEligible(currentRule, false)) {
        void executeSingleRule(currentRule, {
          event: null,
          roomId: roomId.value,
          runtimeState: runtimeState.value,
          handlers: scheduledHandlers,
          extraVars: { live: buildLiveVariables() },
          skipUserFilters: true,
        })
      }

      if (currentRule.enabled && !currentRule.triggerConfig.useGlobalTimer) {
        const nextMs = (currentRule.triggerConfig.intervalSeconds || 300) * 1000
        runtimeState.value.scheduledTimers[rule.id] = setTimeout(timerFunc, nextMs)
        runtimeState.value.timerStartTimes[rule.id] = Date.now()
      } else {
        stopIndividualTimer(rule.id)
      }
    }

    runtimeState.value.scheduledTimers[rule.id] = setTimeout(timerFunc, intervalSeconds * 1000)
    runtimeState.value.timerStartTimes[rule.id] = Date.now()
  }

  function startIndividualScheduledActions() {
    if (!roomId.value || !autoActions.value) return
    if (!enabledTriggerTypes.value?.[TriggerType.SCHEDULED]) return

    for (const rule of autoActions.value) {
      if (rule.triggerType === TriggerType.SCHEDULED && rule.enabled && !rule.triggerConfig.useGlobalTimer) {
        startIndividualTimer(rule)
      }
    }
  }

  function stopAllIndividualScheduledActions() {
    for (const id of Object.keys(runtimeState.value.scheduledTimers)) {
      stopIndividualTimer(id)
    }
  }

  function syncScheduledTimers() {
    if (!isActionsLoaded.value || !isTriggersLoaded.value) return
    const scheduledEnabled = Boolean(enabledTriggerTypes.value?.[TriggerType.SCHEDULED])

    if (!scheduledEnabled) {
      stopGlobalTimer()
      stopAllIndividualScheduledActions()
      return
    }

    const scheduledRules = autoActions.value.filter((a) => a.triggerType === TriggerType.SCHEDULED)
    const validIndividualIds = new Set<string>()

    for (const rule of scheduledRules) {
      if (rule.enabled && !rule.triggerConfig.useGlobalTimer) {
        validIndividualIds.add(rule.id)
      }
    }

    for (const runningId of Object.keys(runtimeState.value.scheduledTimers)) {
      if (!validIndividualIds.has(runningId)) {
        stopIndividualTimer(runningId)
      }
    }

    for (const rule of scheduledRules) {
      if (validIndividualIds.has(rule.id) && !runtimeState.value.scheduledTimers[rule.id]) {
        startIndividualTimer(rule)
      }
    }

    const needsGlobal = scheduledRules.some((a) => a.enabled && a.triggerConfig.useGlobalTimer)
    if (needsGlobal) {
      startGlobalTimer()
    } else {
      stopGlobalTimer()
    }
  }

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
        if (prev && !item.useGlobal && item.enabled && prev.interval !== item.interval) {
          stopIndividualTimer(item.id)
        }
      }
      syncScheduledTimers()
    },
    { deep: true },
  )

  function getScheduledTimerInfo(
    actionId: string,
  ): { actionId: string; intervalMs: number; remainingMs: number } | null {
    const rule = autoActions.value.find((a) => a.id === actionId)
    if (!rule || rule.triggerType !== TriggerType.SCHEDULED || !rule.enabled) {
      return null
    }

    const usingGlobal = rule.triggerConfig.useGlobalTimer ?? false
    let intervalSeconds: number
    let isActive = false
    let startTime: number | null = null

    if (usingGlobal) {
      intervalSeconds = globalIntervalSeconds.value
      isActive = globalTimer.value !== null
      startTime = runtimeState.value.globalTimerStartTime
    } else {
      intervalSeconds = rule.triggerConfig.intervalSeconds || 300
      isActive = !!runtimeState.value.scheduledTimers[actionId]
      startTime = runtimeState.value.timerStartTimes[actionId] ?? null
    }

    if (!isActive || intervalSeconds <= 0 || startTime === null) {
      return null
    }

    const intervalMs = intervalSeconds * 1000
    const remainingMs = Math.max(0, startTime + intervalMs - Date.now())
    return { actionId, intervalMs, remainingMs }
  }

  const nextScheduledAction = computed<AutoActionRule | null>(() => {
    if (globalSchedulingMode.value !== 'sequential' || !autoActions.value) return null
    const eligible = autoActions.value.filter((rule) => isScheduledRuleEligible(rule, true))
    if (eligible.length === 0) return null
    const nextIndex = (lastGlobalActionIndex.value + 1) % eligible.length
    return eligible[nextIndex]
  })

  function setNextGlobalAction(actionId: string) {
    const targetRule = autoActions.value.find((a) => a.id === actionId)
    if (!targetRule || targetRule.triggerType !== TriggerType.SCHEDULED || !targetRule.triggerConfig.useGlobalTimer) {
      return
    }
    if (globalSchedulingMode.value !== 'sequential') return

    const eligible = autoActions.value.filter((rule) => isScheduledRuleEligible(rule, true))
    const targetIndex = eligible.findIndex((a) => a.id === actionId)
    if (targetIndex === -1) return

    lastGlobalActionIndex.value = (targetIndex - 1 + eligible.length) % eligible.length
    restartGlobalTimer()
  }

  function watchGlobalInterval() {
    watch(globalIntervalSeconds, (newInterval, oldInterval) => {
      if (newInterval !== oldInterval && newInterval > 0) {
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
