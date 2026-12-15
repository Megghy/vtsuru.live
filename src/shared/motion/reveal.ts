import type { App, Directive, DirectiveBinding } from 'vue'

import { REVEAL_PRESETS, type RevealPresetConfig, type RevealPresetName } from './presets'

export interface RevealOptions {
  preset?: RevealPresetName
  delay?: number
  step?: number
  duration?: number
  y?: number
  scale?: number
  maxStagger?: number
  disabled?: boolean
}

export type RevealBindingValue = RevealPresetName | RevealOptions | boolean | undefined

interface ResolvedRevealOptions extends RevealPresetConfig {
  delay: number
  disabled: boolean
}

interface RevealRecord {
  options: ResolvedRevealOptions
  animation: Animation | null
  revealed: boolean
}

const REVEAL_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)'
const records = new WeakMap<HTMLElement, RevealRecord>()
const activeElements = new Set<HTMLElement>()

let sharedObserver: IntersectionObserver | null = null
let printListenerBound = false

export function shouldSkipMotion(el?: Element | null): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return true
  if (document.documentElement.classList.contains('transparent-shell')) return true
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return true
  if (el?.closest('[data-motion-disabled]')) return true
  return false
}

function resolveOptions(value: RevealBindingValue): ResolvedRevealOptions {
  if (value === false) {
    return { ...REVEAL_PRESETS.card, delay: 0, disabled: true }
  }
  if (typeof value === 'string' && value in REVEAL_PRESETS) {
    return { ...REVEAL_PRESETS[value], delay: 0, disabled: false }
  }
  if (value && typeof value === 'object') {
    const base = REVEAL_PRESETS[value.preset ?? 'card']
    return {
      y: value.y ?? base.y,
      scale: value.scale ?? base.scale,
      duration: value.duration ?? base.duration,
      step: value.step ?? base.step,
      maxStagger: value.maxStagger ?? base.maxStagger,
      delay: value.delay ?? 0,
      disabled: Boolean(value.disabled),
    }
  }
  return { ...REVEAL_PRESETS.card, delay: 0, disabled: false }
}

function revealImmediately(el: HTMLElement) {
  const record = records.get(el)
  if (record) {
    record.revealed = true
    record.animation?.cancel()
    record.animation = null
  }
  activeElements.delete(el)
  sharedObserver?.unobserve(el)
  el.style.opacity = ''
  el.style.transform = ''
  el.dataset.vtsuruReveal = 'done'
}

function animateReveal(el: HTMLElement, record: RevealRecord, batchIndex: number) {
  if (record.revealed) return
  record.revealed = true
  sharedObserver?.unobserve(el)

  if (shouldSkipMotion(el) || typeof el.animate !== 'function') {
    activeElements.delete(el)
    el.style.opacity = ''
    el.style.transform = ''
    el.dataset.vtsuruReveal = 'done'
    return
  }

  const { y, scale, duration, step, maxStagger, delay: baseDelay } = record.options
  const delay = Math.max(0, baseDelay + Math.min(batchIndex, maxStagger) * step)
  const useTransform = y !== 0 || scale !== 1
  const keyframes: Keyframe[] = useTransform
    ? [
        { opacity: 0, transform: `translate3d(0, ${y}px, 0) scale(${scale})` },
        { opacity: 1, transform: 'translate3d(0, 0, 0) scale(1)' },
      ]
    : [{ opacity: 0 }, { opacity: 1 }]

  const animation = el.animate(keyframes, {
    duration,
    delay,
    easing: REVEAL_EASING,
    fill: 'both',
  })
  record.animation = animation
  // Clear inline opacity immediately; fill: 'both' holds opacity 0 during delay without leaving dirty inline state.
  el.style.opacity = ''
  el.dataset.vtsuruReveal = 'animating'

  const finalize = () => {
    if (record.animation === animation) {
      record.animation = null
    }
    activeElements.delete(el)
    animation.cancel()
    el.style.opacity = ''
    el.style.transform = ''
    el.dataset.vtsuruReveal = 'done'
  }

  animation.addEventListener('finish', finalize, { once: true })
  animation.addEventListener(
    'cancel',
    () => {
      if (record.animation === animation) {
        record.animation = null
      }
      activeElements.delete(el)
      el.style.opacity = ''
      el.style.transform = ''
    },
    { once: true },
  )
}

