import type { Ref } from 'vue'
import { toast } from 'vue-sonner'

import type { EventModel } from '@/api/client-types'
import { EventDataTypes } from '@/api/generated/model'
import { canUseVts } from '@/shared/config'

import { useBiliCookie } from '../useBiliCookie'
import { useVtsStore } from '../useVtsStore'
import { executeSingleRule } from './flowEngine'
import { buildMockCheckInData } from './modules/checkin'
import type { PointOrderRedeemedHubEvent } from './modules/pointRedeem'
import { normalizePointRedeemEvent } from './modules/pointRedeem'
import { buildMockQueueEvent } from './modules/queue'
import { buildMockSongRequestEvent } from './modules/songRequest'
import { collectStepActionTypes } from './registry'
import type { ExecuteActionHandlers } from './stepExecutor'
import type { AutoActionRule, RuleExecutionResult, RuntimeState } from './types'
import { ActionType, LIFECYCLE_TRIGGER_TYPES, TriggerType, VTS_ACTION_TYPES } from './types'

export interface TestSingleActionOptions {
  dryRun?: boolean
  mockEvent?: Partial<EventModel>
  mockPointOrder?: Partial<PointOrderRedeemedHubEvent>
  mockCheckIn?: { points?: number; consecutiveDays?: number; todayRank?: number; elapsedMinutes?: number }
  mockSong?: { name?: string; author?: string; source?: string; queueCount?: number }
  mockQueue?: { content?: string; names?: string; count?: number; waitingCount?: number }
}

