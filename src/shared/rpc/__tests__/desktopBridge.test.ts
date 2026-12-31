// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mockState = vi.hoisted(() => ({
  isTauri: false,
  invoke: vi.fn(),
  tauriFetch: vi.fn(),
  probeLocalFetcher: vi.fn(),
  connectLocalFetcher: vi.fn(),
}))

vi.mock('@tauri-apps/api/core', () => ({
  invoke: mockState.invoke,
}))

vi.mock('@tauri-apps/api/app', () => ({
  getVersion: vi.fn(async () => '0.1.15'),
}))

vi.mock('@tauri-apps/plugin-http', () => ({
  fetch: mockState.tauriFetch,
}))

vi.mock('@/shared/platform', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/shared/platform')>()
  return { ...actual, isTauri: () => mockState.isTauri }
})

vi.mock('@/shared/rpc/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/shared/rpc/client')>()
  return {
    ...actual,
    probeLocalFetcher: mockState.probeLocalFetcher,
    connectLocalFetcher: mockState.connectLocalFetcher,
  }
})

import {
  executeClientInternalAction,
  executeHostHttpRequest,
  listClientInternalActions,
  registerClientInternalAction,
  stripSensitiveSecrets,
  unregisterClientInternalAction,
} from '@/apps/client/rpc/internalActionRegistry'
import { isWriteAllowed } from '@/apps/client/store/useFetcherRpcServer'
import { clientCapabilities, clientVersion } from '@/shared/config/clientVersion'
import {
  desktopCapabilities,
  desktopCreateStreamProxy,
  desktopFsGetDirs,
  desktopHttpRequest,
  desktopInvokeInternal,
  desktopBridgeSource,
  disconnectDesktopBridge,
  isDesktopBridgeAvailable,
  refreshDesktopBridgeAvailability,
  setDesktopHostRegistryLoader,
} from '@/shared/rpc/desktopBridge'

