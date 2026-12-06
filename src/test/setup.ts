import { afterEach, beforeEach, vi } from 'vitest'

vi.mock('worker-timers', () => ({
  setTimeout: (...args: Parameters<typeof setTimeout>) => globalThis.setTimeout(...args),
  clearTimeout: (...args: Parameters<typeof clearTimeout>) => globalThis.clearTimeout(...args),
  setInterval: (...args: Parameters<typeof setInterval>) => globalThis.setInterval(...args),
  clearInterval: (...args: Parameters<typeof clearInterval>) => globalThis.clearInterval(...args),
}))

// 模拟 localStorage（修复 Node 22+ 实验性 localStorage 导致的属性未初始化问题）
function createStorageMock(): Storage {
  let store: Record<string, string> = {}
  return {
    getItem: (key: string) => (Object.prototype.hasOwnProperty.call(store, key) ? store[key] : null),
    setItem: (key: string, value: string) => {
      store[key] = String(value)
    },
    removeItem: (key: string) => {
      delete store[key]
    },
    clear: () => {
      store = {}
    },
    key: (index: number) => Object.keys(store)[index] ?? null,
    get length() {
      return Object.keys(store).length
    },
  }
}

const memoryLocalStorage = createStorageMock()
try {
  Object.defineProperty(globalThis, 'localStorage', {
    value: memoryLocalStorage,
    writable: true,
    configurable: true,
  })
} catch {}

// 模拟 window.matchMedia
if (typeof window !== 'undefined') {
  try {
    Object.defineProperty(window, 'localStorage', {
      value: memoryLocalStorage,
      writable: true,
      configurable: true,
    })
  } catch {}

  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  })

  // 模拟 ResizeObserver
  class MockResizeObserver {
    observe = vi.fn()
    unobserve = vi.fn()
    disconnect = vi.fn()
  }
  window.ResizeObserver = window.ResizeObserver || (MockResizeObserver as unknown as typeof ResizeObserver)

  // 模拟 IntersectionObserver
  class MockIntersectionObserver {
    observe = vi.fn()
    unobserve = vi.fn()
    disconnect = vi.fn()
  }
  window.IntersectionObserver =
    window.IntersectionObserver || (MockIntersectionObserver as unknown as typeof IntersectionObserver)

  // 模拟 scrollTo
  if (!Element.prototype.scrollTo) {
    Element.prototype.scrollTo = vi.fn()
  }

  // 模拟 Gamepad API
  if (typeof navigator !== 'undefined' && !navigator.getGamepads) {
    navigator.getGamepads = () => []
  }
  // 模拟全局 UI 提示
  const mockMessage = {
    info: vi.fn(),
    success: vi.fn(),
    warning: vi.fn(),
    error: vi.fn(),
    loading: vi.fn(),
    create: vi.fn(),
    destroyAll: vi.fn(),
  }
  window.$message = (window.$message || mockMessage) as typeof window.$message
  window.$dialog = (window.$dialog || {}) as typeof window.$dialog
  window.$notification = (window.$notification || {}) as typeof window.$notification
}

beforeEach(() => {
  vi.clearAllMocks()
})

afterEach(() => {
  vi.restoreAllMocks()
})