export function createActionTesting({
  roomId,
  scheduledHandlers,
  autoActions,
  runtimeState,
  enabledTriggerTypes,
  buildLiveVariables,
  buildSystemMockVariables,
  dispatchTrigger,
}: {
  roomId: Ref<number | undefined>
  scheduledHandlers: ExecuteActionHandlers
  autoActions: Ref<AutoActionRule[]>
  runtimeState: Ref<RuntimeState>
  enabledTriggerTypes: Ref<Record<TriggerType, boolean>>
  buildLiveVariables: () => Record<string, unknown>
  buildSystemMockVariables: (triggerType: TriggerType) => Record<string, unknown>
  dispatchTrigger: (
    triggerType: TriggerType,
    event: EventModel | null,
    extraVars?: Record<string, unknown>,
    options?: { skipUserFilters?: boolean; isTest?: boolean },
  ) => Promise<void>
}) {
  function buildDefaultMockEvent(triggerType: TriggerType, overrides?: Partial<EventModel>): EventModel {
    const base: Partial<EventModel> = {
      uid: 10000,
      uname: '测试用户',
      uface: '',
      open_id: 'test-open-id',
      ouid: 'test-ouid',
      time: Math.floor(Date.now() / 1000),
      num: 1,
      price: 0,
      guard_level: 3,
      fans_medal_wearing_status: true,
      fans_medal_name: '测试牌子',
      fans_medal_level: 10,
    }

    let specific: Partial<EventModel> = {}
    switch (triggerType) {
      case TriggerType.DANMAKU:
        specific = { type: EventDataTypes.Message, msg: '测试弹幕消息' }
        break
      case TriggerType.GIFT:
        specific = { type: EventDataTypes.Gift, msg: '测试礼物', price: 100, num: 5 }
        break
      case TriggerType.GUARD:
        specific = { type: EventDataTypes.Guard, msg: '舰长', price: 198, guard_level: 3 }
        break
      case TriggerType.FOLLOW:
        specific = { type: EventDataTypes.Follow }
        break
      case TriggerType.ENTER:
        specific = { type: EventDataTypes.Enter }
        break
      case TriggerType.SUPER_CHAT:
        specific = { type: EventDataTypes.SC, msg: '这是一条测试SC消息', price: 50 }
        break
      case TriggerType.CHECK_IN_SUCCESS:
      case TriggerType.CHECK_IN_DUPLICATE:
        specific = { type: EventDataTypes.Message, msg: '签到' }
        break
      default:
        specific = { type: EventDataTypes.Message, msg: '' }
    }

    return { ...base, ...specific, ...overrides } as EventModel
  }

  function buildPayloadForTrigger(triggerType: TriggerType, options?: TestSingleActionOptions) {
    const liveVars = {
      ...buildLiveVariables(),
      ...(options?.mockCheckIn?.elapsedMinutes !== undefined
        ? { elapsedMinutes: options.mockCheckIn.elapsedMinutes, isLive: true }
        : {}),
    }
    let event: EventModel | null = null
    let extraVars: Record<string, unknown> = { live: liveVars }
    let skipUserFilters = false

    if (triggerType === TriggerType.POINT_REDEEM) {
      const order = normalizePointRedeemEvent({
        OrderId: 99999,
        GoodsId: 1,
        GoodsName: '测试整活道具',
        GoodsType: 0,
        Count: 1,
        Point: 100,
        IsFree: false,
        BuyerName: options?.mockEvent?.uname || '测试用户',
        BuyerUid: options?.mockEvent?.uid || 10000,
        BuyerOpenId: 'test-open-id',
        Remark: '测试下单备注',
        SelectedSubItems: ['默认款式'],
        Timestamp: Date.now(),
        ...options?.mockPointOrder,
      })
      event = {
        ...buildDefaultMockEvent(TriggerType.GIFT, options?.mockEvent),
        uname: order.buyerName,
        uid: order.buyerUid,
        msg: order.goodsName,
        num: order.count,
        price: order.point,
      }
      extraVars = { pointOrder: order, live: liveVars }
    } else if (triggerType === TriggerType.SONG_REQUEST || triggerType === TriggerType.SONG_START) {
      const mockSong = buildMockSongRequestEvent({
        requester: options?.mockEvent?.uname || '测试观众',
        requesterUid: options?.mockEvent?.uid || 10000,
        ...options?.mockSong,
      })
      event = {
        ...buildDefaultMockEvent(TriggerType.DANMAKU, options?.mockEvent),
        uname: mockSong.requester,
        uid: mockSong.requesterUid,
        msg: mockSong.name,
      }
      extraVars = { song: mockSong, live: liveVars }
    } else if (triggerType === TriggerType.QUEUE_JOIN || triggerType === TriggerType.QUEUE_NEXT_BATCH) {
      const mockQueue = buildMockQueueEvent({
        userName: options?.mockEvent?.uname || '测试观众A',
        uid: options?.mockEvent?.uid || 10000,
        ...options?.mockQueue,
      })
      event = {
        ...buildDefaultMockEvent(TriggerType.DANMAKU, options?.mockEvent),
        uname: mockQueue.userName,
        uid: mockQueue.uid,
        msg: mockQueue.content,
      }
      extraVars = { queue: mockQueue, live: liveVars }
      skipUserFilters = triggerType === TriggerType.QUEUE_NEXT_BATCH
    } else if (triggerType === TriggerType.CHECK_IN_SUCCESS || triggerType === TriggerType.CHECK_IN_DUPLICATE) {
      const checkin = buildMockCheckInData({
        isDuplicate: triggerType === TriggerType.CHECK_IN_DUPLICATE,
        success: triggerType === TriggerType.CHECK_IN_SUCCESS,
        points: options?.mockCheckIn?.points ?? 20,
        consecutiveDays: options?.mockCheckIn?.consecutiveDays ?? 5,
        todayRank: options?.mockCheckIn?.todayRank ?? 3,
      })
      event = buildDefaultMockEvent(triggerType, options?.mockEvent)
      extraVars = { checkin, live: liveVars }
    } else if (LIFECYCLE_TRIGGER_TYPES.has(triggerType)) {
      extraVars = {
        live: liveVars,
        system: buildSystemMockVariables(triggerType),
      }
      skipUserFilters = true
    } else if (triggerType === TriggerType.SCHEDULED || triggerType === TriggerType.MANUAL_SHORTCUT) {
      extraVars = {
        live: liveVars,
        manual: { source: 'test', eventKey: '' },
      }
      skipUserFilters = true
    } else {
      event = buildDefaultMockEvent(triggerType, options?.mockEvent)
      extraVars = { live: liveVars }
    }

    return { event, extraVars, skipUserFilters }
  }

  /**
   * 单条规则沙盒测试（异步返回完整步骤轨迹 StepTrace[]）
   */
  async function testSingleAction(
    rule: AutoActionRule,
    options?: TestSingleActionOptions,
  ): Promise<RuleExecutionResult> {
    const dryRun = options?.dryRun ?? true
    const effectiveRoomId = roomId.value || 10000
    const { event, extraVars, skipUserFilters } = buildPayloadForTrigger(rule.triggerType, options)

    // 真实触发前做基础连通性提示
    if (!dryRun) {
      const actionTypes = collectStepActionTypes(rule.steps)
      const needsBili =
        actionTypes.includes(ActionType.SEND_DANMAKU) || actionTypes.includes(ActionType.SEND_PRIVATE_MSG)
      if (needsBili) {
        const biliCookie = useBiliCookie()
        if (biliCookie.danmakuCredentialIssue) {
          return {
            ruleId: rule.id,
            ruleName: rule.name,
            matched: true,
            executed: false,
            error: biliCookie.danmakuCredentialIssue,
            stoppedPropagation: false,
            traces: [],
          }
        }
        if (!roomId.value && actionTypes.includes(ActionType.SEND_DANMAKU)) {
          return {
            ruleId: rule.id,
            ruleName: rule.name,
            matched: true,
            executed: false,
            error: '尚未绑定直播间 ID，无法发送弹幕',
            stoppedPropagation: false,
            traces: [],
          }
        }
      }
      if (actionTypes.some((t) => VTS_ACTION_TYPES.has(t))) {
        if (!canUseVts()) {
          return {
            ruleId: rule.id,
            ruleName: rule.name,
            matched: true,
            executed: false,
            error: 'VTS 动作仅在桌面客户端中可执行',
            stoppedPropagation: false,
            traces: [],
          }
        }
        if (!useVtsStore().connected) {
          return {
            ruleId: rule.id,
            ruleName: rule.name,
            matched: true,
            executed: false,
            error: 'VTube Studio 未连接',
            stoppedPropagation: false,
            traces: [],
          }
        }
      }
    }

    return executeSingleRule(rule, {
      event,
      roomId: effectiveRoomId,
      runtimeState: runtimeState.value,
      handlers: scheduledHandlers,
      extraVars,
      dryRun,
      isTest: true,
      skipUserFilters,
    })
  }

  /**
   * 按触发类型批量派发模拟事件
   */
  async function triggerTestActionByType(triggerType: TriggerType, testUid?: number) {
    if (!enabledTriggerTypes.value[triggerType]) {
      toast.warning('该触发类型的总开关当前已关闭，请先开启后再测试')
      return
    }

    const activeRules = autoActions.value.filter((a) => a.triggerType === triggerType && a.enabled)
    if (activeRules.length === 0) {
      toast.warning('当前分类下没有已启用的规则可供测试')
      return
    }

    const { event, extraVars, skipUserFilters } = buildPayloadForTrigger(triggerType, {
      mockEvent: {
        uid: testUid || 10000,
        guard_level: Math.floor(Math.random() * 3) + 1,
        fans_medal_level: Math.floor(Math.random() * 30) + 1,
        ...(triggerType === TriggerType.SUPER_CHAT ? { price: Math.floor(Math.random() * 100) + 30 } : {}),
      },
    })

    await dispatchTrigger(triggerType, event, extraVars, { skipUserFilters, isTest: true })
    toast.success(`已向 ${activeRules.length} 条启用规则派发测试事件`)
  }

  return { testSingleAction, triggerTestActionByType }
}
