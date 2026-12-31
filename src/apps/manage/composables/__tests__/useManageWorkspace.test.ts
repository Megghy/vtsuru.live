// @vitest-environment happy-dom
import { effectScope, nextTick, reactive, ref } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { ResponseAccountInfo } from '@/api/generated/model'
import { MANAGE_WORKSPACE_STATE_STORAGE_KEY } from '@/shared/storage/persistKeys'

const mockState = vi.hoisted(() => {
  const storageMap = new Map<string, ReturnType<typeof ref>>()
  const storageOptions = new Map<string, unknown>()
  return {
    storageMap,
    storageOptions,
    push: vi.fn(),
    resolve: vi.fn(),
  }
})

const currentRoute = reactive<{
  name?: string
  path: string
  fullPath: string
  query: Record<string, string>
  meta: { workspace?: 'streamer' | 'user' }
}>({
  name: 'user-index',
  path: '/@test-streamer',
  fullPath: '/@test-streamer',
  query: {},
  meta: {},
})

const mockAccount = ref<Partial<ResponseAccountInfo>>({})

vi.mock('vue-router', () => ({
  useRoute: () => currentRoute,
  useRouter: () => ({
    push: mockState.push,
    resolve: mockState.resolve,
  }),
}))

vi.mock('@/api/account', () => ({
  useAccount: () => mockAccount,
}))

vi.mock('@/shared/storage/persist', () => ({
  usePersistedStorage: <T>(key: string, initialValue: T, options?: unknown) => {
    mockState.storageOptions.set(key, options)
    let entry = mockState.storageMap.get(key)
    if (!entry) {
      entry = ref(initialValue)
      mockState.storageMap.set(key, entry)
    }
    return entry
  },
}))

import {
  isAudienceOnlyAccount,
  type PersistedManageWorkspaceState,
  resolveDefaultWorkspace,
  useManageWorkspace,
} from '../useManageWorkspace'

