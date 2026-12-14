import { beforeEach, describe, expect, it, vi } from 'vitest'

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
}))

import { dispatchRulesForEvent } from '../flowEngine'
import { createActionStep, createDefaultRule } from '../migration'
import { resetRateLimiterForTest } from '../stepExecutor'
import { ActionType, KeywordMatchType, TriggerType } from '../types'
import { createDefaultRuntimeState } from '../utils'

function makeEvent(overrides: Partial<EventModel> = {}): EventModel {
  return {
    uid: 1001,
    uname: '测试观众',
    msg: '',
    num: 1,
    price: 0,
    guard_level: 0,
    fans_medal_wearing_status: false,
    fans_medal_level: 0,
    ...overrides,
  } as EventModel
}

function makeStep(type: ActionType, template: string) {
  const s = createActionStep(type)
  s.template = template
  return s
}

describe('V2 unified trigger dispatch & bug fixes', () => {
  const sendDanmaku = vi.fn(async () => true)
  const sendPrivateMsg = vi.fn(async () => true)

  beforeEach(() => {
    sendDanmaku.mockClear()
    sendPrivateMsg.mockClear()
    resetRateLimiterForTest()
  })

  it('danmaku: supports Contains, Full, Prefix (with cmd.args) and Regex (with match.1)', async () => {
    const prefixRule = createDefaultRule(TriggerType.DANMAKU)
    prefixRule.triggerConfig = { keywords: ['!点歌'], keywordMatchType: KeywordMatchType.Prefix }
    prefixRule.steps = [makeStep(ActionType.SEND_DANMAKU, '{{user.name}} 点了《{{cmd.args}}》')]

    const regexRule = createDefaultRule(TriggerType.DANMAKU)
    regexRule.triggerConfig = { keywords: ['^抽签\\s+(\\S+)$'], keywordMatchType: KeywordMatchType.Regex }
    regexRule.steps = [makeStep(ActionType.SEND_DANMAKU, '关键词={{match.1}}')]

    const state = createDefaultRuntimeState()
    await dispatchRulesForEvent({
      rules: [prefixRule, regexRule],
      triggerType: TriggerType.DANMAKU,
      event: makeEvent({ msg: '!点歌 夜曲 周杰伦' }),
      roomId: 100,
      isLive: true,
      isTianXuanActive: false,
      runtimeState: state,
      handlers: { sendLiveDanmaku: sendDanmaku, sendPrivateMessage: sendPrivateMsg },
    })
    expect(sendDanmaku).toHaveBeenCalledWith(100, '测试观众 点了《夜曲 周杰伦》', undefined)

    await dispatchRulesForEvent({
      rules: [prefixRule, regexRule],
      triggerType: TriggerType.DANMAKU,
      event: makeEvent({ msg: '抽签 恋爱运' }),
      roomId: 100,
      isLive: true,
      isTianXuanActive: false,
      runtimeState: state,
      handlers: { sendLiveDanmaku: sendDanmaku, sendPrivateMessage: sendPrivateMsg },
    })
    expect(sendDanmaku).toHaveBeenCalledWith(100, '关键词=恋爱运', undefined)
  })

  it('all triggers (gift/follow/enter/sc/danmaku) now support SEND_PRIVATE_MSG handler', async () => {
    const giftRule = createDefaultRule(TriggerType.GIFT)
    giftRule.steps = [makeStep(ActionType.SEND_PRIVATE_MSG, '私信感谢 {{user.name}} 的 {{gift.name}}')]

    await dispatchRulesForEvent({
      rules: [giftRule],
      triggerType: TriggerType.GIFT,
      event: makeEvent({ uid: 777, uname: '老板', msg: 'B坷垃', price: 9.9, num: 1 }),
      roomId: 100,
      isLive: true,
      isTianXuanActive: false,
      runtimeState: createDefaultRuntimeState(),
      handlers: { sendLiveDanmaku: sendDanmaku, sendPrivateMessage: sendPrivateMsg },
    })

    expect(sendPrivateMsg).toHaveBeenCalledWith(777, '私信感谢 老板 的 B坷垃', undefined)
  })

  it('guard trigger respects policy.onlyDuringLive (previously hardcoded true)', async () => {
    const guardRule = createDefaultRule(TriggerType.GUARD)
    guardRule.policy.onlyDuringLive = true
    guardRule.steps = [makeStep(ActionType.SEND_DANMAKU, '感谢上舰')]

    await dispatchRulesForEvent({
      rules: [guardRule],
      triggerType: TriggerType.GUARD,
      event: makeEvent({ guard_level: 3 }),
      roomId: 100,
      isLive: false,
      isTianXuanActive: false,
      runtimeState: createDefaultRuntimeState(),
      handlers: { sendLiveDanmaku: sendDanmaku, sendPrivateMessage: sendPrivateMsg },
    })
    expect(sendDanmaku).not.toHaveBeenCalled()
  })

  it('pauses rules when isTianXuanActive is true and policy.pauseInTianXuan is enabled', async () => {
    const rule = createDefaultRule(TriggerType.DANMAKU)
    rule.policy.pauseInTianXuan = true
    rule.triggerConfig = { keywords: ['抽奖'] }
    rule.steps = [makeStep(ActionType.SEND_DANMAKU, '收到')]

    await dispatchRulesForEvent({
      rules: [rule],
      triggerType: TriggerType.DANMAKU,
      event: makeEvent({ msg: '抽奖' }),
      roomId: 100,
      isLive: true,
      isTianXuanActive: true,
      runtimeState: createDefaultRuntimeState(),
      handlers: { sendLiveDanmaku: sendDanmaku },
    })
    expect(sendDanmaku).not.toHaveBeenCalled()
  })

  it('enter trigger uses dedicated enterUserNames whitelist/blacklist cleanly', async () => {
    const rule = createDefaultRule(TriggerType.ENTER)
    rule.triggerConfig = { filterMode: 'whitelist', enterUserNames: ['VIP观众'] }
    rule.steps = [makeStep(ActionType.SEND_DANMAKU, '欢迎 {{user.name}}')]

    const state = createDefaultRuntimeState()
    await dispatchRulesForEvent({
      rules: [rule],
      triggerType: TriggerType.ENTER,
      event: makeEvent({ uname: '路人甲' }),
      roomId: 100,
      isLive: true,
      isTianXuanActive: false,
      runtimeState: state,
      handlers: { sendLiveDanmaku: sendDanmaku },
    })
    expect(sendDanmaku).not.toHaveBeenCalled()

    await dispatchRulesForEvent({
      rules: [rule],
      triggerType: TriggerType.ENTER,
      event: makeEvent({ uname: 'VIP观众' }),
      roomId: 100,
      isLive: true,
      isTianXuanActive: false,
      runtimeState: state,
      handlers: { sendLiveDanmaku: sendDanmaku },
    })
    expect(sendDanmaku).toHaveBeenCalledWith(100, '欢迎 VIP观众', undefined)
  })
})
