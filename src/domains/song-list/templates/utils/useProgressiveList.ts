import {
  computed,
  getCurrentInstance,
  nextTick,
  onActivated,
  onDeactivated,
  onScopeDispose,
  ref,
  toValue,
  watch,
  type MaybeRefOrGetter,
} from 'vue'

export interface UseProgressiveListOptions {
  /** 预加载缓冲区（px），默认 480 */
  rootMarginPx?: number
  /** 显式指定滚动容器；不传时自动向上查找最近实际产生纵向溢出的滚动容器，否则回退到 viewport */
  scrollRoot?: MaybeRefOrGetter<HTMLElement | null | undefined>
  /** 列表内容实际变更导致重置回首屏分块时回调 */
  onReset?: () => void
}

const DEFAULT_ROOT_MARGIN_PX = 480

function isVerticalScrollContainer(el: HTMLElement): boolean {
  const overflowY = window.getComputedStyle(el).overflowY
  if (overflowY !== 'auto' && overflowY !== 'scroll' && overflowY !== 'overlay') return false
  return el.scrollHeight > el.clientHeight + 1
}

export function findVerticalScrollRoot(el: HTMLElement | null): HTMLElement | null {
  if (!el || typeof window === 'undefined') return null
  let parent = el.parentElement
  while (parent && parent !== document.body && parent !== document.documentElement) {
    if (isVerticalScrollContainer(parent)) return parent
    parent = parent.parentElement
  }
  return null
}

function isElementVisible(el: HTMLElement): boolean {
  if (!el.isConnected || el.getClientRects().length === 0) return false
  const rect = el.getBoundingClientRect()
  return rect.width > 0 || rect.height > 0
}

function isTriggerNearRoot(el: HTMLElement, root: HTMLElement | null, rootMarginPx: number): boolean {
  if (!isElementVisible(el)) return false
  const rect = el.getBoundingClientRect()
  if (root) {
    if (!isElementVisible(root)) return false
    const rootRect = root.getBoundingClientRect()
    return rect.top <= rootRect.bottom + rootMarginPx && rect.bottom >= rootRect.top
  }
  return rect.top <= window.innerHeight + rootMarginPx && rect.bottom >= 0
}

export function useProgressiveList<T>(
  items: MaybeRefOrGetter<readonly T[]>,
  chunkSize: number,
  options: UseProgressiveListOptions = {},
) {
  const rootMarginPx = Math.max(0, options.rootMarginPx ?? DEFAULT_ROOT_MARGIN_PX)
  const visibleCount = ref(chunkSize)
  const loadMoreTrigger = ref<HTMLElement | null>(null)

  const visibleItems = computed(() => toValue(items).slice(0, visibleCount.value))
  const hasMore = computed(() => visibleCount.value < toValue(items).length)

  let disposed = false
  let deactivated = false
  let observer: IntersectionObserver | null = null
  let activeRoot: HTMLElement | null = null
  let scrollTarget: HTMLElement | Window | null = null
  let resizeBound = false
  let rafId: number | null = null
  let timerId: ReturnType<typeof setTimeout> | null = null

  function isInactive() {
    return disposed || deactivated || typeof window === 'undefined'
  }

  function cancelScheduledCheck() {
    if (rafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(rafId)
    }
    rafId = null
    if (timerId !== null) {
      clearTimeout(timerId)
      timerId = null
    }
  }

  function cleanupObserverAndListeners() {
    observer?.disconnect()
    observer = null
    if (scrollTarget) {
      scrollTarget.removeEventListener('scroll', scheduleCheck)
      scrollTarget = null
    }
    if (resizeBound && typeof window !== 'undefined') {
      window.removeEventListener('resize', scheduleCheck)
      resizeBound = false
    }
    activeRoot = null
  }

  function resolveScrollRoot(el: HTMLElement | null): HTMLElement | null {
    const explicit = toValue(options.scrollRoot)
    if (explicit !== undefined) return explicit
    return findVerticalScrollRoot(el)
  }

  function bindObserverAndListeners(el: HTMLElement, root: HTMLElement | null) {
    cleanupObserverAndListeners()
    if (isInactive()) return

    activeRoot = root
    if (typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        ([entry]) => {
          // 统一经由 rAF 复检真实布局，避免过期相交记录与 scroll 事件叠加造成重复加载
          if (entry?.isIntersecting) scheduleCheck()
        },
        {
          root,
          rootMargin: `0px 0px ${rootMarginPx}px 0px`,
        },
      )
      observer.observe(el)
    }

    scrollTarget = root ?? window
    scrollTarget.addEventListener('scroll', scheduleCheck, { passive: true })

    window.addEventListener('resize', scheduleCheck, { passive: true })
    resizeBound = true
  }

  function runCheck() {
    rafId = null
    timerId = null
    if (isInactive() || !hasMore.value) return

    const el = loadMoreTrigger.value
    if (!el) return

    const nextRoot = resolveScrollRoot(el)
    if (nextRoot !== activeRoot) {
      bindObserverAndListeners(el, nextRoot)
    }

    if (isTriggerNearRoot(el, activeRoot, rootMarginPx)) {
      triggerLoadMore()
    }
  }

  function scheduleCheck() {
    if (isInactive() || !hasMore.value) return
    if (rafId !== null || timerId !== null) return
    if (typeof requestAnimationFrame === 'function') {
      rafId = requestAnimationFrame(runCheck)
    } else {
      timerId = setTimeout(runCheck, 16)
    }
  }

  function loadMore() {
    const total = toValue(items).length
    if (visibleCount.value >= total) return
    visibleCount.value = Math.min(visibleCount.value + chunkSize, total)
  }

  function triggerLoadMore() {
    if (isInactive() || !hasMore.value) return
    loadMore()
    // 渲染完成后复检一次，避免高屏/小步长下哨兵持续停留在缓冲区内导致 IO 不再触发
    void nextTick(() => {
      if (!isInactive() && hasMore.value) scheduleCheck()
    })
  }

  function rebind() {
    cancelScheduledCheck()
    cleanupObserverAndListeners()
    if (isInactive() || !hasMore.value) return
    const el = loadMoreTrigger.value
    if (!el) return

    bindObserverAndListeners(el, resolveScrollRoot(el))
    scheduleCheck()
  }

  watch(
    () => toValue(items),
    (nextItems, prevItems) => {
      if (
        prevItems &&
        nextItems.length === prevItems.length &&
        nextItems.every((item, index) => item === prevItems[index])
      ) {
        return
      }
      visibleCount.value = chunkSize
      options.onReset?.()
      void nextTick(() => {
        if (!isInactive() && hasMore.value) scheduleCheck()
      })
    },
    { flush: 'sync' },
  )

  watch(
    [loadMoreTrigger, hasMore, () => toValue(options.scrollRoot)],
    () => {
      rebind()
    },
    { flush: 'post', immediate: true },
  )

  if (getCurrentInstance()) {
    onDeactivated(() => {
      deactivated = true
      cancelScheduledCheck()
      cleanupObserverAndListeners()
    })

    onActivated(() => {
      if (!deactivated) return
      deactivated = false
      rebind()
    })
  }

  onScopeDispose(() => {
    disposed = true
    cancelScheduledCheck()
    cleanupObserverAndListeners()
  })

  return { visibleItems, hasMore, loadMoreTrigger, loadMore }
}
