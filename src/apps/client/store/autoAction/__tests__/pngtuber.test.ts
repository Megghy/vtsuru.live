import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { EventModel } from '@/api/client-types'

const mocks = vi.hoisted(() => ({ switchExpression: vi.fn(), history: vi.fn() }))
vi.mock('../../usePngtuberDriver', () => ({ usePngtuberDriver: () => ({ switchExpression: mocks.switchExpression }) }))
vi.mock('../../useBiliCookie', () => ({ useBiliCookie: () => ({ isCookieValid: false }) }))
vi.mock('../../useVtsStore', () => ({ useVtsStore: () => ({}) }))
vi.mock('@/shared/config', () => ({ isTauri: () => false, canUseVts: () => false }))
vi.mock('../utils/historyLogger', () => ({
  logCommandHistory: mocks.history,
  logDanmakuHistory: vi.fn(),
  logPrivateMsgHistory: vi.fn(),
}))

import { dispatchRulesForEvent, executeSingleRule } from '../flowEngine'
import { createActionStep, createDefaultRule, createWaitStep } from '../migration'
import { ActionType, TriggerType } from '../types'
import { createDefaultRuntimeState } from '../utils'

const event = { uid: 123, uname: 'test', msg: 'hello', price: 100, num: 1, guard_level: 3 } as EventModel
const send = vi.fn(async () => true)

function makePngtuberRule(type: TriggerType) {
  const rule = createDefaultRule(type)
  rule.enabled = true
  rule.triggerConfig = { keywords: ['hello'] }
  rule.policy.cooldownMode = 'rule'
  rule.policy.cooldownSeconds = 10
  const step = createActionStep(ActionType.PNGTUBER_EXPRESSION)
  step.config = {
    pngtuberExpressionId: 'happy',
    pngtuberDurationMs: 1200,
    pngtuberChannel: 'main',
  }
  rule.steps = [step]
  return rule
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.clearAllMocks()
  mocks.switchExpression.mockResolvedValue(undefined)
  mocks.history.mockResolvedValue(undefined)
})
afterEach(() => vi.useRealTimers())

describe('PNGtuber V2 flow engine integration', () => {
  it.each([
    TriggerType.DANMAKU,
    TriggerType.GIFT,
    TriggerType.GUARD,
    TriggerType.SUPER_CHAT,
    TriggerType.FOLLOW,
    TriggerType.ENTER,
    TriggerType.SCHEDULED,
  ])('executes %s with channel/duration and records history without Bili cookie', async (type) => {
    const rule = makePngtuberRule(type)
    const state = createDefaultRuntimeState()
    await dispatchRulesForEvent({
      rules: [rule],
      triggerType: type,
      event: type === TriggerType.SCHEDULED ? null : event,
      roomId: 100,
      isLive: true,
      isTianXuanActive: false,
      runtimeState: state,
      handlers: { sendLiveDanmaku: send, sendPrivateMessage: send },
      skipUserFilters: type === TriggerType.SCHEDULED,
    })

    expect(mocks.switchExpression).toHaveBeenCalledWith('happy', 1200, 'main')
    expect(mocks.history).toHaveBeenCalledWith(
      rule.id,
      expect.any(String),
      expect.stringContaining('main'),
      true,
      undefined,
      ActionType.PNGTUBER_EXPRESSION,
      type,
    )
    expect(send).not.toHaveBeenCalled()
  })

  it('applies logicalExpression and reserves cooldown before wait step', async () => {
    const rule = makePngtuberRule(TriggerType.GIFT)
    const state = createDefaultRuntimeState()
    rule.policy.logicalExpression = 'false'
    const skipped = await executeSingleRule(rule, {
      event,
      roomId: 100,
      runtimeState: state,
      handlers: {},
    })
    expect(skipped.matched).toBe(false)
    expect(mocks.switchExpression).not.toHaveBeenCalled()

    rule.policy.logicalExpression = ''
    rule.steps = [createWaitStep(1), ...rule.steps]
    const p1 = executeSingleRule(rule, { event, roomId: 100, runtimeState: state, handlers: {} })
    const p2 = executeSingleRule(rule, { event, roomId: 100, runtimeState: state, handlers: {} })
    await vi.advanceTimersByTimeAsync(1000)
    await Promise.all([p1, p2])
    expect(mocks.switchExpression).toHaveBeenCalledTimes(1)
  })

  it('records driver failure in trace and history', async () => {
    const rule = makePngtuberRule(TriggerType.GIFT)
    mocks.switchExpression.mockRejectedValue(new Error('驱动未启动'))
    const result = await executeSingleRule(rule, {
      event,
      roomId: 1,
      runtimeState: createDefaultRuntimeState(),
      handlers: {},
      isTest: true,
    })
    expect(result.error).toContain('驱动未启动')
    expect(result.traces[0]?.status).toBe('failed')
    expect(result.traces[0]?.error).toContain('驱动未启动')
    expect(mocks.history).toHaveBeenCalledWith(
      rule.id,
      expect.any(String),
      expect.any(String),
      false,
      expect.stringContaining('驱动未启动'),
      ActionType.PNGTUBER_EXPRESSION,
      TriggerType.GIFT,
    )
  })
})
