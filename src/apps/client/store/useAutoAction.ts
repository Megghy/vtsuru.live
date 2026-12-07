import { nanoid } from 'nanoid'
import { acceptHMRUpdate, defineStore } from 'pinia'
import { computed, onScopeDispose, ref, watch } from 'vue'

import { useAccount } from '@/api/account.js'
import type { EventModel } from '@/api/client-types'
import { useDanmakuClient } from '@/domains/danmaku/useDanmakuClient'
import { useRealtimeTopic } from '@/shared/realtime'
import { persistLoaded, usePersistedStorage } from '@/shared/storage/persist'

import { isLiveStreaming, liveStartTimeMs, roomInfo } from '../data/info'
import { useNowPlayingSettings } from '../utils/nowPlayingWriter'
import { createActionTesting } from './autoAction/actionTesting'
import { executeActions, filterValidActions } from './autoAction/actionUtils'
import { useAutoReply } from './autoAction/modules/autoReply'
import { useCheckIn } from './autoAction/modules/checkin'
import { useEntryWelcome } from './autoAction/modules/entryWelcome'
import { useFollowThank } from './autoAction/modules/followThank'
import { useGiftThank } from './autoAction/modules/giftThank'
import { useGuardPm } from './autoAction/modules/guardPm'
import { usePointRedeem } from './autoAction/modules/pointRedeem'
import { useQueueAutoAction } from './autoAction/modules/queue'
import { useSongRequestAutoAction } from './autoAction/modules/songRequest'
import { useSuperChatThank } from './autoAction/modules/superChatThank'
import { createRealtimeActions } from './autoAction/realtimeActions'
import { createScheduledActions } from './autoAction/scheduledActions'
import type { AutoActionItem, RuntimeState } from './autoAction/types.js'
import { ActionType, KeywordMatchType, Priority, TriggerType } from './autoAction/types.js'
import { buildExecutionContext, createDefaultAutoAction, createDefaultRuntimeState } from './autoAction/utils'
import { useBiliAccountManager } from './useBiliAccountManager'
import { useBiliFunction } from './useBiliFunction.js'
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

  // 共享状态（统一消费 info.ts 全局单一在播真源）
  const isLive = computed(() => isLiveStreaming.value)
  const roomId = computed(() => account.value.streamerInfo?.roomId || account.value.biliRoomId)
  const isTianXuanActive = ref(false)
  const fallbackLiveStartTime = ref<number | null>(null)
  const liveStartTime = computed<number | null>(() => {
    if (!isLive.value) return null
    return liveStartTimeMs.value ?? fallbackLiveStartTime.value
  })

  const scheduledHandlers = {
    sendLiveDanmaku: biliFunc.sendLiveDanmakuWithResult,
    sendPrivateMessage: biliFunc.sendPrivateMessageWithResult,
  }

  const autoActions = usePersistedStorage<AutoActionItem[]>('autoAction.items', [])
  const isActionsLoaded = persistLoaded(autoActions)

  // 运行时状态
  const runtimeState = ref<RuntimeState>(createDefaultRuntimeState())

  // 触发类型启用状态
  const enabledTriggerTypes = usePersistedStorage<Record<TriggerType, boolean>>('autoAction.enabledTriggers', {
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
    [TriggerType.LIVE_START]: true,
    [TriggerType.LIVE_END]: true,
    [TriggerType.DANMAKU_DISCONNECTED]: true,
    [TriggerType.COOKIE_INVALID]: true,
  })
  const isTriggersLoaded = persistLoaded(enabledTriggerTypes)

  /**
   * 设置触发类型启用状态
   */
  function setTriggerTypeEnabled(triggerType: TriggerType, enabled: boolean) {
    if (enabledTriggerTypes.value) {
      enabledTriggerTypes.value[triggerType] = enabled

      if (triggerType === TriggerType.SCHEDULED) {
        if (enabled) {
          startIndividualScheduledActions()
          startGlobalTimer()
        } else {
          stopAllIndividualScheduledActions()
        }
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
    scheduledHandlers,
    autoActions,
    isActionsLoaded,
    runtimeState,
    enabledTriggerTypes,
    isTriggersLoaded,
  })

  // 初始化与事件监听
  let isInited = false
  const eventUnlistens: Array<() => void> = []

  onScopeDispose(() => {
    stopGlobalTimer()
    stopAllIndividualScheduledActions()
    for (const unlisten of eventUnlistens) unlisten()
    eventUnlistens.length = 0
    isInited = false
    resetRealtimeRegistration()
  })

  /**
   * 初始化自动操作系统
   */
  function init() {
    if (isInited) {
      return
    }
    isInited = true
    const allLoaded = computed(
      () =>
        isActionsLoaded.value &&
        isIntervalLoaded.value &&
        isModeLoaded.value &&
        isIndexLoaded.value &&
        isTriggersLoaded.value,
    )

    watch(
      allLoaded,
      (loaded) => {
        if (loaded) {
          console.log('[AutoAction] 所有设置已加载.')
          autoActions.value.forEach((action) => {
            if (!action.triggerConfig) action.triggerConfig = {}
            if (action.triggerType === TriggerType.SCHEDULED) {
              if (action.triggerConfig.useGlobalTimer === undefined) action.triggerConfig.useGlobalTimer = false
              if (action.triggerConfig.intervalSeconds === undefined) action.triggerConfig.intervalSeconds = 300
              if (action.triggerConfig.schedulingMode === undefined) action.triggerConfig.schedulingMode = 'random'
            }
          })

          // 兼容旧版本：触发类型启用状态可能缺少新字段（例如 gift / super_chat / 生命周期触发器）
          const defaultEnabled: Record<TriggerType, boolean> = {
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
            [TriggerType.LIVE_START]: true,
            [TriggerType.LIVE_END]: true,
            [TriggerType.DANMAKU_DISCONNECTED]: true,
            [TriggerType.COOKIE_INVALID]: true,
          }
          let patched = false
          for (const triggerType of Object.values(TriggerType)) {
            const t = triggerType
            if (enabledTriggerTypes.value[t] === undefined) {
              enabledTriggerTypes.value[t] = defaultEnabled[t]
              patched = true
            }
          }
          if (patched) {
            enabledTriggerTypes.value = { ...enabledTriggerTypes.value }
            console.log('[AutoAction] 已补全缺失的触发类型启用配置.')
          }

          startGlobalTimer()
          startIndividualScheduledActions()
        }
      },
      { immediate: true },
    )

    // 监听直播状态变化，维护开播时间并触发开播/下播生命周期规则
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
              console.log('[AutoAction] 检测到直播开始，已同步开播时间')
              dispatchLifecycleTrigger(TriggerType.LIVE_START, {
                event: 'live_start',
                reason: '直播间已开播',
              })
            } else {
              console.log('[AutoAction] 检测到直播结束，已重置开播时间')
              dispatchLifecycleTrigger(TriggerType.LIVE_END, {
                event: 'live_end',
                reason: '直播间已下播',
              })
            }
          }
        },
        { immediate: true },
      ),
    )

    // 监听弹幕客户端连接异常断开
    let lastDanmakuDisconnectAlertAt = 0
    eventUnlistens.push(
      watch(
        () => danmakuClient.phase,
        (nextPhase, prevPhase) => {
          if (prevPhase === 'connected' && (nextPhase === 'reconnecting' || nextPhase === 'error')) {
            const now = Date.now()
            if (now - lastDanmakuDisconnectAlertAt < 15_000) return
            lastDanmakuDisconnectAlertAt = now
            dispatchLifecycleTrigger(TriggerType.DANMAKU_DISCONNECTED, {
              event: 'danmaku_disconnected',
              reason:
                danmakuClient.lastError || (nextPhase === 'reconnecting' ? '弹幕连接已断开，正在重连' : '弹幕连接出错'),
            })
          }
        },
      ),
    )

    // 监听 B 站主账号 Cookie 失效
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
            dispatchLifecycleTrigger(TriggerType.COOKIE_INVALID, {
              event: 'cookie_invalid',
              accountName: acc.alias ? `${acc.name} (${acc.alias})` : acc.name || acc.id,
              reason: '主账号 Cookie 验证失败',
            })
          }
          prevMainCookieValid = acc.isValid
        },
        { deep: true, immediate: true },
      ),
    )

    registerEventListeners()
    void registerCheckInResultListener()
  }

  function buildLiveVariables() {
    return {
      isLive: isLive.value,
      roomId: roomId.value ?? 0,
      title: roomInfo.value?.title || '',
      areaName: roomInfo.value?.area_name || '',
      startTime: liveStartTime.value ?? null,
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

  function dispatchLifecycleTrigger(triggerType: TriggerType, systemVars?: Record<string, unknown>, isTest = false) {
    if (!isActionsLoaded.value || !isTriggersLoaded.value) return
    if (!isTest && !enabledTriggerTypes.value?.[triggerType]) return

    const validActions = filterValidActions(autoActions.value, triggerType, isLive, isTianXuanActive, {
      enabledTriggerTypes: isTest ? undefined : enabledTriggerTypes,
      isTest,
    })
    if (validActions.length === 0) return

    const effectiveRoomId = roomId.value || 10000
    const liveVars = buildLiveVariables()
    executeActions(validActions, null, triggerType, effectiveRoomId, runtimeState.value, scheduledHandlers, {
      isTest,
      skipUserFilters: true,
      customContextBuilder: (ev, rid, tt) =>
        buildExecutionContext(ev, rid, tt, {
          live: liveVars,
          system: systemVars ?? buildSystemMockVariables(triggerType),
        }),
    })
  }

  // 初始化模块
  const giftThankModule = useGiftThank(isLive, roomId, isTianXuanActive, biliFunc.sendLiveDanmakuWithResult)
  const guardPmModule = useGuardPm(
    roomId,
    async (userId: number, message: string) => biliFunc.sendPrivateMessageWithResult(userId, message),
    biliFunc.sendLiveDanmakuWithResult,
  )
  const followThankModule = useFollowThank(isLive, roomId, isTianXuanActive, biliFunc.sendLiveDanmakuWithResult)
  const entryWelcomeModule = useEntryWelcome(isLive, roomId, isTianXuanActive, biliFunc.sendLiveDanmakuWithResult)
  const autoReplyModule = useAutoReply(isLive, roomId, biliFunc.sendLiveDanmakuWithResult)
  const superChatThankModule = useSuperChatThank(isLive, roomId, isTianXuanActive, biliFunc.sendLiveDanmakuWithResult)
  const checkInModule = useCheckIn(
    isLive,
    roomId,
    liveStartTime,
    isTianXuanActive,
    biliFunc.sendLiveDanmakuWithResult,
    async (userId: number, message: string) => biliFunc.sendPrivateMessageWithResult(userId, message),
  )
  const pointRedeemModule = usePointRedeem(
    isLive,
    roomId,
    isTianXuanActive,
    biliFunc.sendLiveDanmakuWithResult,
    async (userId: number, message: string) => biliFunc.sendPrivateMessageWithResult(userId, message),
  )
  const songRequestModule = useSongRequestAutoAction(
    isLive,
    roomId,
    isTianXuanActive,
    biliFunc.sendLiveDanmakuWithResult,
    async (userId: number, message: string) => biliFunc.sendPrivateMessageWithResult(userId, message),
  )
  const queueAutoActionModule = useQueueAutoAction(
    isLive,
    roomId,
    isTianXuanActive,
    biliFunc.sendLiveDanmakuWithResult,
    async (userId: number, message: string) => biliFunc.sendPrivateMessageWithResult(userId, message),
  )

  /**
   * 向弹幕客户端注册事件监听器
   */
  function registerEventListeners() {
    if (danmakuClient.state !== 'connected') {
      console.warn('[AutoAction] 弹幕客户端未就绪, 延迟注册监听器.')
    }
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
        const handler = (event: EventModel) => processEvent(event, trigger)
        danmakuClient.onEvent(evt, handler)
        eventUnlistens.push(() => danmakuClient.offEvent(evt, handler))
      }
      console.log('[AutoAction] 事件监听器已注册.')
    } catch (err) {
      console.error('[AutoAction] 注册事件监听器时出错:', err)
    }
  }

  const { registerCheckInResultListener, resetRealtimeRegistration } = createRealtimeActions({
    account,
    autoActions,
    runtimeState,
    enabledTriggerTypes,
    checkInModule,
    pointRedeemModule,
    songRequestModule,
    queueAutoActionModule,
    onUserEvent,
    onLiveRequestEvent,
    onQueueEvent,
    nowPlayingSettings,
  })
  /**
   * 添加一个新的自动操作项
   */
  function addAutoAction(triggerType: TriggerType): AutoActionItem {
    const newAction = createDefaultAutoAction(triggerType)
    autoActions.value.push(newAction)
    if (triggerType === TriggerType.SCHEDULED) {
      if (newAction.triggerConfig.useGlobalTimer) {
        restartGlobalTimer()
      } else {
        startIndividualTimer(newAction)
      }
    }
    return newAction
  }

  /**
   * 复制一个自动操作项
   */
  function duplicateAutoAction(id: string): AutoActionItem | null {
    const source = autoActions.value.find((action) => action.id === id)
    if (!source) return null
    const cloned = JSON.parse(JSON.stringify(source)) as AutoActionItem
    cloned.id = `auto-action-${nanoid(8)}`
    cloned.name = `${source.name || '未命名规则'} (副本)`
    cloned.enabled = false
    const idx = autoActions.value.findIndex((action) => action.id === id)
    autoActions.value.splice(idx + 1, 0, cloned)
    return cloned
  }

  /**
   * 移除一个自动操作项
   */
  function removeAutoAction(id: string) {
    const index = autoActions.value.findIndex((action) => action.id === id)
    if (index !== -1) {
      const removedAction = autoActions.value[index]

      if (removedAction.triggerType === TriggerType.SCHEDULED) {
        stopIndividualTimer(id)
      }

      autoActions.value.splice(index, 1)

      if (removedAction.triggerType === TriggerType.SCHEDULED && removedAction.triggerConfig.useGlobalTimer) {
        restartGlobalTimer()
      }
    }
  }

  /**
   * 切换自动操作项的启用/禁用状态
   */
  function toggleAutoAction(id: string, enabled: boolean) {
    const action = autoActions.value.find((item) => item.id === id)
    if (action) {
      action.enabled = enabled

      if (action.triggerType === TriggerType.SCHEDULED) {
        if (action.triggerConfig.useGlobalTimer) {
          restartGlobalTimer()
        } else {
          if (enabled) {
            startIndividualTimer(action)
          } else {
            stopIndividualTimer(id)
          }
        }
      }
    }
  }

  /**
   * 处理接收到的事件
   */
  function processEvent(event: EventModel, triggerType: TriggerType, isTest = false) {
    if (!roomId.value) return

    // 其他功能依赖触发类型启用状态
    if (!enabledTriggerTypes.value[triggerType]) return
    switch (triggerType) {
      case TriggerType.DANMAKU:
        autoReplyModule.onDanmaku(event, autoActions.value, runtimeState.value, isTest)
        break
      case TriggerType.GIFT:
        giftThankModule.processGift(event, autoActions.value, runtimeState.value, isTest)
        break
      case TriggerType.GUARD:
        guardPmModule.handleGuardBuy(autoActions.value, event, runtimeState.value, isTest)
        break
      case TriggerType.FOLLOW:
        followThankModule.processFollow(event, autoActions.value, runtimeState.value, isTest)
        break
      case TriggerType.ENTER:
        entryWelcomeModule.processEnter(event, autoActions.value, runtimeState.value, isTest)
        break
      case TriggerType.SUPER_CHAT:
        superChatThankModule.processSuperChat(event, autoActions.value, runtimeState.value, isTest)
        break
      default:
        console.warn(`[AutoAction] 未知触发类型: ${triggerType}`)
    }
  }

  /**
   * 在同触发类型列表中向上或向下移动一个操作项
   */
  function moveAction(id: string, direction: 'up' | 'down') {
    const index = autoActions.value.findIndex((action) => action.id === id)
    if (index === -1) {
      console.warn(`[AutoAction] 无法移动操作: 未找到 ID ${id}.`)
      return
    }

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

  watchGlobalInterval()

  const { testSingleAction, triggerTestActionByType } = createActionTesting({
    roomId,
    scheduledHandlers,
    autoActions,
    runtimeState,
    enabledTriggerTypes,
    dispatchLifecycleTrigger,
    buildLiveVariables,
    buildSystemMockVariables,
    pointRedeemModule,
    songRequestModule,
    queueAutoActionModule,
    processEvent,
  })

  return {
    autoActions,
    runtimeState: computed(() => runtimeState.value),
    globalIntervalSeconds,
    globalSchedulingMode,
    nextScheduledAction,
    isLive,
    isTianXuanActive,
    enabledTriggerTypes,
    checkInModule,
    init,
    addAutoAction,
    duplicateAutoAction,
    removeAutoAction,
    toggleAutoAction,
    moveAction,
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

export { ActionType, AutoActionItem, KeywordMatchType, Priority, TriggerType }
