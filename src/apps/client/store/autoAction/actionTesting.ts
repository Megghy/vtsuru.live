import type { Ref } from 'vue'
import { toast } from 'vue-sonner'

import type { EventModel } from '@/api/client-types'
import { EventDataTypes } from '@/api/generated/model'
import { canUseVts } from '@/shared/config'

import { useBiliCookie } from '../useBiliCookie'
import { useVtsStore } from '../useVtsStore'
import { checkUserFilters, executeActions, processTemplate } from './actionUtils'
import { evaluateTemplateExpressions } from './expressionEvaluator'
import { matchesDanmakuTrigger } from './modules/autoReply'
import { matchesEnterTrigger } from './modules/entryWelcome'
import { matchesGiftTrigger } from './modules/giftThank'
import { matchesGuardTrigger, pickGuardGiftCode } from './modules/guardPm'
import type { PointOrderRedeemedHubEvent } from './modules/pointRedeem'
import { matchesPointRedeemTrigger, normalizePointRedeemEvent, usePointRedeem } from './modules/pointRedeem'
import { buildMockQueueEvent, useQueueAutoAction } from './modules/queue'
import { buildMockSongRequestEvent, useSongRequestAutoAction } from './modules/songRequest'
import { matchesSuperChatTrigger } from './modules/superChatThank'
import type { AutoActionItem, RuntimeState, SingleActionTestResult } from './types.js'
import { ActionType, LIFECYCLE_TRIGGER_TYPES, OBS_ACTION_TYPES, TriggerType, VTS_ACTION_TYPES } from './types.js'
import { buildExecutionContext, evaluateExpression, validateLogicalExpression } from './utils'
export function createActionTesting({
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
}: {
  roomId: Ref<number | undefined>
  scheduledHandlers: Parameters<typeof executeActions>[5]
  dispatchLifecycleTrigger: (type: TriggerType, variables: Record<string, unknown>, isTest?: boolean) => void
  buildLiveVariables: () => Record<string, unknown>
  buildSystemMockVariables: (triggerType: TriggerType) => Record<string, unknown>
  pointRedeemModule: ReturnType<typeof usePointRedeem>
  songRequestModule: ReturnType<typeof useSongRequestAutoAction>
  queueAutoActionModule: ReturnType<typeof useQueueAutoAction>
  processEvent: (event: EventModel, triggerType: TriggerType, isTest?: boolean) => void
  autoActions: Ref<AutoActionItem[]>
  runtimeState: Ref<RuntimeState>
  enabledTriggerTypes: Ref<Record<TriggerType, boolean>>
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
      default:
        specific = { type: EventDataTypes.Message, msg: '' }
    }

    return { ...base, ...specific, ...overrides } as EventModel
  }

  /**
   * 单条规则沙盒测试（支持 Dry-Run 模拟匹配与渲染预览，以及真实触发执行）
   */
  function testSingleAction(
    action: AutoActionItem,
    options?: {
      dryRun?: boolean
      mockEvent?: Partial<EventModel>
      mockPointOrder?: Partial<PointOrderRedeemedHubEvent>
    },
  ): SingleActionTestResult {
    const dryRun = options?.dryRun ?? true
    const triggerType = action.triggerType
    const effectiveRoomId = roomId.value || 10000

    let event: EventModel | null = null
    let extraVars: Record<string, unknown> | undefined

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
      extraVars = { pointOrder: order, live: buildLiveVariables() }
    } else if (triggerType === TriggerType.SONG_REQUEST || triggerType === TriggerType.SONG_START) {
      const mockSong = buildMockSongRequestEvent({
        requester: options?.mockEvent?.uname || '测试观众',
        requesterUid: options?.mockEvent?.uid || 10000,
      })
      event = {
        ...buildDefaultMockEvent(TriggerType.DANMAKU, options?.mockEvent),
        uname: mockSong.requester,
        uid: mockSong.requesterUid,
        msg: mockSong.name,
      }
      extraVars = { song: mockSong, live: buildLiveVariables() }
    } else if (triggerType === TriggerType.QUEUE_JOIN || triggerType === TriggerType.QUEUE_NEXT_BATCH) {
      const mockQueue = buildMockQueueEvent({
        userName: options?.mockEvent?.uname || '测试观众A',
        uid: options?.mockEvent?.uid || 10000,
      })
      event = {
        ...buildDefaultMockEvent(TriggerType.DANMAKU, options?.mockEvent),
        uname: mockQueue.userName,
        uid: mockQueue.uid,
        msg: mockQueue.content,
      }
      extraVars = { queue: mockQueue, live: buildLiveVariables() }
    } else if (LIFECYCLE_TRIGGER_TYPES.has(triggerType)) {
      extraVars = {
        live: buildLiveVariables(),
        system: buildSystemMockVariables(triggerType),
      }
    } else if (triggerType !== TriggerType.SCHEDULED) {
      event = buildDefaultMockEvent(triggerType, options?.mockEvent)
      extraVars = { live: buildLiveVariables() }
    } else {
      extraVars = { live: buildLiveVariables() }
    }

    // 1. 触发条件校验
    if (event) {
      if (triggerType === TriggerType.DANMAKU && !matchesDanmakuTrigger(action, event.msg || '')) {
        return { matched: false, reason: '弹幕内容未命中关键词或命中了屏蔽词', executed: false }
      }
      if (triggerType === TriggerType.GIFT && !matchesGiftTrigger(action, event)) {
        return { matched: false, reason: '礼物被过滤规则拦截（免费/黑名单/白名单/最低价值）', executed: false }
      }
      if (triggerType === TriggerType.ENTER && !matchesEnterTrigger(action, event)) {
        return { matched: false, reason: '入场用户未满足筛选条件（黑/白名单、大航海或勋章等级）', executed: false }
      }
      if (triggerType === TriggerType.SUPER_CHAT && !matchesSuperChatTrigger(action, event)) {
        return { matched: false, reason: 'SC 金额不在设定的价格区间内', executed: false }
      }
      if (triggerType === TriggerType.GUARD && !matchesGuardTrigger(action, event)) {
        return { matched: false, reason: '上舰等级未包含在目标大航海等级内', executed: false }
      }
      if (triggerType === TriggerType.POINT_REDEEM && extraVars?.pointOrder) {
        if (!matchesPointRedeemTrigger(action, extraVars.pointOrder as ReturnType<typeof normalizePointRedeemEvent>)) {
          return { matched: false, reason: '兑换商品未满足过滤条件（免费/商品 ID/名称关键词）', executed: false }
        }
      }
      if (!checkUserFilters(action, event)) {
        return { matched: false, reason: '用户未满足通用筛选（佩戴粉丝勋章或大航海要求）', executed: false }
      }
    }

    // 2. 构建沙盒上下文（dryRun 读取只读隔离，不污染真实存储）
    const context = buildExecutionContext(event, effectiveRoomId, triggerType, extraVars, { dryRun: true })
    if (triggerType === TriggerType.GUARD && event && context.variables.guard) {
      const picked = pickGuardGiftCode(action, event.guard_level)
      if (picked) {
        context.variables.guard.giftCode = picked.code
        context.variables.guard.selectedGiftCode = picked
      }
    }

    // 3. 逻辑表达式校验与求值
    if (action.logicalExpression?.trim()) {
      const syntaxErr = validateLogicalExpression(action.logicalExpression)
      if (syntaxErr) {
        return { matched: false, reason: `逻辑表达式语法错误：${syntaxErr}`, executed: false, error: syntaxErr }
      }
      if (event && !evaluateExpression(action.logicalExpression, context)) {
        return { matched: false, reason: '高级逻辑表达式返回 false，规则被跳过', executed: false }
      }
    }

    // 4. 模板渲染预览
    const needsTemplate =
      action.actionType === ActionType.SEND_DANMAKU || action.actionType === ActionType.SEND_PRIVATE_MSG
    let renderedText: string | undefined
    if (needsTemplate) {
      const rendered = processTemplate(action, context, { useRandomTemplate: true })
      if (!rendered) {
        return { matched: false, reason: '模板内容为空，无法生成消息', executed: false }
      }
      renderedText = rendered
    } else if (action.actionType === ActionType.SEND_NOTIFICATION) {
      const rawTitle = action.actionConfig.notificationTitle?.trim()
      const title = rawTitle ? evaluateTemplateExpressions(rawTitle, context).trim() : action.name || '自动提醒'
      const body = processTemplate(action, context, { useRandomTemplate: true, defaultValue: '' })?.trim() ?? ''
      if (!title && !body) {
        return { matched: false, reason: '通知标题与正文不能同时为空', executed: false }
      }
      renderedText = `[${title}] ${body}`.trim()
    } else if (action.actionType === ActionType.OBS_NOTIFY) {
      const body = processTemplate(action, context, { useRandomTemplate: true })?.trim()
      if (!body) {
        return { matched: false, reason: 'OBS 浮窗通知内容不能为空', executed: false }
      }
      const rawTitle = action.actionConfig.obsNotifyTitle?.trim()
      const title = rawTitle ? evaluateTemplateExpressions(rawTitle, context).trim() : action.name || '直播提醒'
      renderedText = `[OBS 通知] ${title}: ${body}`
    } else if (action.actionType === ActionType.SPEAK_TTS) {
      const text = processTemplate(action, context, { useRandomTemplate: true })?.trim()
      if (!text) {
        return { matched: false, reason: 'TTS 语音播报内容不能为空', executed: false }
      }
      renderedText = `朗读：${text}`
    } else if (action.actionType === ActionType.SEND_WEBHOOK) {
      const rawUrl = action.actionConfig.webhookUrl?.trim()
      if (!rawUrl) {
        return { matched: false, reason: '尚未配置 Webhook URL', executed: false }
      }
      const renderedUrl = evaluateTemplateExpressions(rawUrl, context).trim()
      renderedText = `${action.actionConfig.webhookMethod ?? 'POST'} ${renderedUrl}`
    } else if (action.actionType === ActionType.PLAY_AUDIO) {
      renderedText = action.actionConfig.audioSource ? `播放音效：${action.actionConfig.audioSource}` : '未配置音效来源'
      if (!action.actionConfig.audioSource) {
        return { matched: false, reason: '尚未配置音效文件路径或 URL', executed: false }
      }
    } else if (action.actionType === ActionType.PNGTUBER_EXPRESSION) {
      renderedText = `切换 PNGtuber 表情：${action.actionConfig.pngtuberExpressionId || '未选择'} (${action.actionConfig.pngtuberDurationMs ?? 5000}ms)`
    } else if (OBS_ACTION_TYPES.has(action.actionType)) {
      renderedText = `触发 OBS 动作：${action.actionType}`
    } else if (VTS_ACTION_TYPES.has(action.actionType)) {
      renderedText = `触发 VTS 动作：${action.actionType}`
    }

    if (dryRun) {
      return { matched: true, renderedText, executed: false }
    }

    // 5. 真实触发前置检查
    if (needsTemplate) {
      const biliCookie = useBiliCookie()
      if (biliCookie.danmakuCredentialIssue) {
        return { matched: true, renderedText, executed: false, error: biliCookie.danmakuCredentialIssue }
      }
      if (!roomId.value && action.actionType === ActionType.SEND_DANMAKU) {
        return { matched: true, renderedText, executed: false, error: '尚未绑定直播间 ID，无法发送弹幕' }
      }
    } else if (VTS_ACTION_TYPES.has(action.actionType)) {
      if (!canUseVts()) {
        return { matched: true, renderedText, executed: false, error: 'VTS 动作仅在桌面客户端中可执行' }
      }
      if (!useVtsStore().connected) {
        return { matched: true, renderedText, executed: false, error: 'VTube Studio 未连接' }
      }
    }

    executeActions([action], event, triggerType, effectiveRoomId, runtimeState.value, scheduledHandlers, {
      isTest: true,
      customContextBuilder: (ev, rid, tt, act) => {
        const realCtx = buildExecutionContext(ev, rid, tt, extraVars)
        if (tt === TriggerType.GUARD && ev && realCtx.variables.guard) {
          const picked = pickGuardGiftCode(act, ev.guard_level)
          if (picked) {
            realCtx.variables.guard.giftCode = picked.code
            realCtx.variables.guard.selectedGiftCode = picked
          }
        }
        return realCtx
      },
    })

    return { matched: true, renderedText, executed: true }
  }

  /**
   * 手动触发指定类型的测试逻辑
   */
  function triggerTestActionByType(triggerType: TriggerType, testUid?: number) {
    if (!enabledTriggerTypes.value[triggerType]) {
      toast.warning('该触发类型的总开关当前已关闭，请先开启后再测试')
      return
    }

    const actionsToTest = autoActions.value.filter(
      (a) => a.triggerType === triggerType && a.enabled && enabledTriggerTypes.value[triggerType],
    )

    if (actionsToTest.length === 0) {
      toast.warning('当前分类下没有已启用的规则可供测试')
      return
    }

    const needsCookie = actionsToTest.some(
      (a) => a.actionType === ActionType.SEND_DANMAKU || a.actionType === ActionType.SEND_PRIVATE_MSG,
    )
    const credentialIssue = useBiliCookie().danmakuCredentialIssue
    if (needsCookie && credentialIssue) {
      toast.error(`当前分类包含发弹幕/私信规则：${credentialIssue}`)
      return
    }

    if (triggerType === TriggerType.POINT_REDEEM) {
      const testPayload: PointOrderRedeemedHubEvent = {
        OrderId: 99999,
        GoodsId: 1,
        GoodsName: '测试整活道具',
        GoodsType: 0,
        Count: 1,
        Point: 100,
        IsFree: false,
        BuyerName: '测试用户',
        BuyerUid: testUid || 10000,
        BuyerOpenId: 'test-open-id',
        Remark: '测试下单备注',
        SelectedSubItems: ['默认款式'],
        Timestamp: Date.now(),
      }
      pointRedeemModule.processPointRedeem(testPayload, autoActions.value, runtimeState.value, true)
      toast.success('已发送积分兑换测试事件')
      return
    }

    if (triggerType === TriggerType.SONG_REQUEST || triggerType === TriggerType.SONG_START) {
      const mockSong = buildMockSongRequestEvent({
        requesterUid: testUid || 10000,
      })
      songRequestModule.processSongRequestTrigger(triggerType, mockSong, autoActions.value, runtimeState.value, true)
      toast.success(triggerType === TriggerType.SONG_REQUEST ? '已发送收到点歌测试事件' : '已发送开始演唱测试事件')
      return
    }

    if (triggerType === TriggerType.QUEUE_JOIN || triggerType === TriggerType.QUEUE_NEXT_BATCH) {
      const mockQueue = buildMockQueueEvent({
        uid: testUid || 10000,
      })
      queueAutoActionModule.processQueueTrigger(triggerType, mockQueue, autoActions.value, runtimeState.value, true)
      toast.success(triggerType === TriggerType.QUEUE_JOIN ? '已发送观众入队测试事件' : '已发送新一队上车测试事件')
      return
    }

    if (LIFECYCLE_TRIGGER_TYPES.has(triggerType)) {
      dispatchLifecycleTrigger(triggerType, buildSystemMockVariables(triggerType), true)
      toast.success(`已触发 ${actionsToTest.length} 条状态规则的测试执行`)
      return
    }

    if (triggerType === TriggerType.SCHEDULED) {
      if (!roomId.value) {
        toast.warning('尚未获取到直播间 ID，无法触发定时消息')
        return
      }
      executeActions(
        [actionsToTest[0]],
        null,
        TriggerType.SCHEDULED,
        roomId.value,
        runtimeState.value,
        scheduledHandlers,
        {
          isTest: true,
        },
      )
      toast.success(`已触发定时规则「${actionsToTest[0].name || '未命名'}」`)
      return
    }

    const testEvent = buildDefaultMockEvent(triggerType, {
      uid: testUid || 10000,
      guard_level: Math.floor(Math.random() * 3) + 1,
      fans_medal_level: Math.floor(Math.random() * 30) + 1,
      ...(triggerType === TriggerType.SUPER_CHAT ? { price: Math.floor(Math.random() * 100) + 30 } : {}),
    })
    processEvent(testEvent, triggerType, true)
    toast.success(`已向 ${actionsToTest.length} 条启用规则发送测试事件`)
  }

  return { testSingleAction, triggerTestActionByType }
}
