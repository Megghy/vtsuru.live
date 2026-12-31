// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'

const apiState = {
  fail: false,
  selected: 'main' as 'main' | 'failover',
}

vi.mock('@/shared/config', () => ({
  selectedAPIKey: {
    get value() {
      return apiState.selected
    },
  },
  apiFail: {
    get value() {
      return apiState.fail
    },
    set value(v: boolean) {
      apiState.fail = v
    },
  },
  isManagedAPIUrl: (url: string) =>
    url.startsWith('https://api.vtsuru.suki.club/') ||
    url.startsWith('https://failover-api.vtsuru.suki.club/') ||
    url.startsWith('http://localhost:5010/'),
  mapToCurrentAPI: (url: string) =>
    apiState.fail
      ? url.replace('https://api.vtsuru.suki.club/', 'https://failover-api.vtsuru.suki.club/')
      : url.replace('https://failover-api.vtsuru.suki.club/', 'https://api.vtsuru.suki.club/'),
  markAPIFailover: () => {
    if (apiState.selected !== 'main' || apiState.fail) return false
    apiState.fail = true
    return true
  },
  getAPIUrl: (key: string) =>
    key === 'failover' ? 'https://failover-api.vtsuru.suki.club/' : 'https://api.vtsuru.suki.club/',
  resolveFileUrl: (path: string) => path,
}))

const authState = {
  cookie: undefined as { cookie: string; refreshDate: number } | undefined,
  demoToken: null as string | null,
}

vi.mock('@/api/auth', () => ({
  cookie: {
    get value() {
      return authState.cookie
    },
    set value(v: { cookie: string; refreshDate: number } | undefined) {
      authState.cookie = v
    },
  },
  getActiveAuthToken: () => authState.cookie?.cookie || authState.demoToken || undefined,
}))

import {
  DEMO_READ_ONLY_HEADER,
  DemoReadOnlyError,
  isDemoReadOnlyError,
  isDemoReadOnlyResponse,
  QueryGetAPI,
  QueryPostAPIWithParams,
  QueryRequestError,
  registerDemoReadOnlyHandler,
  unwrapOk,
} from '../query'

const MAIN = 'https://api.vtsuru.suki.club/api/point/get-orders'
const FAILOVER = 'https://failover-api.vtsuru.suki.club/api/point/get-orders'
const okBody = { code: 200, message: 'ok', data: [1] }

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

