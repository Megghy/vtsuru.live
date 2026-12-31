// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ThemeType } from '@/api/client-types'
import { loadingBar, loadingBarState, setForcedThemeMode, themeType } from '@/shared/utils'

import { THEME_HINT_STORAGE_KEY, syncThemeHintToStorage, themeTypeToHint } from '../hint'
import { toggleThemeWithTransition } from '../transition'

function mockMatchMedia(options: { dark?: boolean; reducedMotion?: boolean } = {}) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: query.includes('prefers-color-scheme: dark')
        ? Boolean(options.dark)
        : query.includes('prefers-reduced-motion: reduce')
          ? Boolean(options.reducedMotion)
          : false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  )
}

describe('theme hint & transition', () => {
  beforeEach(() => {
    localStorage.clear()
    document.documentElement.classList.remove('transparent-shell', 'dark')
    delete document.documentElement.dataset.themeTransition
    setForcedThemeMode(null)
    themeType.value = ThemeType.Light
    mockMatchMedia({ dark: false, reducedMotion: false })
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    delete (document as unknown as Record<string, unknown>).startViewTransition
  })

  it('syncs theme hint string to localStorage', () => {
    expect(themeTypeToHint(ThemeType.Auto)).toBe('auto')
    expect(themeTypeToHint(ThemeType.Light)).toBe('light')
    expect(themeTypeToHint(ThemeType.Dark)).toBe('dark')

    syncThemeHintToStorage(ThemeType.Dark)
    expect(localStorage.getItem(THEME_HINT_STORAGE_KEY)).toBe('dark')
  })

  it('triggers circular View Transition when dark mode flips', async () => {
    const animateSpy = vi.fn()
    document.documentElement.animate = animateSpy

    let resolveReady!: () => void
    let resolveFinished!: () => void
    const startViewTransition = vi.fn((cb: () => void | Promise<void>) => {
      void cb()
      return {
        ready: new Promise<void>((r) => {
          resolveReady = r
        }),
        finished: new Promise<void>((r) => {
          resolveFinished = r
        }),
        skipTransition: vi.fn(),
      }
    })
    ;(document as unknown as Record<string, unknown>).startViewTransition = startViewTransition

    // Light -> Dark: visual state flips, must invoke startViewTransition
    toggleThemeWithTransition({ clientX: 120, clientY: 40 })

    expect(startViewTransition).toHaveBeenCalledTimes(1)
    expect(themeType.value).toBe(ThemeType.Dark)
    expect(localStorage.getItem(THEME_HINT_STORAGE_KEY)).toBe('dark')
    expect(document.documentElement.dataset.themeTransition).toBe('to-dark')

    resolveReady()
    await Promise.resolve()
    await Promise.resolve()
    expect(animateSpy).toHaveBeenCalledTimes(1)
    expect(animateSpy.mock.calls[0]?.[1]).toMatchObject({
      pseudoElement: '::view-transition-new(root)',
    })

    resolveFinished()
    await Promise.resolve()
    await Promise.resolve()
    expect(document.documentElement.dataset.themeTransition).toBeUndefined()
  })

  it('skips View Transition when effective dark mode does not change', () => {
    themeType.value = ThemeType.Auto
    const startViewTransition = vi.fn()
    ;(document as unknown as Record<string, unknown>).startViewTransition = startViewTransition

    // OS is light, Auto -> Light keeps effective dark = false
    toggleThemeWithTransition({ clientX: 50, clientY: 50 })

    expect(themeType.value).toBe(ThemeType.Light)
    expect(startViewTransition).not.toHaveBeenCalled()
  })

  it('skips View Transition on transparent shell or reduced motion', () => {
    const startViewTransition = vi.fn()
    ;(document as unknown as Record<string, unknown>).startViewTransition = startViewTransition

    document.documentElement.classList.add('transparent-shell')
    toggleThemeWithTransition({ clientX: 50, clientY: 50 })
    expect(themeType.value).toBe(ThemeType.Dark)
    expect(startViewTransition).not.toHaveBeenCalled()

    document.documentElement.classList.remove('transparent-shell')
    mockMatchMedia({ dark: false, reducedMotion: true })
    themeType.value = ThemeType.Light
    toggleThemeWithTransition({ clientX: 50, clientY: 50 })
    expect(themeType.value).toBe(ThemeType.Dark)
    expect(startViewTransition).not.toHaveBeenCalled()
  })

  it('delays global loading bar visibility to avoid flashes on instant routes', () => {
    vi.useFakeTimers()
    loadingBar.start()
    expect(loadingBarState.active).toBe(true)
    expect(loadingBarState.visible).toBe(false)

    // Finish before 100ms threshold -> never becomes visible
    vi.advanceTimersByTime(50)
    loadingBar.finish()
    expect(loadingBarState.active).toBe(false)
    expect(loadingBarState.visible).toBe(false)

    // Slow route -> becomes visible after 100ms, fades out on finish
    loadingBar.start()
    vi.advanceTimersByTime(110)
    expect(loadingBarState.visible).toBe(true)
    loadingBar.finish()
    expect(loadingBarState.finishing).toBe(true)
    expect(loadingBarState.progress).toBe(100)
    vi.advanceTimersByTime(300)
    expect(loadingBarState.active).toBe(false)
    expect(loadingBarState.visible).toBe(false)
  })
})
