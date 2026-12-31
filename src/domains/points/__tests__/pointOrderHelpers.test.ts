// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'

import { GoodsTypes } from '@/api/generated/model'

import { extractOrderVirtualKeys, resolveSafeCollectUrl } from '../pointOrderHelpers'

describe('pointOrderHelpers', () => {
  it('resolveSafeCollectUrl allows http/https and rejects unsafe protocols', () => {
    expect(resolveSafeCollectUrl('https://docs.qq.com/form/123')).toEqual({
      href: 'https://docs.qq.com/form/123',
      canEmbed: true,
    })
    expect(resolveSafeCollectUrl('  http://example.com/a  ')).toEqual({
      href: 'http://example.com/a',
      canEmbed: false,
    })
    expect(resolveSafeCollectUrl('javascript:alert(1)')).toBeNull()
    expect(resolveSafeCollectUrl('data:text/html,hi')).toBeNull()
    expect(resolveSafeCollectUrl('')).toBeNull()
    expect(resolveSafeCollectUrl(null)).toBeNull()
  })

  it('extractOrderVirtualKeys merges assignedVirtualKeys and selectedSubItems keys without duplicates', () => {
    const keys = extractOrderVirtualKeys({
      assignedVirtualKeys: ['KEY-1', 'KEY-2', 'KEY-1'],
      selectedSubItems: [
        {
          subItemId: 1,
          nameSnapshot: '款式A',
          priceSnapshot: 10,
          quantity: 1,
          typeSnapshot: GoodsTypes.Virtual,
          assignedVirtualKeys: ['KEY-2', 'SUB-1'],
        },
        {
          subItemId: 2,
          nameSnapshot: '款式B',
          priceSnapshot: 20,
          quantity: 1,
          typeSnapshot: GoodsTypes.Virtual,
          assignedVirtualKeys: ['  SUB-2  ', ''],
        },
      ],
    })
    expect(keys).toEqual(['KEY-1', 'KEY-2', 'SUB-1', 'SUB-2'])
  })
})
