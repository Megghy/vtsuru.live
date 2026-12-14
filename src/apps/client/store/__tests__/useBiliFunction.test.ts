import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'

import type { EventModel } from '@/api/client-types'

const mocks = vi.hoisted(() => ({
  tauriFetch: vi.fn(),
  logError: vi.fn(async () => {}),
  onSendLiveDanmakuFailed: vi.fn(),
  onSendPrivateMessageFailed: vi.fn(),
  toastError: vi.fn(),
  toastInfo: vi.fn(),
  logDanmakuHistory: vi.fn(async () => {}),
  logPrivateMsgHistory: vi.fn(async () => {}),
}))

vi.mock('@tauri-apps/plugin-http', () => ({
  fetch: mocks.tauriFetch,
}))

vi.mock('@tauri-apps/plugin-log', () => ({
  info: vi.fn(),
  warn: vi.fn(),
  debug: vi.fn(),
  error: mocks.logError,
}))

vi.mock('vue-sonner', () => ({
  toast: {
    error: mocks.toastError,
    info: mocks.toastInfo,
    warning: vi.fn(),
    success: vi.fn(),
  },
}))

vi.mock('@/shared/config', () => ({
  isDev: false,
  isTauri: () => true,
  canUseVts: () => false,
}))

vi.mock('@/api/account', () => ({
  useAccount: () => ref({ id: 1, biliId: 10001, biliRoomId: 21452505 }),
}))

vi.mock('@/shared/storage/persist', () => ({
  usePersistedStorage: vi.fn((_key: string, defaultValue: unknown) => ref(defaultValue)),
  whenPersistedReady: vi.fn(async (s: { value: unknown }) => s.value),
}))

vi.mock('../../data/notification', () => ({
  onSendLiveDanmakuFailed: mocks.onSendLiveDanmakuFailed,
  onSendPrivateMessageFailed: mocks.onSendPrivateMessageFailed,
}))

vi.mock('../../data/utils', () => ({
  QueryBiliAPI: vi.fn(async (_url: string, _method: string, cookie: string) => {
    const match = cookie.match(/DedeUserID=(\d+)/)
    const mid = match ? Number(match[1]) : 10001
    return {
      ok: true,
      status: 200,
      json: async () => ({
        code: 0,
        data: {
          mid,
          name: `用户_${mid}`,
          face: `https://avatar.example.com/${mid}.jpg`,
        },
      }),
    }
  }),
}))

vi.mock('../useSettings', () => ({
  useSettings: () => ({
    settings: { danmakuInterval: 10, pmInterval: 10 },
    init: vi.fn(async () => {}),
    save: vi.fn(async () => {}),
  }),
}))

vi.mock('../useVtsStore', () => ({
  useVtsStore: () => ({ connected: false }),
}))

vi.mock('../autoAction/utils/historyLogger', () => ({
  logCommandHistory: vi.fn(async () => {}),
  logDanmakuHistory: mocks.logDanmakuHistory,
  logPrivateMsgHistory: mocks.logPrivateMsgHistory,
  HistoryType: { DANMAKU: 'danmaku', PRIVATE_MSG: 'private_msg', COMMAND: 'command' },
}))

import { executeSingleRule } from '../autoAction/flowEngine'
import { createActionStep, createDefaultRule } from '../autoAction/migration'
import { ActionType, TriggerType } from '../autoAction/types'
import { createDefaultRuntimeState } from '../autoAction/utils'
import { useBiliAccountManager } from '../useBiliAccountManager'
import { formatDanmakuSoftReject, useBiliFunction } from '../useBiliFunction'

function makeDanmakuRule() {
  const rule = createDefaultRule(TriggerType.DANMAKU)
  rule.id = 'checkin-dup'
  rule.name = '重复签到回复'
  rule.enabled = true
  rule.triggerConfig.keywords = ['签到']
  const step = createActionStep(ActionType.SEND_DANMAKU)
  step.template = '@测试用户 你今天已经签到过了！'
  rule.steps = [step]
  return rule
}