describe('useManageWorkspace', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockState.storageMap.clear()
    mockState.storageOptions.clear()
    mockAccount.value = {}
    currentRoute.name = 'user-index'
    currentRoute.path = '/@test-streamer'
    currentRoute.fullPath = '/@test-streamer'
    currentRoute.query = {}
    currentRoute.meta = {}
    mockState.resolve.mockImplementation((path: string) => ({
      fullPath: path,
      meta: path.startsWith('/manage/user') ? { workspace: 'user' as const } : { workspace: 'streamer' as const },
    }))
  })

  it('按账号身份准确区分默认工作区', () => {
    expect(isAudienceOnlyAccount(null)).toBe(false)
    expect(resolveDefaultWorkspace(null)).toBe('streamer')

    // 仅通过 B 站弹幕认证登录的观众账号（未绑主播身份码）
    expect(
      resolveDefaultWorkspace({
        id: 1001,
        isBiliVerified: false,
        isBiliAuthed: true,
        biliUserAuthInfo: { id: 88 } as ResponseAccountInfo['biliUserAuthInfo'],
      }),
    ).toBe('user')

    // 仅带 isBiliAuthed 标记的观众账号
    expect(
      resolveDefaultWorkspace({
        id: 1002,
        isBiliVerified: false,
        isBiliAuthed: true,
      }),
    ).toBe('user')

    // 已绑主播身份码的主播账号（即使同时绑定了 B 站观众身份）
    expect(
      resolveDefaultWorkspace({
        id: 1003,
        isBiliVerified: true,
        isBiliAuthed: true,
        biliUserAuthInfo: { id: 99 } as ResponseAccountInfo['biliUserAuthInfo'],
      }),
    ).toBe('streamer')

    // 纯邮箱注册的新主播（未绑定 B 站观众身份）
    expect(
      resolveDefaultWorkspace({
        id: 1004,
        isBiliVerified: false,
        isBiliAuthed: false,
        bindEmail: 'vtuber@example.com',
      }),
    ).toBe('streamer')

    // Demo 体验账号
    expect(
      resolveDefaultWorkspace({
        id: 1005,
        isDemo: true,
        isBiliVerified: false,
        isBiliAuthed: true,
      }),
    ).toBe('streamer')
  })

  it('观众认证完成停留在公开页时默认指向用户中心，且不向存储写入默认值', async () => {
    mockAccount.value = {
      id: 2001,
      isBiliVerified: false,
      isBiliAuthed: true,
      biliUserAuthInfo: { id: 66 } as ResponseAccountInfo['biliUserAuthInfo'],
    }

    const scope = effectScope()
    const ws = scope.run(() => useManageWorkspace())!

    expect(mockState.storageOptions.get(MANAGE_WORKSPACE_STATE_STORAGE_KEY)).toEqual({ writeDefaults: false })
    expect(ws.lastWorkspace.value).toBe('user')
    await ws.enterLastWorkspace()
    expect(mockState.push).toHaveBeenCalledWith('/manage/user/points')

    scope.stop()
  })

  it('切换不同账号时按 accountId 隔离工作区偏好与历史路由，避免串号', async () => {
    mockState.storageMap.set(
      MANAGE_WORKSPACE_STATE_STORAGE_KEY,
      ref<PersistedManageWorkspaceState>({
        accountId: 3001,
        workspace: 'streamer',
        routes: { streamer: '/manage/lottery', user: '/manage/user/orders' },
      }),
    )

    // 未登出直接切到另一个观众账号 3002
    mockAccount.value = {
      id: 3002,
      isBiliVerified: false,
      isBiliAuthed: true,
    }

    const scope = effectScope()
    const ws = scope.run(() => useManageWorkspace())!

    expect(ws.lastWorkspace.value).toBe('user')
    await ws.enterLastWorkspace()
    expect(mockState.push).toHaveBeenLastCalledWith('/manage/user/points')

    // 切回主播账号 3001，仍恢复它自己的偏好与路由
    mockAccount.value = {
      id: 3001,
      isBiliVerified: true,
      isBiliAuthed: true,
    }
    await nextTick()
    expect(ws.lastWorkspace.value).toBe('streamer')
    await ws.enterLastWorkspace()
    expect(mockState.push).toHaveBeenLastCalledWith('/manage/lottery')

    // 切到未记录过的新主播账号 3003，不应继承其他账号的 user 偏好
    mockState.storageMap.get(MANAGE_WORKSPACE_STATE_STORAGE_KEY)!.value = {
      accountId: 3002,
      workspace: 'user',
      routes: { user: '/manage/user/orders' },
    }
    mockAccount.value = {
      id: 3003,
      isBiliVerified: true,
      isBiliAuthed: false,
    }
    await nextTick()
    expect(ws.lastWorkspace.value).toBe('streamer')
    await ws.enterLastWorkspace()
    expect(mockState.push).toHaveBeenLastCalledWith('/manage')

    scope.stop()
  })

  it('纯观众被误导进 /manage 过渡帧不覆盖偏好，进入 /manage/user/* 时剥离敏感与重定向 query 参数', async () => {
    mockAccount.value = {
      id: 4001,
      isBiliVerified: false,
      isBiliAuthed: true,
    }

    const scope = effectScope()
    const ws = scope.run(() => useManageWorkspace())!

    currentRoute.name = 'manage-index'
    currentRoute.path = '/manage'
    currentRoute.fullPath = '/manage'
    currentRoute.meta = { workspace: 'streamer' }
    await nextTick()

    expect(ws.lastWorkspace.value).toBe('user')

    currentRoute.name = 'bili-user-points'
    currentRoute.path = '/manage/user/points'
    currentRoute.fullPath = '/manage/user/points?tab=history&token=secret&auth=legacy&fromStreamerAutoRedirect=1#top'
    currentRoute.meta = { workspace: 'user' }
    await nextTick()

    expect(ws.lastWorkspace.value).toBe('user')
    const saved = mockState.storageMap.get(MANAGE_WORKSPACE_STATE_STORAGE_KEY)?.value as PersistedManageWorkspaceState
    expect(saved.accountId).toBe(4001)
    expect(saved.routes.user).toBe('/manage/user/points?tab=history')

    scope.stop()
  })
})