describe('QueryGetAPI failover', () => {
  beforeEach(() => {
    apiState.fail = false
    apiState.selected = 'main'
    authState.cookie = undefined
    authState.demoToken = null
    registerDemoReadOnlyHandler(null)
    vi.restoreAllMocks()
  })

  it('并发主节点失败时，所有请求都切到备用节点重试', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.startsWith('https://api.vtsuru.suki.club/')) {
        throw new TypeError('Failed to fetch')
      }
      return jsonResponse(okBody)
    })
    vi.stubGlobal('fetch', fetchMock)

    const results = await Promise.all([QueryGetAPI(MAIN), QueryGetAPI(MAIN), QueryGetAPI(MAIN)])

    expect(results.every((r) => r.code === 200)).toBe(true)
    expect(apiState.fail).toBe(true)
    expect(
      fetchMock.mock.calls.some((call) => String(call[0]).startsWith('https://failover-api.vtsuru.suki.club/')),
    ).toBe(true)
  })

  it('空 404 不当成网络失败，也不切备用节点', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('', { status: 404 })),
    )

    await expect(QueryGetAPI(MAIN)).rejects.toMatchObject({
      name: 'QueryRequestError',
      message: '请求失败 (404)',
    })
    expect(apiState.fail).toBe(false)
  })

  it('备用节点自己失败时不再重试', async () => {
    apiState.fail = true
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        expect(String(input)).toBe(FAILOVER)
        throw new TypeError('Failed to fetch')
      }),
    )

    await expect(QueryGetAPI(MAIN)).rejects.toBeInstanceOf(QueryRequestError)
  })

  it('显式传入的 Authorization 优先于本地保存的 cookie', async () => {
    authState.cookie = { cookie: 'stored-jwt-cookie', refreshDate: Date.now() }
    let capturedHeaders: Record<string, string> = {}
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
        capturedHeaders = (init?.headers as Record<string, string>) ?? {}
        return jsonResponse(okBody)
      }),
    )

    await QueryGetAPI(MAIN, undefined, [['Authorization', 'Bearer explicit-token']])
    expect(capturedHeaders.Authorization).toBe('Bearer explicit-token')
  })

  it('未提供 Authorization 时自动注入本地 cookie', async () => {
    authState.cookie = { cookie: 'stored-jwt-cookie', refreshDate: Date.now() }
    let capturedHeaders: Record<string, string> = {}
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
        capturedHeaders = (init?.headers as Record<string, string>) ?? {}
        return jsonResponse(okBody)
      }),
    )

    await QueryGetAPI(MAIN)
    expect(capturedHeaders.Authorization).toBe('Bearer stored-jwt-cookie')
  })

  it('无持久化 cookie 时自动使用演示会话 token 且仅响应头即可触发只读回调', async () => {
    authState.demoToken = 'demo-session-jwt'
    let capturedHeaders: Record<string, string> = {}
    const onBlocked = vi.fn()
    registerDemoReadOnlyHandler(onBlocked)
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
        capturedHeaders = (init?.headers as Record<string, string>) ?? {}
        return new Response(JSON.stringify({ code: 403, message: '仅响应头提示', data: {} }), {
          status: 200,
          headers: { 'Content-Type': 'application/json', [DEMO_READ_ONLY_HEADER]: '1' },
        })
      }),
    )

    const resp = await QueryGetAPI(MAIN)
    expect(capturedHeaders.Authorization).toBe('Bearer demo-session-jwt')
    expect(resp.code).toBe(403)
    expect(isDemoReadOnlyResponse(resp)).toBe(true)
    expect(onBlocked).toHaveBeenCalledWith('仅响应头提示')
    let caught: unknown
    try {
      unwrapOk(resp, '保存失败')
    } catch (err) {
      caught = err
    }
    expect(caught).toBeInstanceOf(DemoReadOnlyError)
    expect(isDemoReadOnlyError(caught)).toBe(true)
    expect(isDemoReadOnlyError(new Error('其他错误'))).toBe(false)
  })

  it('仅 JSON demoReadOnly 标记也可触发只读回调', async () => {
    const onBlocked = vi.fn()
    registerDemoReadOnlyHandler(onBlocked)
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse({ code: 403, message: '仅标记提示', data: { demoReadOnly: true } })),
    )

    const resp = await QueryGetAPI(MAIN)
    expect(resp.code).toBe(403)
    expect(isDemoReadOnlyResponse(resp)).toBe(true)
    expect(onBlocked).toHaveBeenCalledWith('仅标记提示')
    expect(() => unwrapOk(resp, '保存失败')).toThrow(DemoReadOnlyError)
  })

  it('带只读头的空响应体也触发兜底只读回调', async () => {
    const onBlocked = vi.fn()
    registerDemoReadOnlyHandler(onBlocked)
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('', { status: 403, headers: { [DEMO_READ_ONLY_HEADER]: '1' } })),
    )

    await expect(QueryGetAPI(MAIN)).rejects.toBeInstanceOf(QueryRequestError)
    expect(onBlocked).toHaveBeenCalledWith('当前为体验模式，注册后可保存修改')
  })

  it('未提供 Authorization 时不向第三方域名注入本地 cookie', async () => {
    authState.cookie = { cookie: 'stored-jwt-cookie', refreshDate: Date.now() }
    let capturedHeaders: Record<string, string> = {}
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
        capturedHeaders = (init?.headers as Record<string, string>) ?? {}
        return jsonResponse(okBody)
      }),
    )

    await QueryGetAPI('https://evil.example.com/collect')
    expect(capturedHeaders.Authorization).toBeUndefined()
  })

  it('开发调试 API 端点正常注入 Authorization 且真实 isManagedAPIUrl 兼容 debugAPI', async () => {
    authState.cookie = { cookie: 'stored-jwt-cookie', refreshDate: Date.now() }
    let capturedHeaders: Record<string, string> = {}
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
        capturedHeaders = (init?.headers as Record<string, string>) ?? {}
        return jsonResponse(okBody)
      }),
    )

    await QueryGetAPI('http://localhost:5010/api/account/self')
    expect(capturedHeaders.Authorization).toBe('Bearer stored-jwt-cookie')

    const actualApi = await vi.importActual<typeof import('@/shared/config/api')>('@/shared/config/api')
    expect(actualApi.isManagedAPIUrl('https://api.vtsuru.suki.club/api/vtsuru/version')).toBe(true)
    expect(actualApi.isManagedAPIUrl('https://failover-api.vtsuru.suki.club/api/vtsuru/version')).toBe(true)
    expect(actualApi.isManagedAPIUrl('https://evil.example.com/collect')).toBe(false)
    expect(actualApi.isManagedAPIUrl('https://api.vtsuru.suki.club.evil.com/api')).toBe(false)
    expect(actualApi.isManagedAPIUrl(new URL('api/account/self', actualApi.getCurrentAPIUrl()).toString())).toBe(true)
  })

  it('QueryPostAPIWithParams 保留 URLSearchParams 中的重复键', async () => {
    let requestedUrl = ''
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        requestedUrl = String(input)
        return jsonResponse({ code: 200, message: 'ok', data: 3 })
      }),
    )

    const params = new URLSearchParams()
    params.append('id', 'a')
    params.append('id', 'b')
    params.append('id', 'c')
    await QueryPostAPIWithParams('https://api.vtsuru.suki.club/api/notification/read', params)

    expect(requestedUrl).toBe('https://api.vtsuru.suki.club/api/notification/read?id=a&id=b&id=c')
  })
})
