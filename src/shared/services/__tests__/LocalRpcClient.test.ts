import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { connectLocalFetcher, probeLocalFetcher } from '@/shared/rpc/client'

import LocalRpcClient from '../DanmakuClients/LocalRpcClient'

vi.mock('@/shared/rpc/client', () => ({
  connectLocalFetcher: vi.fn(),
  probeLocalFetcher: vi.fn(),
}))

describe('LocalRpcClient liveness', () => {
  let client: LocalRpcClient
  let hello: ReturnType<typeof vi.fn>
  let close: ReturnType<typeof vi.fn>
  let lost: ReturnType<typeof vi.fn<() => void>>

  beforeEach(async () => {
    vi.useFakeTimers()
    hello = vi.fn()
    lost = vi.fn<() => void>()
    vi.mocked(probeLocalFetcher).mockResolvedValue({ name: 'fetcher', version: '1', rpc: true })
    vi.mocked(connectLocalFetcher).mockImplementation(async (_functions, onClose) => {
      close = vi.fn(() => onClose?.())
      return { rpc: { hello, danmakuSubscribe: vi.fn() }, close } as never
    })
    client = new LocalRpcClient()
    client.onConnectionLost = lost
    expect((await client.Start()).success).toBe(true)
  })

  afterEach(() => {
    client.Stop()
    vi.useRealTimers()
  })

  it.each([false, true])('closes a zombie socket and reports loss once (timeout: %s)', async (timeout) => {
    if (timeout) hello.mockReturnValue(new Promise(() => {}))
    else hello.mockRejectedValue(new Error('relay disconnected'))

    await vi.advanceTimersByTimeAsync(29_999)
    expect(hello).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(hello).toHaveBeenCalledOnce()
    if (timeout) {
      await vi.advanceTimersByTimeAsync(4_999)
      expect(lost).not.toHaveBeenCalled()
      await vi.advanceTimersByTimeAsync(1)
    }
    expect(client.state).toBe('disconnected')
    expect(close).toHaveBeenCalledOnce()
    expect(lost).toHaveBeenCalledOnce()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('keeps pinging after success and cancels a pending ping on Stop', async () => {
    hello.mockResolvedValueOnce({}).mockReturnValue(new Promise(() => {}))
    await vi.advanceTimersByTimeAsync(60_000)
    expect(hello).toHaveBeenCalledTimes(2)
    client.Stop()
    expect(vi.getTimerCount()).toBe(0)
    await vi.advanceTimersByTimeAsync(35_000)
    expect(lost).not.toHaveBeenCalled()
  })
})
