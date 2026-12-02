import { beforeEach, describe, expect, it } from 'vitest'

import { ApiEndpointManager, DEFAULT_API_ORIGINS } from './endpoints'

describe('ApiEndpointManager', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
  })

  it('fails over from main to failover in production and resolves /f/ file URLs', () => {
    const manager = new ApiEndpointManager({ isDev: false })
    expect(manager.origin).toBe(DEFAULT_API_ORIGINS.main)
    expect(manager.resolveFileUrl('/f/abc123')).toBe('https://api.vtsuru.suki.club/f/abc123')

    expect(manager.markFailover()).toBe(true)
    expect(manager.origin).toBe(DEFAULT_API_ORIGINS.failover)
    expect(manager.resolveFileUrl('/f/abc123')).toBe(
      'https://failover-api.vtsuru.suki.club/f/abc123',
    )
    expect(manager.markFailover()).toBe(false)
  })

  it('uses local dev endpoint when isDev and useLocalDev are enabled', () => {
    const manager = new ApiEndpointManager({ isDev: true, useLocalDev: true })
    expect(manager.origin).toBe(DEFAULT_API_ORIGINS.local)
    expect(manager.apiBaseUrl).toBe('http://localhost:5010/api/')
    expect(manager.hubBaseUrl).toBe('http://localhost:5010/hub/')
  })
})
