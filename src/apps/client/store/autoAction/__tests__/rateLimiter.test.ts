import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { EventModel } from '@/api/client-types'

vi.mock('@/apps/client/store/useBiliCookie', () => ({
  useBiliCookie: () => ({ isCookieValid: true }),
}))
vi.mock('@/apps/client/store/useVtsStore', () => ({
  useVtsStore: () => ({ connected: false }),
}))
vi.mock('@/shared/config', () => ({ isTauri: () => false, canUseVts: () => false }))
vi.mock('../utils/historyLogger', () => ({
  logCommandHistory: vi.fn(async () => {}),
  logDanmakuHistory: vi.fn(async () => {}),
  logPrivateMsgHistory: vi.fn(async () => {}),
  HistoryType: { DANMAKU: 'danmaku', PRIVATE_MSG: 'privateMsg', COMMAND: 'command' },
}))

const { executeSingleRule } = await import('../flowEngine')
const { createActionStep, createDefaultRule } = await import('../migration')
const { resetRateLimiterForTest, setAutoActionRateLimit } = await import('../stepExecutor')
const { ActionType, TriggerType } = await import('../types')
const { createDefaultRuntimeState } = await import('../utils')

function makeRule(id: string) {
  const rule = createDefaultRule(TriggerType.DANMAKU)
  rule.id = id
  rule.name = 'rate-limit test'
  rule.triggerConfig.keywords = ['hi']
  rule.policy.cooldownMode = 'none'
  const step = createActionStep(ActionType.SEND_DANMAKU)
  step.template = 'msg'
  rule.steps = [step]
  return rule
}

function makeEvent(): EventModel {
  return { uid: 1, uname: 'test', msg: 'hi', num: 1, price: 0 } as EventModel
}

describe('configurable rate limiter', () => {
  let sendCount = 0
  const sendHandler = vi.fn(async () => {
    sendCount++
    return true
  })

  beforeEach(() => {
    sendCount = 0
    sendHandler.mockClear()
    resetRateLimiterForTest()
    setAutoActionRateLimit({ enabled: true, maxDanmakuPerMinute: 12 })
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
    setAutoActionRateLimit({ enabled: true, maxDanmakuPerMinute: 12 })
  })

  it('defaults to 12 sends per minute and resets after window slides', async () => {
    const state = createDefaultRuntimeState()
    for (let i = 0; i < 15; i++) {
      await executeSingleRule(makeRule(`a-${i}`), {
        event: makeEvent(),
        roomId: 100,
        runtimeState: state,
        handlers: { sendLiveDanmaku: sendHandler },
      })
    }
    expect(sendCount).toBe(12)

    await vi.advanceTimersByTimeAsync(61_000)

    await executeSingleRule(makeRule('after'), {
      event: makeEvent(),
      roomId: 100,
      runtimeState: state,
      handlers: { sendLiveDanmaku: sendHandler },
    })
    expect(sendCount).toBe(13)
  })

  it('respects custom maxDanmakuPerMinute and disable flag', async () => {
    const state = createDefaultRuntimeState()
    setAutoActionRateLimit({ enabled: true, maxDanmakuPerMinute: 3 })
    for (let i = 0; i < 5; i++) {
      await executeSingleRule(makeRule(`c-${i}`), {
        event: makeEvent(),
        roomId: 100,
        runtimeState: state,
        handlers: { sendLiveDanmaku: sendHandler },
      })
    }
    expect(sendCount).toBe(3)

    setAutoActionRateLimit({ enabled: false, maxDanmakuPerMinute: 3 })
    await executeSingleRule(makeRule('unlimited'), {
      event: makeEvent(),
      roomId: 100,
      runtimeState: state,
      handlers: { sendLiveDanmaku: sendHandler },
    })
    expect(sendCount).toBe(4)
  })
})