function ensureObserver(): IntersectionObserver | null {
  if (typeof window === 'undefined' || typeof IntersectionObserver === 'undefined') {
    return null
  }
  if (!printListenerBound) {
    printListenerBound = true
    window.addEventListener('beforeprint', () => revealAllIn())
  }
  if (sharedObserver) return sharedObserver

  sharedObserver = new IntersectionObserver(
    (entries) => {
      const entering: Array<{ el: HTMLElement; record: RevealRecord; rect: DOMRectReadOnly }> = []

      for (const entry of entries) {
        const el = entry.target as HTMLElement
        const record = records.get(el)
        if (!record || record.revealed) {
          sharedObserver?.unobserve(el)
          if (!record) activeElements.delete(el)
          continue
        }
        if (entry.isIntersecting) {
          entering.push({ el, record, rect: entry.boundingClientRect })
        } else if (entry.boundingClientRect.height > 0 && entry.boundingClientRect.bottom <= 0) {
          // Element is already above the current scroll fold; reveal immediately so scrolling back never flashes empty.
          revealImmediately(el)
        }
      }

      if (entering.length === 0) return

      const ordered = entering.toSorted((a, b) => {
        const rowDiff = Math.round(a.rect.top / 16) - Math.round(b.rect.top / 16)
        return rowDiff !== 0 ? rowDiff : a.rect.left - b.rect.left
      })

      ordered.forEach((item, batchIndex) => {
        animateReveal(item.el, item.record, batchIndex)
      })
    },
    {
      root: null,
      rootMargin: '80px 0px 48px 0px',
      threshold: 0.01,
    },
  )

  return sharedObserver
}

/**
 * 强制立即显露指定容器内（或全页）所有待入场元素。
 * 供截图导出（snapdom）、打印或无动效切换前调用，防止屏幕外元素停留在透明态。
 */
export function revealAllIn(root?: ParentNode | null) {
  for (const el of Array.from(activeElements)) {
    if (!root || root.contains(el)) {
      revealImmediately(el)
    }
  }
}

export function resetRevealObserverForTest() {
  sharedObserver?.disconnect()
  sharedObserver = null
  activeElements.clear()
}

export const vReveal: Directive<HTMLElement, RevealBindingValue> = {
  mounted(el: HTMLElement, binding: DirectiveBinding<RevealBindingValue>) {
    const options = resolveOptions(binding.value)
    if (options.disabled || shouldSkipMotion(el) || typeof el.animate !== 'function') {
      return
    }
    const observer = ensureObserver()
    if (!observer) return

    const record: RevealRecord = {
      options,
      animation: null,
      revealed: false,
    }
    records.set(el, record)
    activeElements.add(el)
    el.style.opacity = '0'
    el.dataset.vtsuruReveal = 'pending'
    observer.observe(el)
  },

  updated(el: HTMLElement, binding: DirectiveBinding<RevealBindingValue>) {
    const options = resolveOptions(binding.value)
    const record = records.get(el)
    if (!record) return
    record.options = options
    if (options.disabled && (!record.revealed || record.animation)) {
      revealImmediately(el)
    }
  },

  beforeUnmount(el: HTMLElement) {
    const record = records.get(el)
    if (record) {
      record.animation?.cancel()
      record.animation = null
      records.delete(el)
    }
    activeElements.delete(el)
    sharedObserver?.unobserve(el)
  },
}

export const MotionRevealPlugin = {
  install(app: App) {
    app.directive('reveal', vReveal)
  },
}

declare module 'vue' {
  export interface GlobalDirectives {
    vReveal: typeof vReveal
  }
}
