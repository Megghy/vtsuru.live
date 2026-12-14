import { acceptHMRUpdate, defineStore } from 'pinia'
import { computed, onScopeDispose, ref, watch } from 'vue'

import { useAccount } from '@/api/account.js'
import type { EventModel } from '@/api/client-types'
import { useDanmakuClient } from '@/domains/danmaku/useDanmakuClient'
import { useRealtimeTopic } from '@/shared/realtime'
import { persistedGetJson, persistLoaded, usePersistedStorage } from '@/shared/storage/persist'

import { isLiveStreaming, liveStartTimeMs, roomInfo } from '../data/info'
import { useNowPlayingSettings } from '../utils/nowPlayingWriter'
import { createActionTesting } from './autoAction/actionTesting'
import { clearAllBatchBuffers, dispatchRulesForEvent, executeSingleRule } from './autoAction/flowEngine'
import {
  cloneRule,
  createDefaultRule,
  migrateLegacyCheckInToRules,
  migrateRulesList,
  migrateRuleToV2,
  remapCallRuleTargets,
} from './autoAction/migration'
import { instantiatePreset } from './autoAction/presets'
import { createRealtimeActions } from './autoAction/realtimeActions'
import { createScheduledActions } from './autoAction/scheduledActions'
import {
  clearAllPendingAutoActionTimers,
  setAutoActionRateLimit,
} from './autoAction/stepExecutor'
import type {
  AutoActionItem,
  AutoActionProfile,
  AutoActionRateLimitConfig,
  AutoActionRule,
  RuntimeState,
} from './autoAction/types'
import { ActionType, KeywordMatchType, Priority, TriggerType } from './autoAction/types'
import { createDefaultRuntimeState } from './autoAction/utils'
import { useBiliAccountManager } from './useBiliAccountManager'
import { useBiliFunction } from './useBiliFunction.js'

function createDefaultEnabledTriggers(): Record<TriggerType, boolean> {
  return {
    [TriggerType.DANMAKU]: true,
    [TriggerType.GIFT]: true,
    [TriggerType.GUARD]: true,
    [TriggerType.FOLLOW]: true,
    [TriggerType.ENTER]: true,
    [TriggerType.SCHEDULED]: true,
    [TriggerType.SUPER_CHAT]: true,
    [TriggerType.POINT_REDEEM]: true,
    [TriggerType.SONG_REQUEST]: true,
    [TriggerType.SONG_START]: true,
    [TriggerType.QUEUE_JOIN]: true,
    [TriggerType.QUEUE_NEXT_BATCH]: true,
    [TriggerType.CHECK_IN_SUCCESS]: true,
    [TriggerType.CHECK_IN_DUPLICATE]: true,
    [TriggerType.MANUAL_SHORTCUT]: true,
    [TriggerType.LIVE_START]: true,
    [TriggerType.LIVE_END]: true,
    [TriggerType.DANMAKU_DISCONNECTED]: true,
    [TriggerType.COOKIE_INVALID]: true,
  }
}

export interface AutoActionExportBundle {
  bundleVersion: 2
  exportedAt: number
  profiles: AutoActionProfile[]
  rules: AutoActionRule[]
}

