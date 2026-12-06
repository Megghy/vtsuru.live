/* oxlint-disable eslint/no-extend-native, unicorn/no-array-sort, unicorn/no-array-reverse */

/**
 * 运行时标准 API 垫片：
 * vite.config.mts 的 build.target 仅做语法降级，不注入 ES2022–2024 内置方法；
 * 为 Chrome 90+ / Safari 15+ 等旧版内置浏览器提供轻量、幂等的原生方法兜底。
 */
export function installRuntimePolyfills(): void {
  if (typeof Object.hasOwn !== 'function') {
    Object.defineProperty(Object, 'hasOwn', {
      value(obj: object, prop: PropertyKey): boolean {
        if (obj == null) {
          throw new TypeError('Cannot convert undefined or null to object')
        }
        return Object.prototype.hasOwnProperty.call(Object(obj), prop)
      },
      writable: true,
      configurable: true,
    })
  }

  if (typeof Array.prototype.toSorted !== 'function') {
    Object.defineProperty(Array.prototype, 'toSorted', {
      value<T>(this: T[], compareFn?: (a: T, b: T) => number): T[] {
        return Array.prototype.slice.call(this).sort(compareFn)
      },
      writable: true,
      configurable: true,
    })
  }

  if (typeof Array.prototype.toReversed !== 'function') {
    Object.defineProperty(Array.prototype, 'toReversed', {
      value<T>(this: T[]): T[] {
        return Array.prototype.slice.call(this).reverse()
      },
      writable: true,
      configurable: true,
    })
  }

  if (typeof Map.groupBy !== 'function') {
    Object.defineProperty(Map, 'groupBy', {
      value<K, T>(items: Iterable<T>, keySelector: (item: T, index: number) => K): Map<K, T[]> {
        const result = new Map<K, T[]>()
        let index = 0
        for (const item of items) {
          const key = keySelector(item, index++)
          const bucket = result.get(key)
          if (bucket) {
            bucket.push(item)
          } else {
            result.set(key, [item])
          }
        }
        return result
      },
      writable: true,
      configurable: true,
    })
  }
}

installRuntimePolyfills()