describe('useBiliFunction 弹幕发送与错误透传', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
  })

  it('发送弹幕时应清洗 Cookie、携带 Chrome 131 UA 与 Origin 头并序列化表单', async () => {
    const accountManager = useBiliAccountManager()
    await accountManager.init()
    await accountManager.addOrUpdateAccount('DedeUserID=10001; SESSDATA=sess1; bili_jct=csrf1; ; ')

    mocks.tauriFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ code: 0, msg: '', message: '' }),
    })

    const biliFunc = useBiliFunction()
    const res = await biliFunc.sendLiveDanmakuWithResult(21452505, '签到成功')

    expect(res).toEqual({ ok: true })
    expect(mocks.tauriFetch).toHaveBeenCalledTimes(1)
    const [url, init] = mocks.tauriFetch.mock.calls[0]
    expect(url).toBe('https://api.live.bilibili.com/msg/send')
    expect(init.headers.Cookie).toBe('DedeUserID=10001; SESSDATA=sess1; bili_jct=csrf1')
    expect(init.headers['User-Agent']).toContain('Chrome/131.0.0.0')
    expect(init.headers.Origin).toBe('https://live.bilibili.com')
    expect(init.headers.Referer).toBe('https://live.bilibili.com/21452505')
    expect(typeof init.body).toBe('string')
    expect(init.body).toContain('csrf=csrf1')
    expect(init.body).toContain('roomid=21452505')
  })

  it('HTTP 412 风控响应应透传真实错误原因并写入原生日志', async () => {
    const accountManager = useBiliAccountManager()
    await accountManager.init()
    await accountManager.addOrUpdateAccount('DedeUserID=10001; SESSDATA=sess1; bili_jct=csrf1')

    mocks.tauriFetch.mockResolvedValueOnce({
      ok: false,
      status: 412,
      text: async () => JSON.stringify({ code: -412, message: 'request was banned' }),
    })

    const biliFunc = useBiliFunction()
    const res = await biliFunc.sendLiveDanmakuWithResult(21452505, '测试弹幕')

    expect(res).toEqual({
      ok: false,
      error: 'HTTP 412 (-412 - request was banned)',
    })
    expect(mocks.logError).toHaveBeenCalledWith(expect.stringContaining('HTTP 412 (-412 - request was banned)'))
    expect(mocks.onSendLiveDanmakuFailed).toHaveBeenCalledWith(
      21452505,
      '测试弹幕',
      'HTTP 412 (-412 - request was banned)',
    )
  })

  it('B 站业务错误与软拦截（code=0 但 msg 非空）均应返回具体原因', async () => {
    const accountManager = useBiliAccountManager()
    await accountManager.init()
    await accountManager.addOrUpdateAccount('DedeUserID=10001; SESSDATA=sess1; bili_jct=csrf1')

    mocks.tauriFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ code: -111, message: 'csrf 校验失败' }),
    })

    const biliFunc = useBiliFunction()
    const csrfRes = await biliFunc.sendLiveDanmakuWithResult(21452505, '测试1')
    expect(csrfRes).toEqual({ ok: false, error: '-111 - csrf 校验失败' })

    mocks.tauriFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ code: 0, msg: 'msg in 1s', message: 'msg in 1s' }),
    })
    const softRes = await biliFunc.sendLiveDanmakuWithResult(21452505, '测试2')
    expect(softRes).toEqual({ ok: false, error: '发言频率过快 (msg in 1s)' })
    expect(formatDanmakuSoftReject('0')).toBeNull()
    expect(formatDanmakuSoftReject('f')).toBe('触发 B 站系统屏蔽词 (f)')
  })

  it('缺少 bili_jct 或指定弹幕小号失效且关闭回退时，应在发请求前阻断并给出明确原因', async () => {
    const accountManager = useBiliAccountManager()
    await accountManager.init()
    await accountManager.addOrUpdateAccount('DedeUserID=10001; SESSDATA=sess_only')

    const biliFunc = useBiliFunction()
    const missingCsrfRes = await biliFunc.sendLiveDanmakuWithResult(21452505, '缺csrf')
    expect(missingCsrfRes.ok).toBe(false)
    expect(missingCsrfRes.error).toContain('bili_jct')
    expect(mocks.tauriFetch).not.toHaveBeenCalled()

    await accountManager.addOrUpdateAccount('DedeUserID=10001; SESSDATA=sess1; bili_jct=csrf1')
    await accountManager.addOrUpdateAccount('DedeUserID=20002; SESSDATA=sess2; bili_jct=csrf2')
    await accountManager.setDanmakuAccount('20002')
    await accountManager.setFallbackToMain(false)
    const bot = accountManager.accounts.find((a) => a.id === '20002')!
    bot.isValid = false

    const botInvalidRes = await biliFunc.sendLiveDanmakuWithResult(21452505, '小号失效')
    expect(botInvalidRes.ok).toBe(false)
    expect(botInvalidRes.error).toContain('指定发弹幕账号 Cookie 已失效')
    expect(mocks.tauriFetch).not.toHaveBeenCalled()
  })

  it('executeSingleRule 应把底层真实失败原因写入历史记录与错误提示，而非硬编码发送失败', async () => {
    const accountManager = useBiliAccountManager()
    await accountManager.init()
    await accountManager.addOrUpdateAccount('DedeUserID=10001; SESSDATA=sess1; bili_jct=csrf1')

    mocks.tauriFetch.mockResolvedValueOnce({
      ok: false,
      status: 412,
      text: async () => JSON.stringify({ code: -412, message: 'request was banned' }),
    })

    const biliFunc = useBiliFunction()
    await executeSingleRule(makeDanmakuRule(), {
      event: { uid: 99, uname: '测试用户', msg: '签到' } as EventModel,
      roomId: 21452505,
      runtimeState: createDefaultRuntimeState(),
      handlers: {
        sendLiveDanmaku: (rid, msg, accountId) =>
          biliFunc.sendLiveDanmakuWithResult(rid, msg, undefined, undefined, undefined, accountId),
      },
    })

    expect(mocks.logDanmakuHistory).toHaveBeenCalledWith(
      'checkin-dup',
      '重复签到回复',
      '@测试用户 你今天已经签到过了！',
      21452505,
      false,
      'HTTP 412 (-412 - request was banned)',
      TriggerType.DANMAKU,
    )

    expect(mocks.toastError).toHaveBeenCalledWith(
      '自动弹幕发送失败',
      expect.objectContaining({
        description: 'HTTP 412 (-412 - request was banned)｜@测试用户 你今天已经签到过了！',
      }),
    )
  })

  it('sendLiveDanmakuWithResult 支持通过 accountId 参数按步覆盖发送账号', async () => {
    const accountManager = useBiliAccountManager()
    await accountManager.init()
    await accountManager.addOrUpdateAccount('DedeUserID=10001; SESSDATA=main_sess; bili_jct=main_csrf')
    await accountManager.addOrUpdateAccount('DedeUserID=20002; SESSDATA=bot_sess; bili_jct=bot_csrf')
    await accountManager.setDanmakuAccount('20002')

    mocks.tauriFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ code: 0, msg: '', message: '' }),
    })

    const biliFunc = useBiliFunction()
    const res = await biliFunc.sendLiveDanmakuWithResult(21452505, '主号直发', undefined, undefined, undefined, 'main')
    expect(res).toEqual({ ok: true })
    const [, init] = mocks.tauriFetch.mock.calls[0]
    expect(init.headers.Cookie).toBe('DedeUserID=10001; SESSDATA=main_sess; bili_jct=main_csrf')
    expect(init.body).toContain('csrf=main_csrf')
  })
})
