import { describe, expect, it } from 'vitest'

import { sanitizeAnalyticsUrl } from '../analytics'

describe('sanitizeAnalyticsUrl', () => {
  it('移除 token / access_token / jwt / key / as 等敏感 query 参数', () => {
    const url =
      'https://vtsuru.live/manage/danmuji?token=secret&access_token=a&jwt=j&key=k&as=admin&utm_source=bili&component=clock#top'
    const sanitized = sanitizeAnalyticsUrl(url)
    expect(sanitized).not.toContain('token=')
    expect(sanitized).not.toContain('access_token=')
    expect(sanitized).not.toContain('jwt=')
    expect(sanitized).not.toContain('key=')
    expect(sanitized).not.toContain('as=')
    expect(sanitized).toContain('utm_source=bili')
    expect(sanitized).toContain('component=clock')
  })

  it('对 /obs 及其子路径剥离全部 query 与 hash，不误伤 /obs-store/', () => {
    expect(sanitizeAnalyticsUrl('https://vtsuru.live/obs?token=obs-secret')).toBe('https://vtsuru.live/obs')
    expect(sanitizeAnalyticsUrl('https://vtsuru.live/obs/danmuji?token=obs-secret&room=123#frag')).toBe(
      'https://vtsuru.live/obs/danmuji',
    )
    expect(sanitizeAnalyticsUrl('https://vtsuru.live/obs-store/?component=clock&token=secret')).toBe(
      'https://vtsuru.live/obs-store/?component=clock',
    )
  })
})
