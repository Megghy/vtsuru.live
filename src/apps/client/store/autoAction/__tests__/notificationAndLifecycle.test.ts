import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  sendCustomClientNotification: vi.fn(async () => {}),
  publishOBSNotification: vi.fn(async () => {}),
  speakText: vi.fn(async () => {}),
  logCommandHistory: vi.fn(async () => {}),
  logDanmakuHistory: vi.fn(async () => {}),
  logPrivateMsgHistory: vi.fn(async () => {}),
}))

vi.mock('@/apps/client/data/notification', () => ({
  sendCustomClientNotification: mocks.sendCustomClientNotification,
}))
vi.mock('@/domains/danmaku/useOBSNotification', () => ({
  useOBSNotification: () => ({ publish: mocks.publishOBSNotification }),
}))
vi.mock('@/domains/danmaku/useSpeechService', () => ({
  useSpeechService: () => ({ speakText: mocks.speakText }),
}))
vi.mock('@/apps/client/store/useBiliCookie', () => ({
  useBiliCookie: () => ({ isCookieValid: true, danmakuCredentialIssue: null }),
}))
vi.mock('@/apps/client/store/useVtsStore', () => ({
  useVtsStore: () => ({ connected: false }),
}))
vi.mock('@/shared/config', () => ({ isTauri: () => false, canUseVts: () => false }))
vi.mock('../utils/historyLogger', () => ({
  logCommandHistory: mocks.logCommandHistory,
  logDanmakuHistory: mocks.logDanmakuHistory,
  logPrivateMsgHistory: mocks.logPrivateMsgHistory,
}))

import { dispatchRulesForEvent, executeSingleRule } from '../flowEngine'
import { createActionStep, createDefaultRule } from '../migration'
import { ActionType, TriggerType } from '../types'
import { createDefaultRuntimeState } from '../utils'

describe('notification, OBS notify, TTS, webhook & lifecycle rules', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('executes SEND_NOTIFICATION with rendered title & body', async () => {
    const rule = createDefaultRule(TriggerType.LIVE_START)
    rule.name = '开播提醒'
    const step = createActionStep(ActionType.SEND_NOTIFICATION, TriggerType.LIVE_START)
    step.template = '房间 {{live.roomId}} 已开播：{{live.title}}'
    step.config.notificationTitle = '直播状态：{{system.event}}'
    rule.steps = [step]

    const res = await executeSingleRule(rule, {
      event: null,
      roomId: 88888,
      runtimeState: createDefaultRuntimeState(),
      handlers: {},
      extraVars: {
        live: { isLive: true, roomId: 88888, title: '歌回测试', areaName: '虚拟主播', startTime: Date.now(), elapsedMinutes: 0 },
        system: { event: 'live_start', reason: '已开播' },
      },
      skipUserFilters: true,
    })

    expect(res.executed).toBe(true)
    expect(mocks.sendCustomClientNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        title: '直播状态：live_start',
        body: '房间 88888 已开播：歌回测试',
      }),
    )
  })

  it('executes OBS_NOTIFY and SPEAK_TTS in a multi-step rule', async () => {
    const rule = createDefaultRule(TriggerType.SUPER_CHAT)
    const obsStep = createActionStep(ActionType.OBS_NOTIFY)
    obsStep.template = '{{user.name}}：{{sc.message}}'
    obsStep.config.obsNotifyTitle = '收到 {{sc.price}} 元 SC'
    obsStep.config.obsNotifyType = 'success'

    const ttsStep = createActionStep(ActionType.SPEAK_TTS)
    ttsStep.template = '感谢 {{user.name}} 的醒目留言 {{sc.message}}'

    rule.steps = [obsStep, ttsStep]

    const res = await executeSingleRule(rule, {
      event: { uid: 7, uname: '小花', msg: '加油！', price: 50 } as any,
      roomId: 100,
      runtimeState: createDefaultRuntimeState(),
      handlers: {},
    })

    expect(res.executed).toBe(true)
    expect(mocks.publishOBSNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        Title: '收到 50 元 SC',
        Message: '小花：加油！',
        Type: 'success',
      }),
    )
    expect(mocks.speakText).toHaveBeenCalledWith('感谢 小花 的醒目留言 加油！')
  })

  it('evaluates logicalExpression even when event is null (lifecycle/scheduled)', async () => {
    const rule = createDefaultRule(TriggerType.LIVE_START)
    rule.policy.logicalExpression = 'live.title.includes("歌回")'
    const step = createActionStep(ActionType.SEND_NOTIFICATION, TriggerType.LIVE_START)
    step.template = '歌回开始了'
    step.config.notificationTitle = '提示'
    rule.steps = [step]

    await dispatchRulesForEvent({
      rules: [rule],
      triggerType: TriggerType.LIVE_START,
      event: null,
      roomId: 100,
      isLive: true,
      isTianXuanActive: false,
      runtimeState: createDefaultRuntimeState(),
      handlers: {},
      extraVars: { live: { isLive: true, roomId: 100, title: '杂谈回' } },
      skipUserFilters: true,
    })
    expect(mocks.sendCustomClientNotification).not.toHaveBeenCalled()

    await dispatchRulesForEvent({
      rules: [rule],
      triggerType: TriggerType.LIVE_START,
      event: null,
      roomId: 100,
      isLive: true,
      isTianXuanActive: false,
      runtimeState: createDefaultRuntimeState(),
      handlers: {},
      extraVars: { live: { isLive: true, roomId: 100, title: '周五歌回' } },
      skipUserFilters: true,
    })
    expect(mocks.sendCustomClientNotification).toHaveBeenCalledTimes(1)
  })

  it('executes SEND_WEBHOOK with rendered JSON body', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      status: 200,
      text: async () => 'ok',
    } as any)

    const rule = createDefaultRule(TriggerType.COOKIE_INVALID)
    const step = createActionStep(ActionType.SEND_WEBHOOK)
    step.config.webhookUrl = 'https://hooks.example.com/notify'
    step.config.webhookMethod = 'POST'
    step.config.webhookBodyTemplate = '{"reason":"{{system.reason}}"}'
    rule.steps = [step]

    const res = await executeSingleRule(rule, {
      event: null,
      roomId: 100,
      runtimeState: createDefaultRuntimeState(),
      handlers: {},
      extraVars: { system: { event: 'cookie_invalid', reason: '凭证过期' } },
      skipUserFilters: true,
    })

    expect(res.executed).toBe(true)
    expect(fetchSpy).toHaveBeenCalledWith(
      'https://hooks.example.com/notify',
      expect.objectContaining({
        method: 'POST',
        body: '{"reason":"凭证过期"}',
      }),
    )
  })
})
