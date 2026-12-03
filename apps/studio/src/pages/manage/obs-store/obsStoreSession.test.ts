import { act, cleanup, renderHook } from '@testing-library/react'
import { attachObsStoreSession, createObsStoreScope } from '@vtsuru/obs-controls/session'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useObsStoreBridge } from '../../../../../obs/src/widgets/use-obs-store-bridge'

const mocks = vi.hoisted(() => ({
  request: vi.fn(),
  subscribe: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
  auth: { credentialRevision: 0, token: 'first-session' },
}))

vi.mock('@vtsuru/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@vtsuru/api')>()),
  getDefaultApiClient: () => ({ request: mocks.request }),
  getDefaultAuthSession: () => mocks.auth,
  getDefaultRealtimeBus: () => ({ subscribe: mocks.subscribe }),
}))
vi.mock('@vtsuru/ui', () => ({ toast: { success: mocks.success, error: mocks.error } }))
vi.mock('@vtsuru/api/generated/obs-store', () => ({
  getApiObsStoreSyncGetState: (params: unknown, options: RequestInit) =>
    mocks.request('/api/obs-store/sync/get-state', { ...options, params }),
}))

const get = '/api/obs-store/sync/get-state'
const post = '/api/obs-store/sync/update-state'
const scope = createObsStoreScope('12', 'video-collect', 'scene-a', false)

function snapshot(hash: string, data: Record<string, unknown>, updatedAt: number) {
  return { hash, changed: true, data: JSON.stringify(data), updatedAt }
}

function ok(data: unknown) {
  return { code: 200, data }
}

function saved(hash: string, updatedAt: number) {
  return ok({ hash, updatedAt, changed: false, data: null })
}

function posts() {
  return mocks.request.mock.calls
    .filter(([path]) => path === post)
    .map(([, { body }]) => ({ hash: body.expectedHash, data: JSON.parse(body.data) }))
}

function broadcast(topic: string, event: string, payload: unknown) {
  const subscription = mocks.subscribe.mock.calls.find(([t, e]) => t === topic && e === event)
  subscription?.[2](payload)
}

const releases: (() => void)[] = []

function attach(target = scope) {
  const { session, release } = attachObsStoreSession(target)
  releases.push(release)
  return session
}

beforeEach(() => {
  vi.resetAllMocks()
  mocks.subscribe.mockReturnValue(() => {})
  mocks.auth.credentialRevision = 0
  mocks.auth.token = 'first-session'
  localStorage.clear()
  sessionStorage.clear()
})

afterEach(() => {
  cleanup()
  for (const release of releases.splice(0)) release()
  vi.unstubAllGlobals()
})

