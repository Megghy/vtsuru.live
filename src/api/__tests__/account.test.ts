import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  postApiAccountSelf: vi.fn(),
  postApiAccountRefreshToken: vi.fn(),
  postApiAccountSettingsSendEmail: vi.fn(),
  postApiAccountSettingsTemplates: vi.fn(),
  postApiAccountUpdateEnableFunctions: vi.fn(),
}))

vi.mock('@/api/generated/account/account', () => ({
  postApiAccountSelf: mocks.postApiAccountSelf,
  postApiAccountRefreshToken: mocks.postApiAccountRefreshToken,
  postApiAccountBiliAuthComplete: vi.fn(),
  postApiAccountBiliAuthPrepare: vi.fn(),
  postApiAccountBlackListAddBili: vi.fn(),
  postApiAccountBlackListDelete: vi.fn(),
  postApiAccountBlackListDeleteBili: vi.fn(),
  postApiAccountLogin: vi.fn(),
  postApiAccountRegister: vi.fn(),
  postApiAccountSettingsFanProfile: vi.fn(),
  postApiAccountSettingsIndex: vi.fn(),
  postApiAccountSettingsMusicRequest: vi.fn(),
  postApiAccountSettingsPoint: vi.fn(),
  postApiAccountSettingsQuestionBox: vi.fn(),
  postApiAccountSettingsQuestionDisplay: vi.fn(),
  postApiAccountSettingsQueue: vi.fn(),
  postApiAccountSettingsSendEmail: mocks.postApiAccountSettingsSendEmail,
  postApiAccountSettingsSongRequest: vi.fn(),
  postApiAccountSettingsTemplates: mocks.postApiAccountSettingsTemplates,
  postApiAccountUpdateEnableFunctions: mocks.postApiAccountUpdateEnableFunctions,
}))

vi.mock('@/api/generated/config/config', () => ({
  getApiUserConfigGet: vi.fn(),
  getApiUserConfigGetHash: vi.fn(),
  getApiUserConfigGetUser: vi.fn(),
  postApiUserConfigSet: vi.fn(),
}))

vi.mock('@/shared/storage/persist', () => {
  const { ref } = require('vue')
  return {
    persistedFlush: vi.fn(),
    persistedRemoveItem: vi.fn(),
    usePersistedStorage: (_key: string, initial: unknown) => ref(initial),
  }
})

vi.mock('@/shared/utils', () => ({
  message: { error: vi.fn(), success: vi.fn() },
}))

import { FunctionTypes } from '@/api/generated/model'

import {
  ACCOUNT,
  GetSelfAccount,
  logoutAccount,
  PatchSetting,
  SaveTemplateSettings,
  Self,
  SetFunctionEnabled,
} from '../account'
import { cookie } from '../auth'