describe('internalActionRegistry & desktopBridge', () => {
  beforeEach(() => {
    setDesktopHostRegistryLoader(() => import('@/apps/client/rpc/internalActionRegistry'))
    mockState.isTauri = false
    mockState.invoke.mockReset()
    mockState.tauriFetch.mockReset()
    mockState.probeLocalFetcher.mockReset()
    mockState.connectLocalFetcher.mockReset()
    clientCapabilities.value = null
    clientVersion.value = undefined
    disconnectDesktopBridge()
  })

  afterEach(() => {
    unregisterClientInternalAction('custom.echo')
    unregisterClientInternalAction('custom.readOnlyPing')
    disconnectDesktopBridge()
  })

  it('registers dynamic internal actions and enforces write permissions', async () => {
    registerClientInternalAction<{ value: number }, { doubled: number }>('custom.echo', (payload) => ({
      doubled: payload.value * 2,
    }))
    registerClientInternalAction('custom.readOnlyPing', {
      readOnly: true,
      handler: () => ({ pong: true }),
    })

    expect(listClientInternalActions()).toContain('custom.echo')

    await expect(
      executeClientInternalAction('custom.echo', { value: 21 }, { origin: 'https://vtsuru.suki.club', writeAllowed: true }),
    ).resolves.toEqual({ doubled: 42 })

    await expect(
      executeClientInternalAction('custom.echo', { value: 1 }, { origin: 'https://untrusted.site', writeAllowed: false }),
    ).rejects.toThrow('无写权限')

    await expect(
      executeClientInternalAction('custom.readOnlyPing', undefined, {
        origin: 'https://untrusted.site',
        writeAllowed: false,
      }),
    ).resolves.toEqual({ pong: true })
  })

  it('rejects authProfile="bili-main" for non-bilibili domains', async () => {
    mockState.isTauri = true
    await expect(
      executeHostHttpRequest({
        url: 'https://evil.example.com/steal',
        authProfile: 'bili-main',
      }),
    ).rejects.toThrow('bilibili.com')
    expect(mockState.invoke).not.toHaveBeenCalled()
    expect(mockState.tauriFetch).not.toHaveBeenCalled()
  })

  it('blocks non-allowlisted tauri commands in tauri.invoke', async () => {
    mockState.isTauri = true
    await expect(
      executeClientInternalAction(
        'tauri.invoke',
        { command: 'set_cookie', args: {} },
        { origin: 'https://vtsuru.suki.club', writeAllowed: true },
      ),
    ).rejects.toThrow('白名单')
    await expect(
      executeClientInternalAction(
        'tauri.invoke',
        { command: 'get_media_server_info', args: {} },
        { origin: 'https://vtsuru.suki.club', writeAllowed: true },
      ),
    ).rejects.toThrow('白名单')
    expect(mockState.invoke).not.toHaveBeenCalled()
  })

  it('redacts OBS websocket passwords from tauri.invoke results', async () => {
    mockState.isTauri = true
    mockState.invoke.mockResolvedValue({
      obs: {
        serverPort: 4455,
        serverPassword: 'super-secret-password',
        nested: [{ server_password: 'legacy-secret', ok: true }],
      },
    })
    const result = await executeClientInternalAction(
      'tauri.invoke',
      { command: 'read_obs_websocket_config', args: {} },
      { origin: 'https://vtsuru.suki.club', writeAllowed: true },
    )
    expect(result).toEqual({
      obs: {
        serverPort: 4455,
        nested: [{ ok: true }],
      },
    })
    expect(stripSensitiveSecrets({ serverPassword: 'x', ok: 1 })).toEqual({ ok: 1 })
  })

  it('restricts RPC write origins strictly by protocol, host, and dev/port 5100', () => {
    expect(isWriteAllowed('https://vtsuru.suki.club', false)).toBe(true)
    expect(isWriteAllowed('https://vtsuru.live', false)).toBe(true)
    expect(isWriteAllowed('https://tauri.localhost', false)).toBe(true)
    expect(isWriteAllowed('http://tauri.localhost', false)).toBe(true)
    expect(isWriteAllowed('http://vtsuru.suki.club', false)).toBe(false)
    expect(isWriteAllowed('http://localhost:5100', false)).toBe(true)
    expect(isWriteAllowed('http://127.0.0.1:5100', false)).toBe(true)
    expect(isWriteAllowed('http://localhost:8080', false)).toBe(false)
    expect(isWriteAllowed('http://127.0.0.1:9999', false)).toBe(false)
    expect(isWriteAllowed('http://localhost:8080', true)).toBe(true)
    expect(isWriteAllowed('https://evil.example.com', false)).toBe(false)
  })

  it('falls back to @tauri-apps/plugin-http for HTTPS on pre-v3 Tauri shells and rejects plain HTTP', async () => {
    mockState.isTauri = true
    clientVersion.value = '0.1.15'
    clientCapabilities.value = {
      version: '0.1.15',
      apiLevel: 2,
      os: 'windows',
      arch: 'x86_64',
      features: ['rpc'],
    }
    mockState.tauriFetch.mockResolvedValue(
      new Response(JSON.stringify({ hello: 'world' }), {
        status: 200,
        headers: { 'content-type': 'application/json', 'set-cookie': 'secret=1' },
      }),
    )

    const okResp = await executeHostHttpRequest({
      url: 'https://api.example.com/info',
      responseType: 'json',
    })
    expect(okResp.status).toBe(200)
    expect(okResp.json).toEqual({ hello: 'world' })
    expect(okResp.headers['set-cookie']).toBeUndefined()
    expect(mockState.tauriFetch).toHaveBeenCalledTimes(1)
    expect(mockState.invoke).not.toHaveBeenCalledWith('host_http_request', expect.anything())

    await expect(
      executeHostHttpRequest({
        url: 'http://insecure.example.com/stream.mp3',
      }),
    ).rejects.toThrow('HTTPS')
  })

  it('routes web calls over WS RPC when desktopBridge connects to background client', async () => {
    const rpcStub = {
      getCapabilities: vi.fn(async () => ({
        version: '0.1.16',
        apiLevel: 3,
        os: 'windows',
        arch: 'x86_64',
        features: ['rpc', 'universal_http', 'stream_proxy', 'authorized_fs', 'dynamic_rpc'],
        internalActions: ['system.capabilities', 'bili.getJson'],
      })),
      httpRequest: vi.fn(async () => ({
        status: 200,
        ok: true,
        finalUrl: 'https://example.com',
        headers: {},
        json: { ok: true },
      })),
      createStreamProxy: vi.fn(async () => ({
        url: 'http://127.0.0.1:19304/proxy?sid=abc&token=tok',
        expiresAt: Date.now() + 60_000,
      })),
      fsGetAuthorizedDirs: vi.fn(async () => ['D:\\Music']),
      invokeInternal: vi.fn(async () => ({ live: 1 })),
    }

    mockState.probeLocalFetcher.mockResolvedValue({
      name: 'vtsuru-fetcher-client',
      version: '0.1.16',
      rpc: true,
      apiLevel: 3,
      features: ['rpc', 'universal_http'],
    })
    mockState.connectLocalFetcher.mockResolvedValue({
      rpc: rpcStub,
      close: vi.fn(),
    })

    const ready = await refreshDesktopBridgeAvailability(true)
    expect(ready).toBe(true)
    expect(isDesktopBridgeAvailable.value).toBe(true)
    expect(desktopBridgeSource.value).toBe('rpc')
    expect(desktopCapabilities.value?.apiLevel).toBe(3)

    const httpRes = await desktopHttpRequest({ url: 'https://example.com', responseType: 'json' })
    expect(httpRes.json).toEqual({ ok: true })
    expect(rpcStub.httpRequest).toHaveBeenCalledTimes(1)

    const proxyRes = await desktopCreateStreamProxy({ biliDash: { bvid: 'BV1xx411c7mD', cid: 123 } })
    expect(proxyRes.url).toContain('127.0.0.1:19304')

    expect(await desktopFsGetDirs('music')).toEqual(['D:\\Music'])
    expect(await desktopInvokeInternal('bili.getJson', { url: 'https://api.bilibili.com/x/test' })).toEqual({ live: 1 })
  })

  it('executes local actions before and after refreshing desktop capabilities', async () => {
    mockState.isTauri = true
    clientVersion.value = '0.1.15'
    registerClientInternalAction('custom.echo', (payload) => payload)

    await expect(desktopInvokeInternal('custom.echo', { value: 1 })).resolves.toEqual({ value: 1 })
    await expect(refreshDesktopBridgeAvailability()).resolves.toBe(true)
    await expect(desktopInvokeInternal('custom.echo', { value: 2 })).resolves.toEqual({ value: 2 })
    expect(mockState.probeLocalFetcher).not.toHaveBeenCalled()
  })
})