describe('OBS Store management', () => {
  it('rebases early nested edits on realtime and ignores a superseded initial GET', async () => {
    const initial = Promise.withResolvers<unknown>()
    mocks.request.mockReturnValueOnce(initial.promise).mockResolvedValueOnce(saved('saved', 21))
    localStorage.setItem(
      scope.transport.storageKey,
      JSON.stringify({ layout: { title: 'old', color: 'old' }, staleCache: true }),
    )
    const session = attach()
    session.updateLocal((previous) => ({ ...previous, layout: { title: 'draft', color: 'old' } }))
    const pushing = session.pushState()
    broadcast(
      scope.transport.topic,
      'StateChanged',
      snapshot('fresh', { layout: { title: 'remote', color: 'new' }, remoteOnly: 1 }, 20),
    )
    expect(session.store.getState().state.layout).toEqual({ title: 'draft', color: 'new' })
    expect(posts()).toEqual([])
    initial.resolve(ok(snapshot('stale', { layout: { title: 'old', color: 'stale' } }, 10)))
    await pushing
    expect(posts()).toEqual([
      { hash: 'fresh', data: { layout: { title: 'draft', color: 'new' }, remoteOnly: 1 } },
    ])
    expect(session.store.getState().hash).toBe('saved')
  })

  it('retries a 409 with the same submitted edits and keeps edits made during the POST', async () => {
    const firstPost = Promise.withResolvers<unknown>()
    mocks.request
      .mockResolvedValueOnce(ok(snapshot('a', { title: 'a', theme: 'old' }, 10)))
      .mockReturnValueOnce(firstPost.promise)
      .mockResolvedValueOnce(ok(snapshot('b', { title: 'b', theme: 'new', unknown: true }, 20)))
      .mockResolvedValueOnce(saved('c', 30))
    const session = attach()
    await vi.waitFor(() => expect(session.store.getState().loading).toBe(false))
    session.updateLocal((previous) => ({ ...previous, title: 'submitted' }))
    const pushing = session.pushState()
    await vi.waitFor(() => expect(posts()).toHaveLength(1))
    session.updateLocal((previous) => ({ ...previous, title: 'next draft' }))
    firstPost.resolve({ code: 409, message: 'conflict' })
    await pushing
    expect(posts()).toEqual([
      { hash: 'a', data: { title: 'submitted', theme: 'old' } },
      { hash: 'b', data: { title: 'submitted', theme: 'new', unknown: true } },
    ])
    expect(session.store.getState()).toMatchObject({
      hash: 'c',
      state: { title: 'next draft', theme: 'new' },
    })
    expect(mocks.success).toHaveBeenCalledOnce()
  })

  it('leaves newer realtime state in place when a POST acknowledges an older snapshot', async () => {
    const pendingPost = Promise.withResolvers<unknown>()
    mocks.request
      .mockResolvedValueOnce(ok(snapshot('initial', { title: 'old' }, 10)))
      .mockReturnValueOnce(pendingPost.promise)
    const session = attach()
    await vi.waitFor(() => expect(session.store.getState().loading).toBe(false))
    session.updateLocal((previous) => ({ ...previous, title: 'submitted' }))
    const pushing = session.pushState()
    await vi.waitFor(() => expect(posts()).toHaveLength(1))
    broadcast(scope.transport.topic, 'StateChanged', snapshot('newer', { title: 'newer' }, 30))
    pendingPost.resolve(saved('ack', 20))
    await pushing
    expect(session.store.getState()).toMatchObject({ hash: 'newer', state: { title: 'newer' } })
    expect(mocks.success).toHaveBeenCalledOnce()
  })

  it('does not send queued edits under a different account credential', async () => {
    const pendingGet = Promise.withResolvers<unknown>()
    mocks.request.mockReturnValueOnce(pendingGet.promise)
    const session = attach()
    session.updateLocal((previous) => ({ ...previous, title: 'first account draft' }))
    const pushing = session.pushState()
    mocks.auth.credentialRevision++
    mocks.auth.token = 'second-session'
    pendingGet.resolve(ok(snapshot('first-account', { title: 'old' }, 1)))
    await pushing
    expect(posts()).toEqual([])
    expect(mocks.error).toHaveBeenCalledWith(expect.stringContaining('登录状态已变更'))
    mocks.request.mockResolvedValueOnce(ok(snapshot('second-account', { title: 'other' }, 1)))
    const other = attach(createObsStoreScope('34', 'video-collect', 'scene-a', false))
    await vi.waitFor(() => expect(other.store.getState().state.title).toBe('other'))
    expect(session.store.getState().state.title).toBe('first account draft')
  })

  it('retains a draft through a failed load and failed push, then recovers it on remount', async () => {
    mocks.request.mockRejectedValue(new Error('offline'))
    const { session, release } = attachObsStoreSession(scope)
    session.updateLocal((previous) => ({ ...previous, title: 'draft' }))
    await session.pushState()
    expect(session.store.getState()).toMatchObject({ loadFailed: true, state: { title: 'draft' } })
    expect(posts()).toEqual([])
    expect(mocks.error).toHaveBeenCalledWith(expect.stringContaining('本地草稿已保留'))
    expect(mocks.success).not.toHaveBeenCalled()
    release()

    mocks.request.mockResolvedValueOnce(
      ok(snapshot('remote', { title: 'cloud', theme: 'remote' }, 1)),
    )
    const reopened = attach()
    await vi.waitFor(() => expect(reopened.store.getState().loading).toBe(false))
    expect(reopened.store.getState()).toMatchObject({
      loadFailed: false,
      state: { title: 'draft', theme: 'remote' },
    })
    mocks.request.mockResolvedValueOnce(ok(snapshot('other', { title: 'other channel' }, 2)))
    const other = attach(createObsStoreScope('12', 'video-collect', 'scene-b', false))
    await vi.waitFor(() => expect(other.store.getState().state.title).toBe('other channel'))
  })

  it('keeps reset as a replacement across 409 and publishes video patches independently', async () => {
    mocks.request
      .mockResolvedValueOnce(ok(snapshot('a', { theme: 'cloud', obsolete: 1 }, 10)))
      .mockResolvedValueOnce(saved('b', 20))
      .mockResolvedValueOnce({ code: 409, message: 'conflict' })
      .mockResolvedValueOnce(ok(snapshot('c', { theme: 'new', obsolete: 2 }, 30)))
      .mockResolvedValueOnce(saved('d', 40))
    const session = attach()
    session.updateLocal((previous) => ({ ...previous, theme: 'draft' }))
    await session.pushPatch({ currentBvid: 'BV1' }, true)
    expect(posts()[0]).toEqual({
      hash: 'a',
      data: { theme: 'cloud', obsolete: 1, currentBvid: 'BV1' },
    })
    expect(session.store.getState().state.theme).toBe('draft')
    expect(mocks.success).not.toHaveBeenCalled()

    await session.resetDefault()
    const [, firstReset, retriedReset] = posts()
    expect(firstReset?.hash).toBe('b')
    expect(retriedReset?.hash).toBe('c')
    expect(retriedReset?.data).toEqual(firstReset?.data)
    expect(retriedReset?.data).not.toHaveProperty('obsolete')
    expect(session.store.getState().state).not.toHaveProperty('obsolete')
  })
})

