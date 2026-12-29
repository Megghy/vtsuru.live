import { beforeEach, describe, expect, it, vi } from 'vitest'

const mockGet = vi.fn()
const mockPost = vi.fn()

vi.mock('@/shared/config', () => ({
  getApiBaseUrl: () => 'https://api.vtsuru.live/api',
}))

vi.mock('@/api/query', () => ({
  QueryGetAPI: (...args: unknown[]) => mockGet(...args),
  QueryPostAPI: (...args: unknown[]) => mockPost(...args),
  unwrapOk: <T>(resp: { code: number; message?: string; data: T }, failMsg: string) => {
    if (resp.code !== 200) throw new Error(resp.message || failMsg)
    return resp.data
  },
}))

import { createManualGuardEvent, deleteGuardEvent, queryDanmakuEvents } from '@/api/danmakuEvents'
import { EventDataTypes } from '@/api/generated/model'
import {
  createDefaultRealtimeFilter,
  createWebhookEndpoint,
  deleteWebhookEndpoint,
  kickWsSession,
  listWebhookDeliveries,
  listWebhookEndpoints,
  listWsSessions,
  pingWebhookEndpoint,
  rotateWebhookSecret,
  toggleWebhookEndpoint,
  updateWebhookEndpoint,
} from '@/api/webhookEndpoint'

describe('danmakuEvents & webhookEndpoint API contracts', () => {
  beforeEach(() => {
    mockGet.mockReset()
    mockPost.mockReset()
  })

  it('serializes queryDanmakuEvents multi-type, cursor and filter query params accurately', async () => {
    mockGet.mockResolvedValueOnce({
      code: 200,
      data: {
        items: [],
        nextCursor: '1735000000000:42:01940000000070008000000000000001',
        hasMore: true,
      },
    })

    const res = await queryDanmakuEvents({
      startMs: 1734900000000,
      endMs: 1735000000000,
      types: [EventDataTypes.Guard, EventDataTypes.SC, EventDataTypes.Message],
      paidOnly: true,
      keyword: '晚安',
      uid: 123456,
      cursor: '1734990000000:10:01940000000070008000000000000000',
      limit: 100,
      order: 'desc',
    })

    expect(res.hasMore).toBe(true)
    expect(mockGet).toHaveBeenCalledTimes(1)
    const [url, search] = mockGet.mock.calls[0] as [string, URLSearchParams]
    expect(url).toBe('https://api.vtsuru.live/api/danmaku/events')
    expect(search.get('startMs')).toBe('1734900000000')
    expect(search.get('endMs')).toBe('1735000000000')
    expect(search.getAll('types')).toEqual(['0', '1', '3'])
    expect(search.get('paidOnly')).toBe('true')
    expect(search.get('keyword')).toBe('晚安')
    expect(search.get('uid')).toBe('123456')
    expect(search.get('cursor')).toBe('1734990000000:10:01940000000070008000000000000000')
    expect(search.get('limit')).toBe('100')
    expect(search.get('order')).toBe('desc')
  })

  it('sends { eventId } UUID payload on deleteGuardEvent and manual guard creation', async () => {
    mockPost.mockResolvedValueOnce({ code: 200, data: 'ok' })
    await deleteGuardEvent('01940000-0000-7000-8000-000000000099')
    expect(mockPost).toHaveBeenCalledWith('https://api.vtsuru.live/api/event/guard/delete', {
      eventId: '01940000-0000-7000-8000-000000000099',
    })

    mockPost.mockResolvedValueOnce({
      code: 200,
      data: { eventId: '01940000-0000-7000-8000-000000000100' },
    })
    await createManualGuardEvent({
      uid: 42,
      uname: '测试舰长',
      msg: '舰长',
      num: 1,
    })
    expect(mockPost).toHaveBeenLastCalledWith('https://api.vtsuru.live/api/event/guard/manual', {
      uid: 42,
      uname: '测试舰长',
      msg: '舰长',
      num: 1,
    })
  })

  it('calls all 10 webhook-endpoint and ws-sessions endpoints with locked routes and payloads', async () => {
    mockGet.mockResolvedValue({ code: 200, data: {} })
    mockPost.mockResolvedValue({ code: 200, data: {} })

    await listWebhookEndpoints()
    expect(mockGet).toHaveBeenLastCalledWith('https://api.vtsuru.live/api/webhook-endpoint/list')

    const filter = createDefaultRealtimeFilter()
    await createWebhookEndpoint({
      name: 'Bot',
      url: 'https://bot.example.com/hook',
      deliveryMode: 'batch',
      batchWindowMs: 200,
      maxBatchSize: 50,
      filter,
    })
    expect(mockPost).toHaveBeenLastCalledWith('https://api.vtsuru.live/api/webhook-endpoint/create', {
      name: 'Bot',
      url: 'https://bot.example.com/hook',
      deliveryMode: 'batch',
      batchWindowMs: 200,
      maxBatchSize: 50,
      filter,
    })

    await updateWebhookEndpoint({
      id: 7,
      name: 'Bot2',
      url: 'https://bot.example.com/hook2',
      deliveryMode: 'single',
      batchWindowMs: 200,
      maxBatchSize: 50,
      filter,
    })
    expect(mockPost).toHaveBeenLastCalledWith('https://api.vtsuru.live/api/webhook-endpoint/update', {
      id: 7,
      name: 'Bot2',
      url: 'https://bot.example.com/hook2',
      deliveryMode: 'single',
      batchWindowMs: 200,
      maxBatchSize: 50,
      filter,
    })

    await toggleWebhookEndpoint(7, false)
    expect(mockPost).toHaveBeenLastCalledWith('https://api.vtsuru.live/api/webhook-endpoint/toggle', {
      id: 7,
      isEnabled: false,
    })

    await rotateWebhookSecret(7, 24)
    expect(mockPost).toHaveBeenLastCalledWith('https://api.vtsuru.live/api/webhook-endpoint/rotate-secret', {
      id: 7,
      gracePeriodHours: 24,
    })

    await deleteWebhookEndpoint(7)
    expect(mockPost).toHaveBeenLastCalledWith('https://api.vtsuru.live/api/webhook-endpoint/delete', { id: 7 })

    await pingWebhookEndpoint(7)
    expect(mockPost).toHaveBeenLastCalledWith('https://api.vtsuru.live/api/webhook-endpoint/ping', { id: 7 })

    await listWebhookDeliveries({ endpointId: 7, onlyFailed: true, limit: 50 })
    expect(mockGet).toHaveBeenLastCalledWith('https://api.vtsuru.live/api/webhook-endpoint/deliveries', {
      endpointId: 7,
      onlyFailed: true,
      limit: 50,
    })

    await listWsSessions()
    expect(mockGet).toHaveBeenLastCalledWith('https://api.vtsuru.live/api/webhook-endpoint/ws-sessions')

    await kickWsSession('ws_sess_1')
    expect(mockPost).toHaveBeenLastCalledWith('https://api.vtsuru.live/api/webhook-endpoint/ws-sessions/kick', {
      sessionId: 'ws_sess_1',
    })
  })
})
