import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { EventModel } from '@/api/client-types'

const mocks = vi.hoisted(() => ({
  sendCustomClientNotification: vi.fn(async () => {}),
  vtsSetExpression: vi.fn(async () => {}),
  obsSetFilterEnabled: vi.fn(async () => {}),
  obsSetMute: vi.fn(async () => {}),
  obsSetVolume: vi.fn(async () => {}),
  obsSetText: vi.fn(async () => {}),
}))

vi.mock('@/apps/client/data/notification', () => ({
  sendCustomClientNotification: mocks.sendCustomClientNotification,
}))
vi.mock('@/apps/client/store/useBiliCookie', () => ({
  useBiliCookie: () => ({ isCookieValid: true }),
}))
vi.mock('@/apps/client/store/useVtsStore', () => ({
  useVtsStore: () => ({
    connected: true,
    setExpression: mocks.vtsSetExpression,
  }),
}))
vi.mock('@/apps/client/store/useOBSStore', () => ({
  useOBSStore: () => ({
    obsConnected: true,
    setSourceFilterEnabled: mocks.obsSetFilterEnabled,
    setInputMute: mocks.obsSetMute,
    setInputVolume: mocks.obsSetVolume,
    setTextSourceText: mocks.obsSetText,
  }),
}))
vi.mock('@/shared/config', () => ({ isTauri: () => true, canUseVts: () => true }))
vi.mock('../utils/historyLogger', () => ({
  logCommandHistory: vi.fn(async () => {}),
  logDanmakuHistory: vi.fn(async () => {}),
  logPrivateMsgHistory: vi.fn(async () => {}),
}))

import { clearAllBatchBuffers, dispatchRulesForEvent, executeSingleRule } from '../flowEngine'
import {
  createActionStep,
  createConditionStep,
  createDefaultRule,
  createRandomStep,
  createRepeatStep,
  createSetVarStep,
  createStopStep,
  createWaitStep,
  migrateLegacyCheckInToRules,
  migrateRuleToV2,
} from '../migration'
import { clearAllPendingAutoActionTimers, resetRateLimiterForTest } from '../stepExecutor'
import { ActionType, Priority, TriggerType } from '../types'
import { createDefaultRuntimeState } from '../utils'

function makeEvent(overrides: Partial<EventModel> = {}): EventModel {
  return {
    uid: 1001,
    uname: '观众A',
    msg: '小花花',
    num: 1,
    price: 10,
    guard_level: 0,
    fans_medal_wearing_status: true,
    fans_medal_level: 10,
    ...overrides,
  } as EventModel
}

function makeDanmakuStep(template: string) {
  const s = createActionStep(ActionType.SEND_DANMAKU)
  s.template = template
  return s
}