describe('OBS Store source', () => {
  it('keeps a realtime snapshot received while an older GET is pending', async () => {
    const pendingGet = Promise.withResolvers<unknown>()
    mocks.request.mockReturnValueOnce(pendingGet.promise)
    const { result } = renderHook(() => useObsStoreBridge('12', 'video-collect', 'scene-a'))
    act(() => {
      broadcast(scope.transport.topic, 'StateChanged', snapshot('fresh', { title: 'fresh' }, 20))
    })
    await act(async () => pendingGet.resolve(ok(snapshot('stale', { title: 'stale' }, 10))))
    expect(result.current).toMatchObject({ hash: 'fresh', state: { raw: { title: 'fresh' } } })
    expect(result.current.connected).toBe(false)
  })

  it('coalesces refreshes received during a GET and discards superseded replies', async () => {
    const channels = new Map<string, (event: MessageEvent) => void>()
    vi.stubGlobal(
      'BroadcastChannel',
      class {
        constructor(private name: string) {}
        addEventListener(_type: string, listener: (event: MessageEvent) => void) {
          channels.set(this.name, listener)
        }
        close() {
          channels.delete(this.name)
        }
      },
    )
    const first = Promise.withResolvers<unknown>()
    const second = Promise.withResolvers<unknown>()
    mocks.request.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise)
    const { result } = renderHook(() => useObsStoreBridge('12', 'video-collect', 'scene-a'))
    const call = mocks.subscribe.mock.calls.find(([, event]) => event === 'StateChanged')
    expect(call?.[0]).toBe(scope.transport.topic)
    expect(result.current.connected).toBe(false)
    act(() => call?.[4](true))
    expect(result.current.connected).toBe(true)
    act(() => call?.[4](false))
    expect(result.current.connected).toBe(false)

    await act(async () => {
      const send = channels.get(scope.transport.broadcast)
      send?.(new MessageEvent('message', { data: { type: 'refresh' } }))
      send?.(new MessageEvent('message', { data: { type: 'refresh' } }))
      first.resolve(ok(snapshot('stale', { title: 'old', obsolete: 1 }, 10)))
    })
    expect(mocks.request.mock.calls.map(([path]) => path)).toEqual([get, get])
    expect(result.current.hash).toBe('')
    await act(async () => second.resolve(ok(snapshot('new', { title: 'new' }, 20))))
    expect(result.current).toMatchObject({ hash: 'new', state: { raw: { title: 'new' } } })
    expect(mocks.request).toHaveBeenCalledTimes(2)
  })
})
