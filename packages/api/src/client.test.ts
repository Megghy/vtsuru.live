import { describe, expect, it, vi } from 'vitest'
import { z } from 'zod'

import { ApiClient, ApiHttpError } from './client'

describe('ApiClient', () => {
  it('rotates endpoints on failover and validates response at boundary', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ ok: true, count: 42 }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    )

    const client = new ApiClient({
      endpoints: ['https://api-a.example.com', 'https://api-b.example.com'],
      getAuthToken: () => 'tok-123',
      getImpersonateUser: () => '42',
    })

    expect(client.baseUrl).toBe('https://api-a.example.com')
    expect(client.failover()).toBe('https://api-b.example.com')

    const data = await client.request('/v1/ping', {
      schema: z.object({ ok: z.boolean(), count: z.number() }),
    })

    expect(data).toEqual({ ok: true, count: 42 })
    const [requestUrl, requestInit] = fetchSpy.mock.calls[0] ?? []
    expect(String(requestUrl)).toBe('https://api-b.example.com/v1/ping?as=42')
    expect(new Headers(requestInit?.headers).get('Authorization')).toBe('Bearer tok-123')

    fetchSpy.mockRestore()
  })

  it('throws ApiHttpError on non-2xx responses', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ message: 'denied' }), {
        status: 403,
        headers: { 'content-type': 'application/json' },
      }),
    )

    const client = new ApiClient({ endpoints: ['https://api.example.com'] })
    await expect(client.request('/v1/secret')).rejects.toBeInstanceOf(ApiHttpError)

    fetchSpy.mockRestore()
  })
})
