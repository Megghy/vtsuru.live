import { describe, expect, it } from 'vitest'

import { getProxiedBiliImageUrl } from '@/api/thank-you'
import { formatPeriodParts, getGuardBadgeTone, getInitialChar } from '@/domains/thank-you/helpers'
import { getThankYouTemplateMeta, THANK_YOU_TEMPLATES } from '@/domains/thank-you/types'

describe('thank-you helpers & template registry', () => {
  it('proxies allowlisted bilibili image hosts and upgrades http to https', () => {
    const proxied = getProxiedBiliImageUrl('http://i0.hdslb.com/bfs/live/gift.png')
    expect(proxied).toContain('/bili/image-proxy?url=')
    expect(decodeURIComponent(proxied.split('url=')[1])).toBe('https://i0.hdslb.com/bfs/live/gift.png')

    const avatarProxied = getProxiedBiliImageUrl('https://workers.vrp.moe/api/bilibili/avatar/123')
    expect(avatarProxied).toContain('/bili/image-proxy?url=')

    // Non-allowlisted URLs are returned as-is instead of hitting the proxy
    expect(getProxiedBiliImageUrl('https://cdn.example.com/pic.png')).toBe('https://cdn.example.com/pic.png')
    expect(getProxiedBiliImageUrl('data:image/png;base64,abc')).toBe('data:image/png;base64,abc')
    expect(getProxiedBiliImageUrl('')).toBe('')
  })

  it('formats same-day and multi-day periods cleanly', () => {
    const start = new Date(2026, 10, 14, 19, 0, 0).getTime()
    const endSameDay = new Date(2026, 10, 14, 22, 30, 0).getTime()
    const endRange = new Date(2026, 10, 30, 23, 59, 0).getTime()

    const single = formatPeriodParts(start, endSameDay)
    expect(single.periodFull).toBe('2026.11.14')
    expect(single.periodShort).toBe('11/14')
    expect(single.serialNumber).toBe('No. 20261114-20261114')

    const multi = formatPeriodParts(start, endRange)
    expect(multi.periodFull).toBe('2026.11.14 至 2026.11.30')
    expect(multi.periodShort).toBe('11/14 - 11/30')
    expect(multi.serialNumber).toBe('No. 20261114-20261130')
  })

  it('provides distinct guard tones and initial char fallback', () => {
    expect(getGuardBadgeTone('总督').stroke).not.toBe(getGuardBadgeTone('舰长').stroke)
    expect(getGuardBadgeTone('提督').stroke).not.toBe(getGuardBadgeTone('舰长').stroke)
    expect(getInitialChar('雾岚')).toBe('雾')
    expect(getInitialChar('   ')).toBe('?')
  })

  it('registers five distinct artistic templates with complete metadata', () => {
    expect(THANK_YOU_TEMPLATES).toHaveLength(5)
    const ids = new Set(THANK_YOU_TEMPLATES.map((t) => t.id))
    expect(ids.size).toBe(5)
    for (const tpl of THANK_YOU_TEMPLATES) {
      expect(getThankYouTemplateMeta(tpl.id).name).toBe(tpl.name)
      expect(tpl.swatches).toHaveLength(3)
      expect(tpl.defaultTitle.length).toBeGreaterThan(0)
    }
  })
})
