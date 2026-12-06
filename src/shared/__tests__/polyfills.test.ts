/* oxlint-disable eslint/no-extend-native */
import { afterEach, describe, expect, it } from 'vitest'

import { installRuntimePolyfills } from '@/shared/polyfills'

describe('installRuntimePolyfills', () => {
  const originalHasOwn = Object.hasOwn
  const originalToSorted = Array.prototype.toSorted
  const originalToReversed = Array.prototype.toReversed
  const originalGroupBy = Map.groupBy

  afterEach(() => {
    Object.defineProperty(Object, 'hasOwn', { value: originalHasOwn, writable: true, configurable: true })
    Object.defineProperty(Array.prototype, 'toSorted', {
      value: originalToSorted,
      writable: true,
      configurable: true,
    })
    Object.defineProperty(Array.prototype, 'toReversed', {
      value: originalToReversed,
      writable: true,
      configurable: true,
    })
    Object.defineProperty(Map, 'groupBy', { value: originalGroupBy, writable: true, configurable: true })
  })

  it('在缺少 Object.hasOwn / Array.prototype.toSorted / toReversed / Map.groupBy 时安装可用垫片', () => {
    Reflect.deleteProperty(Object, 'hasOwn')
    Reflect.deleteProperty(Array.prototype, 'toSorted')
    Reflect.deleteProperty(Array.prototype, 'toReversed')
    Reflect.deleteProperty(Map, 'groupBy')

    installRuntimePolyfills()

    const nullProto = Object.create(null) as Record<string, number>
    nullProto.a = 1
    expect(Object.hasOwn(nullProto, 'a')).toBe(true)
    expect(Object.hasOwn(nullProto, 'b')).toBe(false)

    const source = [3, 1, 2]
    const sorted = source.toSorted((a, b) => a - b)
    expect(sorted).toEqual([1, 2, 3])
    expect(source.toReversed()).toEqual([2, 1, 3])
    expect(source).toEqual([3, 1, 2])

    const grouped = Map.groupBy(
      [
        { k: 'a', v: 1 },
        { k: 'b', v: 2 },
        { k: 'a', v: 3 },
      ],
      (item) => item.k,
    )
    expect(grouped.get('a')?.map((x) => x.v)).toEqual([1, 3])
    expect(grouped.get('b')?.map((x) => x.v)).toEqual([2])
  })
})