describe('account Self, GetSelfAccount, and granular settings sync', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    cookie.value = undefined
    ACCOUNT.value = {} as typeof ACCOUNT.value
  })

  it('Self 携带 token 时正确设置 Authorization header', async () => {
    mocks.postApiAccountSelf.mockResolvedValue({
      code: 200,
      message: 'ok',
      data: { id: 101, name: 'Alice', settings: {} },
    })

    await Self('test-token-123')

    expect(mocks.postApiAccountSelf).toHaveBeenCalledWith({
      headers: { Authorization: 'Bearer test-token-123' },
    })
  })

  it('GetSelfAccount 成功时始终采用服务端最新 settings 并刷新 cookie', async () => {
    mocks.postApiAccountSelf.mockResolvedValue({
      code: 200,
      message: 'ok',
      data: { id: 202, name: 'Bob', settings: { enableFunctions: [FunctionTypes.Queue] } },
    })
    mocks.postApiAccountRefreshToken.mockResolvedValue({
      code: 200,
      message: 'ok',
      data: 'new-jwt-cookie-token',
    })

    const res = await GetSelfAccount('bob-perm-token')

    expect(res?.id).toBe(202)
    expect(ACCOUNT.value.settings.enableFunctions).toEqual([FunctionTypes.Queue])
    await vi.waitFor(() => {
      expect(cookie.value?.cookie).toBe('new-jwt-cookie-token')
    })
  })

  it('并发调用 GetSelfAccount 时按 token 去重为单次请求', async () => {
    let resolveSelf!: (value: unknown) => void
    mocks.postApiAccountSelf.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveSelf = resolve
      }),
    )
    mocks.postApiAccountRefreshToken.mockResolvedValue({ code: 200, message: 'ok', data: 't' })

    const p1 = GetSelfAccount('dedup-token')
    const p2 = GetSelfAccount('dedup-token')
    expect(mocks.postApiAccountSelf).toHaveBeenCalledTimes(1)

    resolveSelf({ code: 200, message: 'ok', data: { id: 303, name: 'Carol', settings: {} } })
    const [r1, r2] = await Promise.all([p1, p2])
    expect(r1?.id).toBe(303)
    expect(r2?.id).toBe(303)
  })

  it('PatchSetting 成功写回对应分区，失败时不污染全局 settings', async () => {
    ACCOUNT.value = {
      id: 404,
      name: 'Dave',
      settings: {
        sendEmail: { recieveQA: true, recieveQAReply: true, receiveOrder: true },
        enableFunctions: [],
      },
    } as unknown as typeof ACCOUNT.value

    mocks.postApiAccountSettingsSendEmail.mockResolvedValueOnce({ code: 500, message: 'server error', data: null })
    await expect(PatchSetting('SendEmail', { recieveQA: false })).rejects.toThrow('server error')
    expect(ACCOUNT.value.settings.sendEmail.recieveQA).toBe(true)

    mocks.postApiAccountSettingsSendEmail.mockResolvedValueOnce({ code: 200, message: 'ok', data: null })
    await PatchSetting('SendEmail', { recieveQA: false })
    expect(ACCOUNT.value.settings.sendEmail.recieveQA).toBe(false)
  })

  it('SaveTemplateSettings 与 SetFunctionEnabled 仅在成功后同步状态', async () => {
    ACCOUNT.value = {
      id: 505,
      name: 'Eve',
      settings: {
        songListTemplate: 'traditional',
        scheduleTemplate: null,
        enableFunctions: [FunctionTypes.SongList],
      },
    } as unknown as typeof ACCOUNT.value

    mocks.postApiAccountSettingsTemplates.mockResolvedValueOnce({ code: 200, message: 'ok', data: null })
    await SaveTemplateSettings({ songListTemplate: 'gallery' })
    expect(ACCOUNT.value.settings.songListTemplate).toBe('gallery')
    expect(ACCOUNT.value.settings.scheduleTemplate).toBeNull()

    mocks.postApiAccountUpdateEnableFunctions.mockResolvedValueOnce({ code: 200, message: 'ok', data: null })
    const ok = await SetFunctionEnabled(FunctionTypes.Point, true)
    expect(ok).toBe(true)
    expect(ACCOUNT.value.settings.enableFunctions).toEqual([FunctionTypes.SongList, FunctionTypes.Point])
  })

  it('logoutAccount 后在途的 GetSelfAccount 与 refreshCookie 不会写回登录态，且仅允许同源重定向', async () => {
    const assign = vi.fn()
    const reload = vi.fn()
    vi.stubGlobal('window', {
      location: { origin: 'https://vtsuru.live', assign, reload },
    })

    let resolveSelf!: (value: unknown) => void
    mocks.postApiAccountSelf.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveSelf = resolve
        }),
    )

    cookie.value = { cookie: 'old-cookie', refreshDate: Date.now() }
    const pendingSelf = GetSelfAccount()
    await vi.waitFor(() => expect(resolveSelf).toBeDefined())

    await logoutAccount({ redirectTo: '//evil.example/phish' })
    expect(assign).not.toHaveBeenCalled()
    expect(reload).toHaveBeenCalledTimes(1)

    resolveSelf({ code: 200, message: 'ok', data: { id: 901, name: 'Stale', settings: {} } })
    expect(await pendingSelf).toBeUndefined()
    expect(ACCOUNT.value.id).toBeUndefined()
    expect(cookie.value).toBeUndefined()

    await logoutAccount({ redirectTo: '/bili-auth?redirect=%2Fmanage%2Fuser%2Fsettings' })
    expect(assign).toHaveBeenCalledWith('/bili-auth?redirect=%2Fmanage%2Fuser%2Fsettings')

    vi.unstubAllGlobals()
  })
})
