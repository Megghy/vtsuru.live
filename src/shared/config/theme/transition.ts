import { nextTick } from 'vue'

import { ThemeType } from '@/api/client-types'
import { cycleThemeType, forcedThemeOverride, isDarkMode, themeType } from '@/shared/utils'

import { syncThemeHintToStorage } from './hint'

interface ViewTransitionLike {
  ready: Promise<void>
  finished: Promise<void>
  skipTransition?: () => void
}

type DocumentWithViewTransition = Document & {
  startViewTransition?: (callback: () => void | Promise<void>) => ViewTransitionLike
}

let activeThemeTransition: ViewTransitionLike | null = null

function resolveWillBeDark(nextType: ThemeType): boolean {
  if (forcedThemeOverride.value === 'dark') return true
  if (forcedThemeOverride.value === 'light') return false
  if (nextType === ThemeType.Dark) return true
  if (nextType === ThemeType.Light) return false
  if (typeof window === 'undefined' || !window.matchMedia) return false
  return window.matchMedia('(prefers-color-scheme: dark)').matches
}

function resolveOriginPoint(event?: MouseEvent | PointerEvent | { clientX: number; clientY: number }): {
  x: number
  y: number
} {
  const fallback = {
    x: typeof window !== 'undefined' ? window.innerWidth / 2 : 0,
    y: typeof window !== 'undefined' ? window.innerHeight / 2 : 0,
  }
  if (!event) return fallback

  // 键盘触发（Enter/Space）时 MouseEvent 坐标为 (0, 0)，改为取触发元素中心
  if (event.clientX === 0 && event.clientY === 0 && 'currentTarget' in event) {
    const target = event.currentTarget
    if (target instanceof HTMLElement) {
      const rect = target.getBoundingClientRect()
      if (rect.width > 0 || rect.height > 0) {
        return {
          x: rect.left + rect.width / 2,
          y: rect.top + rect.height / 2,
        }
      }
    }
    return fallback
  }

  return { x: event.clientX, y: event.clientY }
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return true
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/**
 * 循环切换全局主题（Auto -> Light -> Dark -> Auto）。
 * 当实际暗/亮视觉状态发生翻转且浏览器支持 View Transitions API 时，从点击位置展开圆形切换动效；
 * 在透明壳（OBS）、系统减少动效或旧浏览器下自动回退为瞬切。
 */
export function toggleThemeWithTransition(
  event?: MouseEvent | PointerEvent | { clientX: number; clientY: number },
): void {
  const nextType = cycleThemeType(themeType.value)
  const prevDark = isDarkMode.value
  const nextDark = resolveWillBeDark(nextType)

  const apply = () => {
    themeType.value = nextType
    syncThemeHintToStorage(nextType)
  }

  if (typeof document === 'undefined' || typeof window === 'undefined') {
    apply()
    return
  }

  const root = document.documentElement
  const doc = document as DocumentWithViewTransition

  if (
    prevDark === nextDark ||
    prefersReducedMotion() ||
    root.classList.contains('transparent-shell') ||
    typeof doc.startViewTransition !== 'function'
  ) {
    apply()
    return
  }

  if (activeThemeTransition) {
    try {
      activeThemeTransition.skipTransition?.()
    } catch {
      // 忽略已结束过渡的 skip 异常
    }
    activeThemeTransition = null
  }

  const { x, y } = resolveOriginPoint(event)
  const endRadius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y))
  root.dataset.themeTransition = nextDark ? 'to-dark' : 'to-light'

  let transition: ViewTransitionLike
  try {
    transition = doc.startViewTransition(async () => {
      apply()
      await nextTick()
    })
  } catch {
    delete root.dataset.themeTransition
    apply()
    return
  }

  activeThemeTransition = transition

  void transition.ready
    .then(() => {
      if (activeThemeTransition !== transition) return
      root.animate(
        {
          clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${endRadius}px at ${x}px ${y}px)`],
        },
        {
          duration: 440,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
          pseudoElement: '::view-transition-new(root)',
        },
      )
    })
    .catch(() => {
      // View Transition 被跳过或打断时静默清理
    })

  void transition.finished.finally(() => {
    if (activeThemeTransition === transition) {
      activeThemeTransition = null
      delete root.dataset.themeTransition
    }
  })
}
