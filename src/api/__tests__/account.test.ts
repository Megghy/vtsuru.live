// @vitest-environment happy-dom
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

const persistMocks = vi.hoisted(() => ({
  persistedRemoveItem: vi.fn(),
  whenPersistedReady: vi.fn(async (storage: { value: unknown }) => storage.value),
}))

vi.mock('@/shared/storage/persist', () => {
  const { ref } = require('vue')
  return {
    persistedFlush: vi.fn(),
    persistedRemoveItem: persistMocks.persistedRemoveItem,
    usePersistedStorage: (_key: string, initial: unknown) => ref(initial),
    whenPersistedReady: persistMocks.whenPersistedReady,
  }
})

vi.mock('@/shared/utils', () => ({
  message: { error: vi.fn(), success: vi.fn() },
}))

import { FunctionTypes } from '@/api/generated/model'

import {
  ACCOUNT,
  GetSelfAccount,
  isLoadingAccount,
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
    expect(cookie.value?.cookie).toBe('new-jwt-cookie-token')
    expect(isLoadingAccount.value).toBe(false)
  })

  it('静态 Token 调用 refresh-token 返回 403 时保留该凭据并标记 staticToken 跳过后续刷新', async () => {
    isLoadingAccount.value = true
    mocks.postApiAccountSelf.mockResolvedValue({
      code: 200,
      message: 'ok',
      data: { id: 205, name: 'StaticUser', settings: {} },
    })
    mocks.postApiAccountRefreshToken.mockResolvedValueOnce({
      code: 403,
      message: '此操作需要完整登录会话，不支持静态 Token',
      data: null,
    })

    const res = await GetSelfAccount('static-hex-token-32chars')

    expect(res?.id).toBe(205)
    expect(cookie.value?.cookie).toBe('static-hex-token-32chars')
    expect(cookie.value?.staticToken).toBe(true)
    expect(isLoadingAccount.value).toBe(false)

    mocks.postApiAccountRefreshToken.mockClear()
    cookie.value = { cookie: 'static-hex-token-32chars', refreshDate: 0, staticToken: true }
    await GetSelfAccount()
    expect(mocks.postApiAccountRefreshToken).not.toHaveBeenCalled()
  })

  it('GetSelfAccount 在校验登录态前等待持久化 cookie 水合完成', async () => {
    let resolveReady!: (val: unknown) => void
    persistMocks.whenPersistedReady.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveReady = resolve
        }),
    )
    mocks.postApiAccountSelf.mockResolvedValueOnce({
      code: 200,
      message: 'ok',
      data: { id: 209, name: 'HydratedUser', settings: {} },
    })

    const pending = GetSelfAccount()
    expect(mocks.postApiAccountSelf).not.toHaveBeenCalled()

    cookie.value = { cookie: 'hydrated-jwt.token.sig', refreshDate: Date.now() }
    resolveReady(cookie.value)

    const res = await pending
    expect(res?.id).toBe(209)
    expect(mocks.postApiAccountSelf).toHaveBeenCalledTimes(1)
  })

  it('显式新 token 在 refresh-token 完成前不提前发布 ACCOUNT，刷新失败时亦会覆盖旧 cookie', async () => {
    isLoadingAccount.value = true
    cookie.value = { cookie: 'stale-account-cookie', refreshDate: Date.now() }
    mocks.postApiAccountSelf.mockResolvedValueOnce({
      code: 200,
      message: 'ok',
      data: { id: 215, name: 'NewUser', settings: {} },
    })

    let rejectRefresh!: (err: Error) => void
    mocks.postApiAccountRefreshToken.mockImplementationOnce(
      () =>
        new Promise((_, reject) => {
          rejectRefresh = reject
        }),
    )

    const pending = GetSelfAccount('fresh-explicit-token')
    await vi.waitFor(() => expect(rejectRefresh).toBeDefined())
    // refreshCookie 结束前 ACCOUNT 尚未发布，避免门控提前放行携带旧 cookie 发请求
    expect(ACCOUNT.value.id).toBeUndefined()

    rejectRefresh(new Error('network error'))
    const res = await pending
    expect(res?.id).toBe(215)
    expect(ACCOUNT.value.id).toBe(215)
    expect(cookie.value?.cookie).toBe('fresh-explicit-token')
    expect(isLoadingAccount.value).toBe(false)
  })

  it('并发传入不同显式 token 时以最后一次登录意图为准，先发后至响应不覆盖', async () => {
    let resolveFirst!: (val: unknown) => void
    let resolveSecond!: (val: unknown) => void
    mocks.postApiAccountSelf
      .mockImplementationOnce(() => new Promise((r) => { resolveFirst = r }))
      .mockImplementationOnce(() => new Promise((r) => { resolveSecond = r }))
    mocks.postApiAccountRefreshToken.mockResolvedValue({ code: 200, message: 'ok', data: 'jwt-second' })

    const p1 = GetSelfAccount('token-first')
    const p2 = GetSelfAccount('token-second')

    resolveSecond({ code: 200, message: 'ok', data: { id: 222, name: 'SecondUser', settings: {} } })
    expect((await p2)?.id).toBe(222)
    expect(cookie.value?.cookie).toBe('jwt-second')

    resolveFirst({ code: 200, message: 'ok', data: { id: 111, name: 'FirstUser', settings: {} } })
    expect(await p1).toBeUndefined()
    expect(ACCOUNT.value.id).toBe(222)
    expect(cookie.value?.cookie).toBe('jwt-second')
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
    expect(persistMocks.persistedRemoveItem).toHaveBeenCalledWith('Cookie')
    expect(persistMocks.persistedRemoveItem).toHaveBeenCalledWith('vtsuru:manage:workspace-state')

    resolveSelf({ code: 200, message: 'ok', data: { id: 901, name: 'Stale', settings: {} } })
    expect(await pendingSelf).toBeUndefined()
    expect(ACCOUNT.value.id).toBeUndefined()
    expect(cookie.value).toBeUndefined()

    await logoutAccount({ redirectTo: '/bili-auth?redirect=%2Fmanage%2Fuser%2Fsettings' })
    expect(assign).toHaveBeenCalledWith('/bili-auth?redirect=%2Fmanage%2Fuser%2Fsettings')

    vi.unstubAllGlobals()
  })

  it('GetSelfAccount 在 Self 请求网络异常时也会将 isLoadingAccount 收敛为 false', async () => {
    isLoadingAccount.value = true
    cookie.value = { cookie: 'valid-cookie-token', refreshDate: Date.now() }
    mocks.postApiAccountSelf.mockRejectedValueOnce(new Error('network timeout'))

    const res = await GetSelfAccount()
    expect(res).toBeUndefined()
    expect(isLoadingAccount.value).toBe(false)
  })
})