export const useAutoAction = defineStore('autoAction', () => {
  const danmakuClient = useDanmakuClient()
  const biliFunc = useBiliFunction()
  const account = useAccount()
  const accountManager = useBiliAccountManager()

  const userEventsTopic = computed(() => (account.value.id > 0 ? `user:events:${account.value.id}` : ''))
  const { on: onUserEvent } = useRealtimeTopic(userEventsTopic)
  const liveRequestTopic = computed(() => (account.value.id > 0 ? `obs:display:live-request:${account.value.id}` : ''))
  const { on: onLiveRequestEvent } = useRealtimeTopic(liveRequestTopic)
  const queueTopic = computed(() => (account.value.id > 0 ? `obs:display:queue:${account.value.id}` : ''))
  const { on: onQueueEvent } = useRealtimeTopic(queueTopic)
  const nowPlayingSettings = useNowPlayingSettings()

  // 共享直播状态
  const isLive = computed(() => isLiveStreaming.value)
  const roomId = computed(() => account.value.streamerInfo?.roomId || account.value.biliRoomId)
  const isTianXuanActive = ref(false)
  let tianXuanSafetyTimer: ReturnType<typeof setTimeout> | null = null

  const fallbackLiveStartTime = ref<number | null>(null)
  const liveStartTime = computed<number | null>(() => {
    if (!isLive.value) return null
    return liveStartTimeMs.value ?? fallbackLiveStartTime.value
  })

  function setTianXuanActive(active: boolean, durationSeconds?: number) {
    isTianXuanActive.value = active
    if (tianXuanSafetyTimer) {
      clearTimeout(tianXuanSafetyTimer)
      tianXuanSafetyTimer = null
    }
    if (active) {
      const ttlMs = Math.max(30, Math.min(3600, durationSeconds || 600)) * 1000
      tianXuanSafetyTimer = setTimeout(() => {
        isTianXuanActive.value = false
        tianXuanSafetyTimer = null
      }, ttlMs)
    }
  }

  // 持久化配置
  const autoActions = usePersistedStorage<AutoActionRule[]>('autoAction.items', [])
  const isActionsLoaded = persistLoaded(autoActions)
  const uiMode = usePersistedStorage<'simple' | 'advanced'>('autoAction.uiMode', 'simple')
  const advancedEditorView = usePersistedStorage<'list' | 'canvas'>('autoAction.advancedEditorView', 'list')

  const enabledTriggerTypes = usePersistedStorage<Record<TriggerType, boolean>>(
    'autoAction.enabledTriggers',
    createDefaultEnabledTriggers(),
  )
  const isTriggersLoaded = persistLoaded(enabledTriggerTypes)

  const globalPaused = usePersistedStorage<boolean>('autoAction.globalPaused', false)
  const profiles = usePersistedStorage<AutoActionProfile[]>('autoAction.profiles', [])
  const activeProfileId = usePersistedStorage<string | null>('autoAction.activeProfileId', null)
  const rateLimit = usePersistedStorage<AutoActionRateLimitConfig>('autoAction.rateLimit', {
    enabled: true,
    maxDanmakuPerMinute: 12,
  })
  const checkInMigratedToV2 = usePersistedStorage<boolean>('autoAction.checkin.migratedToV2', false)
  const isCheckInMigratedLoaded = persistLoaded(checkInMigratedToV2)

  // 运行时状态
  const runtimeState = ref<RuntimeState>(createDefaultRuntimeState())

  // 同步限流配置到执行器
  watch(
    rateLimit,
    (cfg) => {
      if (cfg) setAutoActionRateLimit(cfg)
    },
    { deep: true, immediate: true },
  )

  // 紧急总闸开启时，清理进行中的防抖队列与延迟计时器
  watch(globalPaused, (paused) => {
    if (paused) {
      clearAllPendingAutoActionTimers()
      clearAllBatchBuffers(runtimeState.value)
    }
  })

  const scheduledHandlers = {
    sendLiveDanmaku: (rid: number, message: string, accountId?: string) =>
      biliFunc.sendLiveDanmakuWithResult(rid, message, undefined, undefined, undefined, accountId),
    sendPrivateMessage: (uid: number, message: string, accountId?: string) =>
      biliFunc.sendPrivateMessageWithResult(uid, message, accountId),
    resolveRuleById: (ruleId: string) => autoActions.value.find((r) => r.id === ruleId),
  }

  function buildLiveVariables() {
    const startMs = liveStartTime.value
    const elapsedMinutes = isLive.value && startMs ? Math.max(0, Math.floor((Date.now() - startMs) / 60_000)) : 0
    return {
      isLive: isLive.value,
      roomId: roomId.value ?? 0,
      title: roomInfo.value?.title || '',
      areaName: roomInfo.value?.area_name || '',
      startTime: startMs ?? null,
      elapsedMinutes,
    }
  }

  function buildSystemMockVariables(triggerType: TriggerType): Record<string, unknown> {
    switch (triggerType) {
      case TriggerType.LIVE_START:
        return { event: 'live_start', reason: '直播间已开播（测试）' }
      case TriggerType.LIVE_END:
        return { event: 'live_end', reason: '直播间已下播（测试）' }
      case TriggerType.DANMAKU_DISCONNECTED:
        return { event: 'danmaku_disconnected', reason: '模拟弹幕连接中断（测试）' }
      case TriggerType.COOKIE_INVALID:
        return {
          event: 'cookie_invalid',
          accountName: accountManager.mainAccount?.name || '测试主账号',
          reason: '模拟 Cookie 验证失效（测试）',
        }
      default:
        return { event: triggerType, reason: '状态事件（测试）' }
    }
  }

  async function dispatchTrigger(
    triggerType: TriggerType,
    event: EventModel | null,
    extraVars?: Record<string, unknown>,
    options?: { skipUserFilters?: boolean; isTest?: boolean },
  ) {
    if (!isActionsLoaded.value || !isTriggersLoaded.value) return
    const effectiveRoomId = roomId.value || (options?.isTest ? 10000 : 0)
    if (!effectiveRoomId && !options?.isTest && triggerType !== TriggerType.COOKIE_INVALID && triggerType !== TriggerType.DANMAKU_DISCONNECTED) {
      return
    }

    await dispatchRulesForEvent({
      rules: autoActions.value,
      triggerType,
      event,
      roomId: effectiveRoomId || 10000,
      isLive: isLive.value,
      isTianXuanActive: isTianXuanActive.value,
      globalPaused: globalPaused.value,
      activeProfileId: activeProfileId.value,
      enabledTriggerTypes: enabledTriggerTypes.value,
      runtimeState: runtimeState.value,
      handlers: scheduledHandlers,
      extraVars: {
        live: buildLiveVariables(),
        ...extraVars,
      },
      isTest: options?.isTest,
      skipUserFilters: options?.skipUserFilters,
    })
  }

  function setTriggerTypeEnabled(triggerType: TriggerType, enabled: boolean) {
    if (!enabledTriggerTypes.value) return
    enabledTriggerTypes.value[triggerType] = enabled

    if (triggerType === TriggerType.SCHEDULED) {
      if (enabled) {
        startIndividualScheduledActions()
        startGlobalTimer()
      } else {
        stopGlobalTimer()
        stopAllIndividualScheduledActions()
      }
    }
  }

  const {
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
  } = createScheduledActions({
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
  })

  const { registerRealtimeListeners, resetRealtimeRegistration } = createRealtimeActions({
    account,
    autoActions,
    enabledTriggerTypes,
    dispatchTrigger,
    onUserEvent,
    onLiveRequestEvent,
    onQueueEvent,
    nowPlayingSettings,
  })

  let isInited = false
  const eventUnlistens: Array<() => void> = []

  onScopeDispose(() => {
    stopGlobalTimer()
    stopAllIndividualScheduledActions()
    clearAllPendingAutoActionTimers()
    clearAllBatchBuffers(runtimeState.value)
    if (tianXuanSafetyTimer) {
      clearTimeout(tianXuanSafetyTimer)
      tianXuanSafetyTimer = null
    }
    for (const unlisten of eventUnlistens) unlisten()
    eventUnlistens.length = 0
    isInited = false
    resetRealtimeRegistration()
  })

  async function runOneTimeMigrations() {
    // 1. V1 -> V2 规则列表自动无损迁移
    const { rules: migrated, migrated: changed } = migrateRulesList(autoActions.value as unknown[])
    if (changed) {
      autoActions.value = migrated
      console.log(`[AutoAction] 已将 ${migrated.length} 条规则自动迁移至 V2 格式`)
    }

    // 2. 补齐缺失的触发器总开关
    const defaults = createDefaultEnabledTriggers()
    let patchedTriggers = false
    for (const key of Object.values(TriggerType)) {
      if (enabledTriggerTypes.value[key] === undefined) {
        enabledTriggerTypes.value[key] = defaults[key]
        patchedTriggers = true
      }
    }
    if (patchedTriggers) {
      enabledTriggerTypes.value = { ...enabledTriggerTypes.value }
    }

    // 3. 将旧版签到本地回复配置收敛迁移为标准签到触发规则（仅成功时标记完成，按类型缺什么补什么）
    if (!checkInMigratedToV2.value) {
      const hasSuccess = autoActions.value.some((r) => r.triggerType === TriggerType.CHECK_IN_SUCCESS)
      const hasDup = autoActions.value.some((r) => r.triggerType === TriggerType.CHECK_IN_DUPLICATE)
      if (!hasSuccess || !hasDup) {
        try {
          const legacyCheckIn = await persistedGetJson<Record<string, unknown>>('autoAction.checkin.config')
          if (legacyCheckIn && typeof legacyCheckIn === 'object') {
            const migratedCheckIn = migrateLegacyCheckInToRules(legacyCheckIn as any).filter((r) =>
              r.triggerType === TriggerType.CHECK_IN_SUCCESS ? !hasSuccess : !hasDup,
            )
            if (migratedCheckIn.length > 0) {
              autoActions.value = [...autoActions.value, ...migratedCheckIn]
              console.log(`[AutoAction] 已将旧版签到回复配置迁移为 ${migratedCheckIn.length} 条标准规则`)
            }
          }
          checkInMigratedToV2.value = true
        } catch (err) {
          console.warn('[AutoAction] 迁移旧版签到配置失败，将在下次启动重试:', err)
        }
      } else {
        checkInMigratedToV2.value = true
      }
    }
  }

  function init() {
    if (isInited) return
    isInited = true

    const allLoaded = computed(
      () =>
        isActionsLoaded.value &&
        isIntervalLoaded.value &&
        isModeLoaded.value &&
        isIndexLoaded.value &&
        isTriggersLoaded.value &&
        isCheckInMigratedLoaded.value,
    )

    watch(
      allLoaded,
      (loaded) => {
        if (!loaded) return
        void runOneTimeMigrations().then(() => {
          startGlobalTimer()
          startIndividualScheduledActions()
        })
      },
      { immediate: true },
    )

    // 直播状态监听
    let hasHydratedLive = false
    let prevHydratedLive = false
    eventUnlistens.push(
      watch(
        () => [Boolean(roomInfo.value), isLive.value] as const,
        ([hasRoom, currentState]) => {
          if (currentState) {
            fallbackLiveStartTime.value ??= liveStartTimeMs.value ?? Date.now()
          } else {
            fallbackLiveStartTime.value = null
          }

          if (!hasRoom) return
          if (!hasHydratedLive) {
            hasHydratedLive = true
            prevHydratedLive = currentState
            return
          }
          if (currentState !== prevHydratedLive) {
            prevHydratedLive = currentState
            if (currentState) {
              void dispatchTrigger(
                TriggerType.LIVE_START,
                null,
                { system: { event: 'live_start', reason: '直播间已开播' } },
                { skipUserFilters: true },
              )
            } else {
              void dispatchTrigger(
                TriggerType.LIVE_END,
                null,
                { system: { event: 'live_end', reason: '直播间已下播' } },
                { skipUserFilters: true },
              )
            }
          }
        },
        { immediate: true },
      ),
    )

    // 弹幕断连监听
    let lastDanmakuDisconnectAlertAt = 0
    eventUnlistens.push(
      watch(
        () => danmakuClient.phase,
        (nextPhase, prevPhase) => {
          if (prevPhase === 'connected' && (nextPhase === 'reconnecting' || nextPhase === 'error')) {
            const now = Date.now()
            if (now - lastDanmakuDisconnectAlertAt < 15_000) return
            lastDanmakuDisconnectAlertAt = now
            void dispatchTrigger(
              TriggerType.DANMAKU_DISCONNECTED,
              null,
              {
                system: {
                  event: 'danmaku_disconnected',
                  reason:
                    danmakuClient.lastError ||
                    (nextPhase === 'reconnecting' ? '弹幕连接已断开，正在重连' : '弹幕连接出错'),
                },
              },
              { skipUserFilters: true },
            )
          }
        },
      ),
    )

    // 主账号 Cookie 失效监听
    let prevMainCookieValid: boolean | null = null
    eventUnlistens.push(
      watch(
        () => accountManager.mainAccount,
        (acc) => {
          if (!acc) {
            prevMainCookieValid = null
            return
          }
          if (prevMainCookieValid === true && !acc.isValid) {
            void dispatchTrigger(
              TriggerType.COOKIE_INVALID,
              null,
              {
                system: {
                  event: 'cookie_invalid',
                  accountName: acc.alias ? `${acc.name} (${acc.alias})` : acc.name || acc.id,
                  reason: '主账号 Cookie 验证失败',
                },
              },
              { skipUserFilters: true },
            )
          }
          prevMainCookieValid = acc.isValid
        },
        { deep: true, immediate: true },
      ),
    )

    registerEventListeners()
    void registerRealtimeListeners()
  }

  function registerEventListeners() {
    try {
      const bindings: Array<[Parameters<typeof danmakuClient.onEvent>[0], TriggerType]> = [
        ['danmaku', TriggerType.DANMAKU],
        ['gift', TriggerType.GIFT],
        ['guard', TriggerType.GUARD],
        ['sc', TriggerType.SUPER_CHAT],
        ['enter', TriggerType.ENTER],
        ['follow', TriggerType.FOLLOW],
      ]
      for (const [evt, trigger] of bindings) {
        const handler = (event: EventModel) => {
          void dispatchTrigger(trigger, event)
        }
        danmakuClient.onEvent(evt, handler)
        eventUnlistens.push(() => danmakuClient.offEvent(evt, handler))
      }

      // 真实天选时刻状态接线：监听原始 cmd
      const allHandler = (raw: unknown) => {
        if (!raw || typeof raw !== 'object') return
        const payload = raw as { cmd?: string; data?: { time?: number } }
        if (!payload.cmd) return
        if (payload.cmd === 'ANCHOR_LOT_START') {
          setTianXuanActive(true, payload.data?.time)
        } else if (payload.cmd === 'ANCHOR_LOT_END' || payload.cmd === 'ANCHOR_LOT_AWARD') {
          setTianXuanActive(false)
        }
      }
      danmakuClient.onEvent('all', allHandler)
      eventUnlistens.push(() => danmakuClient.offEvent('all', allHandler))
    } catch (err) {
      console.error('[AutoAction] 注册事件监听器时出错:', err)
    }
  }

  // --- 规则 CRUD ---
  function addAutoAction(triggerType: TriggerType): AutoActionRule {
    const newRule = createDefaultRule(triggerType)
    if (activeProfileId.value) {
      newRule.profileId = activeProfileId.value
    }
    autoActions.value.push(newRule)
    if (triggerType === TriggerType.SCHEDULED) {
      if (newRule.triggerConfig.useGlobalTimer) restartGlobalTimer()
      else startIndividualTimer(newRule)
    }
    return newRule
  }

  function addPresetRule(presetId: string): AutoActionRule | null {
    const rule = instantiatePreset(presetId)
    if (!rule) return null
    if (activeProfileId.value && activeProfileId.value !== 'all') {
      rule.profileId = activeProfileId.value
    }
    autoActions.value.push(rule)
    if (rule.triggerType === TriggerType.SCHEDULED) {
      syncScheduledTimers()
    }
    return rule
  }

  function importRuleDraft(raw: unknown): AutoActionRule {
    const rule = migrateRuleToV2(raw)
    const fresh = cloneRule(rule, '')
    fresh.name = rule.name || 'AI 生成规则'
    fresh.enabled = rule.enabled
    if (activeProfileId.value && (!fresh.profileId || fresh.profileId === 'all')) {
      fresh.profileId = activeProfileId.value
    }
    autoActions.value.push(fresh)
    if (fresh.triggerType === TriggerType.SCHEDULED) {
      syncScheduledTimers()
    }
    return fresh
  }

  function duplicateAutoAction(id: string): AutoActionRule | null {
    const idx = autoActions.value.findIndex((action) => action.id === id)
    if (idx === -1) return null
    const cloned = cloneRule(autoActions.value[idx])
    autoActions.value.splice(idx + 1, 0, cloned)
    return cloned
  }

  function removeAutoAction(id: string) {
    const index = autoActions.value.findIndex((action) => action.id === id)
    if (index === -1) return
    const removed = autoActions.value[index]
    if (removed.triggerType === TriggerType.SCHEDULED) {
      stopIndividualTimer(id)
    }
    autoActions.value.splice(index, 1)
    if (removed.triggerType === TriggerType.SCHEDULED && removed.triggerConfig.useGlobalTimer) {
      restartGlobalTimer()
    }
  }

  function toggleAutoAction(id: string, enabled: boolean) {
    const rule = autoActions.value.find((item) => item.id === id)
    if (!rule) return
    rule.enabled = enabled
    if (rule.triggerType === TriggerType.SCHEDULED) {
      if (rule.triggerConfig.useGlobalTimer) restartGlobalTimer()
      else if (enabled) startIndividualTimer(rule)
      else stopIndividualTimer(id)
    }
  }

  function moveAction(id: string, direction: 'up' | 'down') {
    const index = autoActions.value.findIndex((action) => action.id === id)
    if (index === -1) return
    const actionToMove = autoActions.value[index]
    let targetIndex = -1
    if (direction === 'up') {
      for (let i = index - 1; i >= 0; i--) {
        if (autoActions.value[i].triggerType === actionToMove.triggerType) {
          targetIndex = i
          break
        }
      }
    } else {
      for (let i = index + 1; i < autoActions.value.length; i++) {
        if (autoActions.value[i].triggerType === actionToMove.triggerType) {
          targetIndex = i
          break
        }
      }
    }
    if (targetIndex !== -1) {
      const [moved] = autoActions.value.splice(index, 1)
      autoActions.value.splice(targetIndex, 0, moved)
      if (actionToMove.triggerType === TriggerType.SCHEDULED && actionToMove.triggerConfig.useGlobalTimer) {
        lastGlobalActionIndex.value = -1
      }
    }
  }

  // --- 手动 / 快捷键 / RPC 触发 ---
  async function triggerManualRule(
    ruleIdOrEventKey: string,
    source: 'shortcut' | 'rpc' | 'command' | 'manual' = 'manual',
    extraVars?: Record<string, unknown>,
  ): Promise<{ matchedCount: number; executedCount: number }> {
    if (globalPaused.value) {
      return { matchedCount: 0, executedCount: 0 }
    }
    const target = ruleIdOrEventKey.trim()
    if (!target) return { matchedCount: 0, executedCount: 0 }

    const matchesProfile = (r: AutoActionRule) =>
      !activeProfileId.value || !r.profileId || r.profileId === 'all' || r.profileId === activeProfileId.value

    const byId = autoActions.value.find((r) => r.id === target)
    const rawCandidates = byId
      ? byId.enabled && matchesProfile(byId)
        ? [byId]
        : []
      : autoActions.value.filter(
          (r) =>
            r.enabled &&
            r.triggerType === TriggerType.MANUAL_SHORTCUT &&
            r.triggerConfig.rpcEventKey?.trim() === target &&
            matchesProfile(r),
        )

    const candidates = rawCandidates.toSorted(
      (a, b) => Number(a.policy.priority ?? Priority.NORMAL) - Number(b.policy.priority ?? Priority.NORMAL),
    )

    let executedCount = 0
    for (const rule of candidates) {
      const res = await executeSingleRule(rule, {
        event: null,
        roomId: roomId.value || 10000,
        runtimeState: runtimeState.value,
        handlers: scheduledHandlers,
        extraVars: {
          live: buildLiveVariables(),
          manual: { source, eventKey: rule.triggerConfig.rpcEventKey || target },
          ...extraVars,
        },
        skipUserFilters: true,
      })
      if (res.executed) executedCount++
      if (res.matched && res.stoppedPropagation) break
    }

    return { matchedCount: candidates.length, executedCount }
  }

  // --- 场景方案（Profiles）---
  function addProfile(name: string, description?: string): AutoActionProfile {
    const profile: AutoActionProfile = {
      id: `profile-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      name: name.trim() || '未命名方案',
      description: description?.trim() || undefined,
    }
    profiles.value = [...profiles.value, profile]
    return profile
  }

  function updateProfile(id: string, patch: Partial<Omit<AutoActionProfile, 'id'>>) {
    profiles.value = profiles.value.map((p) => (p.id === id ? { ...p, ...patch } : p))
  }

  function removeProfile(id: string) {
    profiles.value = profiles.value.filter((p) => p.id !== id)
    if (activeProfileId.value === id) {
      activeProfileId.value = null
    }
    // 将属于该方案的规则还原为通用规则（profileId = undefined）
    for (const rule of autoActions.value) {
      if (rule.profileId === id) {
        rule.profileId = undefined
      }
    }
  }

  // --- 全量 JSON 导出/导入 ---
  function exportRulesBundle(): string {
    const bundle: AutoActionExportBundle = {
      bundleVersion: 2,
      exportedAt: Date.now(),
      profiles: profiles.value,
      rules: autoActions.value,
    }
    return JSON.stringify(bundle, null, 2)
  }

  function importRulesBundle(jsonText: string, mode: 'merge' | 'replace' = 'merge'): { importedRules: number; importedProfiles: number } {
    const parsed = JSON.parse(jsonText) as unknown
    let rawRules: unknown[] = []
    let rawProfiles: AutoActionProfile[] = []

    if (Array.isArray(parsed)) {
      rawRules = parsed
    } else if (parsed && typeof parsed === 'object') {
      const obj = parsed as { rules?: unknown[]; profiles?: AutoActionProfile[] }
      if (Array.isArray(obj.rules)) rawRules = obj.rules
      else rawRules = [parsed]
      if (Array.isArray(obj.profiles)) rawProfiles = obj.profiles
    }

    const ruleIdMap = new Map<string, string>()
    const migratedRules = rawRules.map((item) => {
      const rule = migrateRuleToV2(item)
      if (mode === 'merge') {
        const copy = cloneRule(rule, '')
        copy.name = rule.name
        copy.enabled = rule.enabled
        ruleIdMap.set(rule.id, copy.id)
        return copy
      }
      return rule
    })

    if (mode === 'merge' && ruleIdMap.size > 0) {
      for (const rule of migratedRules) {
        remapCallRuleTargets(rule.steps, ruleIdMap)
      }
    }

    if (mode === 'replace') {
      autoActions.value = migratedRules
      profiles.value = rawProfiles
      activeProfileId.value = null
    } else {
      const existingProfileIds = new Set(profiles.value.map((p) => p.id))
      const newProfiles = rawProfiles.filter((p) => p && p.id && !existingProfileIds.has(p.id))
      if (newProfiles.length > 0) {
        profiles.value = [...profiles.value, ...newProfiles]
      }
      autoActions.value = [...autoActions.value, ...migratedRules]
    }

    syncScheduledTimers()
    return { importedRules: migratedRules.length, importedProfiles: rawProfiles.length }
  }

  function resetSessionStats() {
    runtimeState.value.sessionHitCounts = {}
  }

  function toggleGlobalPaused(paused?: boolean) {
    globalPaused.value = paused !== undefined ? paused : !globalPaused.value
  }

  watchGlobalInterval()

  const { testSingleAction, triggerTestActionByType } = createActionTesting({
    roomId,
    scheduledHandlers,
    autoActions,
    runtimeState,
    enabledTriggerTypes,
    buildLiveVariables,
    buildSystemMockVariables,
    dispatchTrigger,
  })

  return {
    autoActions,
    runtimeState: computed(() => runtimeState.value),
    globalIntervalSeconds,
    globalSchedulingMode,
    nextScheduledAction,
    isLive,
    isTianXuanActive,
    setTianXuanActive,
    enabledTriggerTypes,
    globalPaused,
    toggleGlobalPaused,
    uiMode,
    advancedEditorView,
    profiles,
    activeProfileId,
    addProfile,
    updateProfile,
    removeProfile,
    rateLimit,
    init,
    addAutoAction,
    addPresetRule,
    importRuleDraft,
    duplicateAutoAction,
    removeAutoAction,
    toggleAutoAction,
    moveAction,
    triggerManualRule,
    exportRulesBundle,
    importRulesBundle,
    resetSessionStats,
    setNextGlobalAction,
    restartGlobalTimer,
    syncScheduledTimers,
    getScheduledTimerInfo,
    setTriggerTypeEnabled,
    startIndividualTimer,
    stopIndividualTimer,
    stopAllIndividualScheduledActions,
    startIndividualScheduledActions,
    triggerTestActionByType,
    testSingleAction,
  }
})

if (import.meta.hot) {
  import.meta.hot.accept(acceptHMRUpdate(useAutoAction, import.meta.hot))
}

export { ActionType, AutoActionItem, AutoActionRule, KeywordMatchType, Priority, TriggerType }
