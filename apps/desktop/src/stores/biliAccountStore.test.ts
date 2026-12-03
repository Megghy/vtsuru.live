import { afterEach, expect, it, vi } from 'vitest'

import { biliAccountStore, type BiliAccountItem } from './biliAccountStore'

const request = vi.hoisted(() => vi.fn())
vi.mock('../api/biliHttp', () => ({ biliPostFormJson: request, encWbi: async () => ({}) }))
vi.mock('../api/biliAuthApi', () => ({}))
vi.mock('../api/biliLiveApi', () => ({}))
vi.mock('../tauri/notifications', () => ({}))
vi.mock('../tauri/runtime', () => ({}))
vi.mock('../tauri/storage', () => ({}))
vi.mock('./desktopAuthStore', () => ({
  desktopAuthStore: { getState: () => ({ isDemoMode: false }) },
}))
vi.mock('./settingsStore', () => ({
  settingsStore: { getState: () => ({ settings: { pmInterval: 1500 } }) },
}))

const main: BiliAccountItem = {
  id: 'main',
  mid: 10,
  name: 'fixture',
  face: '',
  cookie: 'fixture',
  isValid: true,
  addedAt: 0,
}

afterEach(() => vi.useRealTimers())

it('waits for each private message result and rejects messages cleared from the queue', async () => {
  vi.useFakeTimers()
  const firstRequest = Promise.withResolvers<void>()
  request.mockReturnValueOnce(firstRequest.promise).mockRejectedValueOnce(new Error('发送失败'))
  biliAccountStore.setState({ accounts: [main] })
  const api = biliAccountStore.getState()
  const first = api.sendPrivateMessage(101, '第一条')
  const second = api.sendPrivateMessage(102, '第二条')
  const firstResult = expect(first).resolves.toBeUndefined()
  const secondResult = expect(second).rejects.toThrow('发送失败')
  await vi.advanceTimersByTimeAsync(0)
  expect(request).toHaveBeenCalledTimes(1)
  firstRequest.resolve()
  await firstResult
  await vi.advanceTimersByTimeAsync(1500)
  await secondResult

  const pendingRequest = Promise.withResolvers<void>()
  request.mockReturnValueOnce(pendingRequest.promise)
  const inFlight = api.sendPrivateMessage(103, '正在发送')
  const cancelled = api.sendPrivateMessage(104, '取消发送')
  const cancelResult = expect(cancelled).rejects.toThrow('从队列取消')
  api.clearPmQueue()
  pendingRequest.resolve()
  await inFlight
  await cancelResult
  expect(request.mock.calls.map(([, , form]) => form['msg[receiver_id]'])).toEqual([101, 102, 103])
})