describe('V2 FlowEngine: control flow, migration, policies & batching', () => {
  const sendDanmaku = vi.fn(async (_roomId: number, _message: string, _accountId?: string) => true)
  const sendPrivateMsg = vi.fn(async (_userId: number, _message: string, _accountId?: string) => true)

  beforeEach(() => {
    vi.clearAllMocks()
    resetRateLimiterForTest()
    clearAllPendingAutoActionTimers()
    sessionStorage.clear()
  })

  afterEach(() => {
    vi.useRealTimers()
    clearAllPendingAutoActionTimers()
  })

  it('migrates V1 rule cleanly: delay -> WaitStep, filterGiftNames -> enterUserNames, cooldown & onlyDuringLive -> policy', () => {
    const v1 = {
      id: 'legacy-1',
      name: '旧入场欢迎',
      enabled: true,
      triggerType: TriggerType.ENTER,
      actionType: ActionType.SEND_DANMAKU,
      template: '欢迎 {{user.name}}',
      priority: Priority.HIGH,
      logicalExpression: 'user.medalLevel >= 5',
      ignoreCooldown: false,
      triggerConfig: {
        onlyDuringLive: true,
        ignoreTianXuan: true,
        filterMode: 'whitelist',
        filterGiftNames: ['老粉A', '老粉B'],
        userFilterEnabled: true,
        requireMedal: true,
      },
      actionConfig: {
        delaySeconds: 2,
        cooldownSeconds: 30,
        preventRepeat: true,
      },
    }

    const v2 = migrateRuleToV2(v1)
    expect(v2.schemaVersion).toBe(2)
    expect(v2.triggerConfig.enterUserNames).toEqual(['老粉A', '老粉B'])
    expect(v2.policy.onlyDuringLive).toBe(true)
    expect(v2.policy.pauseInTianXuan).toBe(true)
    expect(v2.policy.cooldownMode).toBe('rule')
    expect(v2.policy.cooldownSeconds).toBe(30)
    expect(v2.policy.preventRepeat).toBe(true)
    expect(v2.policy.logicalExpression).toBe('user.medalLevel >= 5')
    expect(v2.steps).toHaveLength(2)
    expect(v2.steps[0].kind).toBe('wait')
    expect(v2.steps[1].kind).toBe('action')
  })

  it('migrates legacy CheckInConfig with earlyBird enabled into ConditionStep branch', () => {
    const rules = migrateLegacyCheckInToRules({
      sendReply: true,
      successAction: { template: '普通签到 {{checkin.points}}' },
      cooldownAction: { template: '今日已签' },
      earlyBird: {
        enabled: true,
        successAction: { template: '早鸟签到 {{checkin.points}}' },
      },
    })

    expect(rules).toHaveLength(2)
    expect(rules[0].triggerType).toBe(TriggerType.CHECK_IN_SUCCESS)
    expect(rules[0].steps[0].kind).toBe('condition')
    expect(rules[1].triggerType).toBe(TriggerType.CHECK_IN_DUPLICATE)
  })

  it('executes ConditionStep (if / else if / else) and records branch traces', async () => {
    const rule = createDefaultRule(TriggerType.GIFT)
    rule.policy.cooldownMode = 'none'
    const cond = createConditionStep('gift.totalPrice')
    cond.branches = [
      {
        id: 'b-high',
        label: '大额礼物',
        condition: {
          mode: 'visual',
          combinator: 'and',
          rules: [{ id: 'p1', field: 'gift.totalPrice', operator: 'gte', value: 50 }],
        },
        steps: [makeDanmakuStep('大老板 {{user.name}}!')],
      },
    ]
    cond.elseSteps = [makeDanmakuStep('谢谢 {{user.name}}')]
    rule.steps = [cond]

    const state = createDefaultRuntimeState()
    const res1 = await executeSingleRule(rule, {
      event: makeEvent({ price: 100 }),
      roomId: 100,
      runtimeState: state,
      handlers: { sendLiveDanmaku: sendDanmaku },
    })
    expect(res1.executed).toBe(true)
    expect(sendDanmaku).toHaveBeenLastCalledWith(100, '大老板 观众A!', undefined)
    expect(res1.traces[0]?.status).toBe('branch_matched')
    expect(res1.traces[0]?.detail).toContain('大额礼物')

    const res2 = await executeSingleRule(rule, {
      event: makeEvent({ price: 10 }),
      roomId: 100,
      runtimeState: state,
      handlers: { sendLiveDanmaku: sendDanmaku },
    })
    expect(sendDanmaku).toHaveBeenLastCalledWith(100, '谢谢 观众A', undefined)
    expect(res2.traces[0]?.detail).toContain('否则')
  })

  it('executes SetVarStep (increment) + ConditionStep reading vars.*', async () => {
    const rule = createDefaultRule(TriggerType.GIFT)
    rule.policy.cooldownMode = 'none'

    const setVar = createSetVarStep()
    setVar.scope = 'runtime'
    setVar.operation = 'increment'
    setVar.key = 'gift_counter'
    setVar.value = 1

    const cond = createConditionStep('vars.gift_counter')
    cond.branches = [
      {
        id: 'b-egg',
        label: '第3个彩蛋',
        condition: {
          mode: 'visual',
          combinator: 'and',
          rules: [{ id: 'p1', field: 'vars.gift_counter', operator: 'eq', value: 3 }],
        },
        steps: [makeDanmakuStep('彩蛋触发！第 {{js: getData("gift_counter")}} 个')],
      },
    ]
    cond.elseSteps = []

    rule.steps = [setVar, cond]

    const state = createDefaultRuntimeState()
    for (let i = 0; i < 3; i++) {
      await executeSingleRule(rule, {
        event: makeEvent(),
        roomId: 100,
        runtimeState: state,
        handlers: { sendLiveDanmaku: sendDanmaku },
      })
    }
    expect(sendDanmaku).toHaveBeenCalledTimes(1)
    expect(sendDanmaku).toHaveBeenCalledWith(100, '彩蛋触发！第 3 个', undefined)
  })

  it('executes RandomStep weighted branch deterministically when Math.random is stubbed', async () => {
    const rule = createDefaultRule(TriggerType.DANMAKU)
    rule.triggerConfig.keywords = ['抽签']
    rule.policy.cooldownMode = 'none'
    const rand = createRandomStep()
    rand.branches = [
      { id: 'r1', label: 'A', weight: 70, steps: [makeDanmakuStep('抽中A')] },
      { id: 'r2', label: 'B', weight: 30, steps: [makeDanmakuStep('抽中B')] },
    ]
    rule.steps = [rand]

    vi.spyOn(Math, 'random').mockReturnValue(0.85)
    await executeSingleRule(rule, {
      event: makeEvent({ msg: '抽签' }),
      roomId: 100,
      runtimeState: createDefaultRuntimeState(),
      handlers: { sendLiveDanmaku: sendDanmaku },
    })
    expect(sendDanmaku).toHaveBeenCalledWith(100, '抽中B', undefined)
  })

  it('supports per-user cooldown independently from other users', async () => {
    const rule = createDefaultRule(TriggerType.DANMAKU)
    rule.triggerConfig.keywords = ['小花花']
    rule.policy.cooldownMode = 'user'
    rule.policy.cooldownSeconds = 60
    rule.steps = [makeDanmakuStep('回复 {{user.name}}')]

    const state = createDefaultRuntimeState()
    await executeSingleRule(rule, {
      event: makeEvent({ uid: 1, uname: '甲' }),
      roomId: 100,
      runtimeState: state,
      handlers: { sendLiveDanmaku: sendDanmaku },
    })
    await executeSingleRule(rule, {
      event: makeEvent({ uid: 1, uname: '甲' }),
      roomId: 100,
      runtimeState: state,
      handlers: { sendLiveDanmaku: sendDanmaku },
    })
    await executeSingleRule(rule, {
      event: makeEvent({ uid: 2, uname: '乙' }),
      roomId: 100,
      runtimeState: state,
      handlers: { sendLiveDanmaku: sendDanmaku },
    })

    expect(sendDanmaku).toHaveBeenCalledTimes(2)
    expect(sendDanmaku).toHaveBeenNthCalledWith(1, 100, '回复 甲', undefined)
    expect(sendDanmaku).toHaveBeenNthCalledWith(2, 100, '回复 乙', undefined)
  })

  it('supports stopPropagation and StopStep blocking lower priority rules', async () => {
    const high = createDefaultRule(TriggerType.DANMAKU)
    high.id = 'high'
    high.triggerConfig.keywords = ['测试']
    high.policy.priority = Priority.HIGH
    high.policy.stopPropagation = true
    high.steps = [makeDanmakuStep('高优命中')]

    const low = createDefaultRule(TriggerType.DANMAKU)
    low.id = 'low'
    low.triggerConfig.keywords = ['测试']
    low.policy.priority = Priority.LOW
    low.steps = [makeDanmakuStep('低优兜底')]

    await dispatchRulesForEvent({
      rules: [low, high],
      triggerType: TriggerType.DANMAKU,
      event: makeEvent({ msg: '测试' }),
      roomId: 100,
      isLive: true,
      isTianXuanActive: false,
      runtimeState: createDefaultRuntimeState(),
      handlers: { sendLiveDanmaku: sendDanmaku },
    })

    expect(sendDanmaku).toHaveBeenCalledTimes(1)
    expect(sendDanmaku).toHaveBeenCalledWith(100, '高优命中', undefined)

    sendDanmaku.mockClear()
    const stopRule = createDefaultRule(TriggerType.DANMAKU)
    stopRule.triggerConfig.keywords = ['小花花']
    const stop = createStopStep()
    stop.stopPropagation = true
    stopRule.steps = [makeDanmakuStep('第一步'), stop, makeDanmakuStep('不会执行')]
    const stopRes = await executeSingleRule(stopRule, {
      event: makeEvent(),
      roomId: 100,
      runtimeState: createDefaultRuntimeState(),
      handlers: { sendLiveDanmaku: sendDanmaku },
    })
    expect(stopRes.stoppedPropagation).toBe(true)
    expect(sendDanmaku).toHaveBeenCalledTimes(1)
  })

  it('aggregates consecutive gift events within batching window', async () => {
    vi.useFakeTimers()
    const rule = createDefaultRule(TriggerType.GIFT)
    rule.policy.cooldownMode = 'none'
    rule.policy.batching = { enabled: true, windowMs: 2000, maxUsers: 3, maxItems: 5 }
    rule.steps = [makeDanmakuStep('感谢 {{batch.userNames}} 送出 {{gift.summary}} ({{gift.totalPrice}}元)')]

    const state = createDefaultRuntimeState()
    await dispatchRulesForEvent({
      rules: [rule],
      triggerType: TriggerType.GIFT,
      event: makeEvent({ uid: 1, uname: '甲', msg: '小花花', num: 2, price: 2 }),
      roomId: 100,
      isLive: true,
      isTianXuanActive: false,
      runtimeState: state,
      handlers: { sendLiveDanmaku: sendDanmaku },
    })
    await dispatchRulesForEvent({
      rules: [rule],
      triggerType: TriggerType.GIFT,
      event: makeEvent({ uid: 2, uname: '乙', msg: '辣条', num: 3, price: 3 }),
      roomId: 100,
      isLive: true,
      isTianXuanActive: false,
      runtimeState: state,
      handlers: { sendLiveDanmaku: sendDanmaku },
    })

    expect(sendDanmaku).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(2100)
    expect(sendDanmaku).toHaveBeenCalledTimes(1)
    expect(sendDanmaku).toHaveBeenCalledWith(100, '感谢 甲、乙 送出 2个小花花、3个辣条 (5元)', undefined)
    clearAllBatchBuffers(state)
  })

  it('consumes guard gift code and fires low-stock desktop notification', async () => {
    const rule = createDefaultRule(TriggerType.GUARD)
    rule.policy.preventRepeat = false
    rule.triggerConfig = {
      guardLevels: [3],
      consumeGiftCode: true,
      giftCodeLowStockThreshold: 1,
      giftCodes: [{ level: 3, codes: ['CODE-1', 'CODE-2'] }],
    }
    const pmStep = createActionStep(ActionType.SEND_PRIVATE_MSG)
    pmStep.template = '你的兑换码：{{guard.giftCode}}'
    rule.steps = [pmStep]

    vi.spyOn(Math, 'random').mockReturnValue(0)
    await executeSingleRule(rule, {
      event: makeEvent({ uid: 99, uname: '新舰长', guard_level: 3 }),
      roomId: 100,
      runtimeState: createDefaultRuntimeState(),
      handlers: { sendPrivateMessage: sendPrivateMsg },
    })

    expect(sendPrivateMsg).toHaveBeenCalledWith(99, '你的兑换码：CODE-1', undefined)
    expect(rule.triggerConfig.giftCodes?.[0].codes).toEqual(['CODE-2'])
    expect(mocks.sendCustomClientNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        title: expect.stringContaining('礼品码库存预警'),
      }),
    )
  })

  it('executes OBS audio/text actions and schedules autoRevertSeconds timer', async () => {
    vi.useFakeTimers()
    const rule = createDefaultRule(TriggerType.GIFT)
    rule.policy.cooldownMode = 'none'

    const muteStep = createActionStep(ActionType.OBS_SET_MUTE)
    muteStep.config.obsInputName = '麦克风'
    muteStep.config.obsMuteMode = 'mute'
    muteStep.autoRevertSeconds = 3

    const textStep = createActionStep(ActionType.OBS_SET_TEXT)
    textStep.config.obsTextSourceName = '感谢横幅'
    textStep.template = '最新老板：{{user.name}}'

    const exprStep = createActionStep(ActionType.VTS_EXPRESSION)
    exprStep.config.vtsExpressionFile = 'star.exp3.json'
    exprStep.config.vtsExpressionActive = true
    exprStep.autoRevertSeconds = 2

    rule.steps = [muteStep, textStep, createWaitStep(1), exprStep]

    const p = executeSingleRule(rule, {
      event: makeEvent({ uname: '大老板' }),
      roomId: 100,
      runtimeState: createDefaultRuntimeState(),
      handlers: {},
    })
    await vi.advanceTimersByTimeAsync(1000)
    await p

    expect(mocks.obsSetMute).toHaveBeenCalledWith('麦克风', true)
    expect(mocks.obsSetText).toHaveBeenCalledWith('感谢横幅', '最新老板：大老板')
    expect(mocks.vtsSetExpression).toHaveBeenCalledWith('star.exp3.json', true)

    await vi.advanceTimersByTimeAsync(3000)
    expect(mocks.obsSetMute).toHaveBeenCalledWith('麦克风', false)
    expect(mocks.vtsSetExpression).toHaveBeenCalledWith('star.exp3.json', false)
  })

  it('dryRun skips waits and has zero side effects while returning full step traces', async () => {
    const rule = createDefaultRule(TriggerType.GIFT)
    rule.steps = [createWaitStep(30), makeDanmakuStep('干跑 {{user.name}}')]

    const res = await executeSingleRule(rule, {
      event: makeEvent({ uname: '测试员' }),
      roomId: 100,
      runtimeState: createDefaultRuntimeState(),
      handlers: { sendLiveDanmaku: sendDanmaku },
      dryRun: true,
      isTest: true,
    })

    expect(res.matched).toBe(true)
    expect(res.executed).toBe(false)
    expect(sendDanmaku).not.toHaveBeenCalled()
    expect(res.traces).toHaveLength(2)
    expect(res.traces[0].status).toBe('preview')
    expect(res.traces[1].detail).toBe('干跑 测试员')
    expect(res.renderedText).toBe('干跑 测试员')
  })

  it('aborts pending WaitStep cleanly when timers are cleared without hanging', async () => {
    vi.useFakeTimers()
    const rule = createDefaultRule(TriggerType.GIFT)
    rule.policy.cooldownMode = 'none'
    rule.steps = [createWaitStep(10), makeDanmakuStep('不应执行')]

    const runPromise = executeSingleRule(rule, {
      event: makeEvent({ uname: '测试员' }),
      roomId: 100,
      runtimeState: createDefaultRuntimeState(),
      handlers: { sendLiveDanmaku: sendDanmaku },
    })

    await vi.advanceTimersByTimeAsync(1000)
    clearAllPendingAutoActionTimers()

    const res = await runPromise
    expect(res.matched).toBe(true)
    expect(sendDanmaku).not.toHaveBeenCalled()
    expect(res.traces).toHaveLength(1)
    expect(res.traces[0].kind).toBe('wait')
    expect(res.traces[0].status).toBe('stopped')
  })

  it('RepeatStep executes bounded iterations with loopIndex/loopCount and restores prior vars', async () => {
    vi.useFakeTimers()
    const rule = createDefaultRule(TriggerType.GIFT)
    rule.policy.cooldownMode = 'none'

    const initVar = createSetVarStep()
    initVar.operation = 'set'
    initVar.key = 'loopIndex'
    initVar.value = 'outer'
    initVar.valueType = 'string'
    const repeat = createRepeatStep(3, 1)
    repeat.steps = [makeDanmakuStep('第 {{vars.loopIndex}}/{{vars.loopCount}} 次')]
    const afterStep = makeDanmakuStep('恢复 {{vars.loopIndex}}')
    rule.steps = [initVar, repeat, afterStep]

    const runPromise = executeSingleRule(rule, {
      event: makeEvent(),
      roomId: 100,
      runtimeState: createDefaultRuntimeState(),
      handlers: { sendLiveDanmaku: sendDanmaku },
    })

    await vi.advanceTimersByTimeAsync(2000)
    const res = await runPromise

    expect(res.matched).toBe(true)
    expect(res.executed).toBe(true)
    expect(sendDanmaku.mock.calls.map((c) => c[1])).toEqual(['第 1/3 次', '第 2/3 次', '第 3/3 次', '恢复 outer'])
    expect(res.traces[1].kind).toBe('repeat')
    expect(res.traces[1].children).toHaveLength(3)
  })

  it('RepeatStep clamps iterations to max 10 and stops immediately on StopStep', async () => {
    const rule = createDefaultRule(TriggerType.GIFT)
    rule.policy.cooldownMode = 'none'

    const repeat = createRepeatStep(99, 0)
    const cond = createConditionStep('vars.loopIndex')
    cond.branches[0].condition.rules[0] = { id: 'p_stop', field: 'vars.loopIndex', operator: 'eq', value: 2 }
    cond.branches[0].steps = [createStopStep()]
    repeat.steps = [makeDanmakuStep('轮次 {{vars.loopIndex}}'), cond]
    rule.steps = [repeat, makeDanmakuStep('不应继续')]

    const res = await executeSingleRule(rule, {
      event: makeEvent(),
      roomId: 100,
      runtimeState: createDefaultRuntimeState(),
      handlers: { sendLiveDanmaku: sendDanmaku },
    })

    expect(sendDanmaku.mock.calls.map((c) => c[1])).toEqual(['轮次 1', '轮次 2'])
    expect(res.traces[0].status).toBe('stopped')
  })

  it('CALL_RULE invokes target rule with inherited context and returns nested traces', async () => {
    const childRule = createDefaultRule(TriggerType.MANUAL_SHORTCUT)
    childRule.name = '庆祝连招'
    childRule.enabled = true
    childRule.steps = [makeDanmakuStep('子流程感谢 {{user.name}} ({{vars.tag}})')]

    const parentRule = createDefaultRule(TriggerType.GIFT)
    parentRule.policy.cooldownMode = 'none'
    const callStep = createActionStep(ActionType.CALL_RULE)
    callStep.config.targetRuleId = childRule.id
    const setTag = createSetVarStep()
    setTag.operation = 'set'
    setTag.key = 'tag'
    setTag.value = 'VIP'
    setTag.valueType = 'string'
    parentRule.steps = [setTag, callStep]

    const res = await executeSingleRule(parentRule, {
      event: makeEvent({ uname: '老板甲' }),
      roomId: 100,
      runtimeState: createDefaultRuntimeState(),
      handlers: {
        sendLiveDanmaku: sendDanmaku,
        resolveRuleById: (id) => (id === childRule.id ? childRule : undefined),
      },
    })

    expect(res.executed).toBe(true)
    expect(sendDanmaku).toHaveBeenCalledWith(100, '子流程感谢 老板甲 (VIP)', undefined)
    expect(res.traces[1].actionType).toBe(ActionType.CALL_RULE)
    expect(res.traces[1].status).toBe('executed')
    expect(res.traces[1].children).toHaveLength(1)
  })

  it('CALL_RULE detects cycles, respects disabled target, and caps recursion depth at 3', async () => {
    const ruleA = createDefaultRule(TriggerType.GIFT)
    ruleA.name = '规则A'
    ruleA.policy.cooldownMode = 'none'
    const ruleB = createDefaultRule(TriggerType.MANUAL_SHORTCUT)
    ruleB.name = '规则B'
    const ruleDisabled = createDefaultRule(TriggerType.MANUAL_SHORTCUT)
    ruleDisabled.name = '已停用规则'
    ruleDisabled.enabled = false
    ruleDisabled.steps = [makeDanmakuStep('不应执行')]

    const callB = createActionStep(ActionType.CALL_RULE)
    callB.config.targetRuleId = ruleB.id
    const callDisabled = createActionStep(ActionType.CALL_RULE)
    callDisabled.config.targetRuleId = ruleDisabled.id
    ruleA.steps = [callDisabled, callB]

    const callBackA = createActionStep(ActionType.CALL_RULE)
    callBackA.config.targetRuleId = ruleA.id
    ruleB.steps = [makeDanmakuStep('进入B'), callBackA]

    const map = new Map([
      [ruleA.id, ruleA],
      [ruleB.id, ruleB],
      [ruleDisabled.id, ruleDisabled],
    ])

    const res = await executeSingleRule(ruleA, {
      event: makeEvent(),
      roomId: 100,
      runtimeState: createDefaultRuntimeState(),
      handlers: {
        sendLiveDanmaku: sendDanmaku,
        resolveRuleById: (id) => map.get(id),
      },
    })

    expect(sendDanmaku).toHaveBeenCalledTimes(1)
    expect(sendDanmaku).toHaveBeenCalledWith(100, '进入B', undefined)
    expect(res.traces[0].status).toBe('skipped')
    expect(res.traces[1].children?.[1].status).toBe('failed')
    expect(res.traces[1].children?.[1].error).toContain('循环调用')

    // 深度上限测试: R0 -> R1 -> R2 -> R3 -> R4 (R4 应被深度保护拦截)
    const chain = Array.from({ length: 5 }, (_, idx) => {
      const r = createDefaultRule(TriggerType.MANUAL_SHORTCUT)
      r.name = `R${idx}`
      r.policy.cooldownMode = 'none'
      return r
    })
    for (let i = 0; i < 4; i++) {
      const cs = createActionStep(ActionType.CALL_RULE)
      cs.config.targetRuleId = chain[i + 1].id
      chain[i].steps = [cs]
    }
    chain[4].steps = [makeDanmakuStep('越界不应执行')]
    const chainMap = new Map(chain.map((r) => [r.id, r]))

    sendDanmaku.mockClear()
    const depthRes = await executeSingleRule(chain[0], {
      event: makeEvent(),
      roomId: 100,
      runtimeState: createDefaultRuntimeState(),
      handlers: {
        sendLiveDanmaku: sendDanmaku,
        resolveRuleById: (id) => chainMap.get(id),
      },
    })
    expect(sendDanmaku).not.toHaveBeenCalled()
    const deepestTrace = depthRes.traces[0].children?.[0].children?.[0].children?.[0]
    expect(deepestTrace?.status).toBe('failed')
    expect(deepestTrace?.error).toContain('嵌套调用深度')
  })

  it('propagates global timer cancellation from child CALL_RULE to parent and enforces shared step budget', async () => {
    vi.useFakeTimers()
    const child = createDefaultRule(TriggerType.MANUAL_SHORTCUT)
    child.name = '带等待子规则'
    child.steps = [createWaitStep(10), makeDanmakuStep('子规则后续不应执行')]

    const parent = createDefaultRule(TriggerType.GIFT)
    parent.policy.cooldownMode = 'none'
    const callChild = createActionStep(ActionType.CALL_RULE)
    callChild.config.targetRuleId = child.id
    parent.steps = [callChild, makeDanmakuStep('父规则后续不应执行')]

    const runPromise = executeSingleRule(parent, {
      event: makeEvent(),
      roomId: 100,
      runtimeState: createDefaultRuntimeState(),
      handlers: {
        sendLiveDanmaku: sendDanmaku,
        resolveRuleById: (id) => (id === child.id ? child : undefined),
      },
    })

    await vi.advanceTimersByTimeAsync(1000)
    clearAllPendingAutoActionTimers()
    const cancelRes = await runPromise

    expect(sendDanmaku).not.toHaveBeenCalled()
    expect(cancelRes.traces).toHaveLength(1)
    expect(cancelRes.traces[0].status).toBe('stopped')

    // 共享总步数预算防护：重复 × 跨规则调用在 dryRun 下也会被安全截断
    const heavyChild = createDefaultRule(TriggerType.MANUAL_SHORTCUT)
    heavyChild.name = '高频子循环'
    const innerRep = createRepeatStep(10, 0)
    innerRep.steps = [makeDanmakuStep('子循环'), makeDanmakuStep('子循环2'), makeDanmakuStep('子循环3')]
    heavyChild.steps = [innerRep]

    const heavyParent = createDefaultRule(TriggerType.GIFT)
    heavyParent.policy.cooldownMode = 'none'
    const outerRep = createRepeatStep(10, 0)
    const callHeavy = createActionStep(ActionType.CALL_RULE)
    callHeavy.config.targetRuleId = heavyChild.id
    outerRep.steps = [callHeavy]
    heavyParent.steps = [outerRep]

    const budgetRes = await executeSingleRule(heavyParent, {
      event: makeEvent(),
      roomId: 100,
      runtimeState: createDefaultRuntimeState(),
      handlers: {
        sendLiveDanmaku: sendDanmaku,
        resolveRuleById: (id) => (id === heavyChild.id ? heavyChild : undefined),
      },
      dryRun: true,
      isTest: true,
    })

    expect(budgetRes.error).toContain('最大总步骤预算')
  })
})
