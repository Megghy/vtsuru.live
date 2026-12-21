import { describe, expect, it } from 'vitest'

import { getSafeExternalIframeUrl } from '@/apps/obs-scene/types'
import { isObsRoutePath, isPrivateOrLocalHostname } from '@/shared/utils/network'

describe('network & route security helpers', () => {
  it('isObsRoutePath 严格匹配 /obs 及其子路径', () => {
    expect(isObsRoutePath('/obs')).toBe(true)
    expect(isObsRoutePath('/obs/danmuji')).toBe(true)
    expect(isObsRoutePath('/obs-store')).toBe(false)
    expect(isObsRoutePath('/obs-store/')).toBe(false)
    expect(isObsRoutePath('/obs-store/clock')).toBe(false)
  })

  it('isPrivateOrLocalHostname 拦截回环、尾部点、0.0.0.0/8 与 IPv4 映射 IPv6', () => {
    for (const host of [
      'localhost',
      'localhost.',
      'sub.localhost',
      '127.0.0.1',
      '127.0.0.2',
      '127.255.255.254.',
      '0.0.0.0',
      '0.1.2.3',
      '::1',
      '[::1]',
      '::ffff:127.0.0.1',
      '[::ffff:7f00:1]',
      '[::ffff:7f00:2]',
      '10.0.0.1',
      '172.16.0.1',
      '192.168.1.1',
      '169.254.169.254',
      'fe80::1',
      'fc00::1',
    ]) {
      expect(isPrivateOrLocalHostname(host), host).toBe(true)
    }

    expect(isPrivateOrLocalHostname('example.com')).toBe(false)
    expect(isPrivateOrLocalHostname('8.8.8.8')).toBe(false)
    expect(isPrivateOrLocalHostname('2001:db8::1')).toBe(false)
  })

  it('getSafeExternalIframeUrl 拦截 127.0.0.2、localhost. 与 ::ffff:127.0.0.1', () => {
    expect(getSafeExternalIframeUrl('http://127.0.0.2:19304/')).toBeUndefined()
    expect(getSafeExternalIframeUrl('http://localhost.:5100/')).toBeUndefined()
    expect(getSafeExternalIframeUrl('http://[::ffff:127.0.0.1]:19304/')).toBeUndefined()
    expect(getSafeExternalIframeUrl('http://0x7f000001/')).toBeUndefined()
    expect(getSafeExternalIframeUrl('javascript:alert(1)')).toBeUndefined()
    expect(getSafeExternalIframeUrl('https://example.com/embed')).toBe('https://example.com/embed')
  })
})
