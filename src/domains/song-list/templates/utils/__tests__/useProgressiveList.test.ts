// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, effectScope, h, KeepAlive, nextTick, ref } from 'vue'

import { findVerticalScrollRoot, useProgressiveList } from '../useProgressiveList'

interface MockIOInstance {
  callback: IntersectionObserverCallback
  options: IntersectionObserverInit | undefined
  observed: Element[]
  disconnected: boolean
  trigger(isIntersecting: boolean): void
}

let ioInstances: MockIOInstance[] = []
const originalIO = globalThis.IntersectionObserver
const originalRAF = globalThis.requestAnimationFrame
const originalCancelRAF = globalThis.cancelAnimationFrame

function mockRect(el: Element, rect: Partial<DOMRect>) {
  const full: DOMRect = {
    x: rect.left ?? 0,
    y: rect.top ?? 0,
    top: rect.top ?? 0,
    left: rect.left ?? 0,
    right: rect.right ?? (rect.left ?? 0) + (rect.width ?? 100),
    bottom: rect.bottom ?? (rect.top ?? 0) + (rect.height ?? 32),
    width: rect.width ?? 100,
    height: rect.height ?? 32,
    toJSON: () => ({}),
  }
  vi.spyOn(el, 'getBoundingClientRect').mockReturnValue(full)
  vi.spyOn(el, 'getClientRects').mockReturnValue(
    full.width === 0 && full.height === 0 ? ([] as unknown as DOMRectList) : ([full] as unknown as DOMRectList),
  )
}

function setScrollMetrics(el: HTMLElement, clientHeight: number, scrollHeight: number) {
  Object.defineProperty(el, 'clientHeight', { configurable: true, value: clientHeight })
  Object.defineProperty(el, 'scrollHeight', { configurable: true, value: scrollHeight })
}

describe('useProgressiveList', () => {
  beforeEach(() => {
    ioInstances = []
    vi.useFakeTimers()

    class MockIntersectionObserver implements IntersectionObserver {
      readonly root: Element | Document | null
      readonly rootMargin: string
      readonly scrollMargin: string = '0px'
      readonly thresholds: ReadonlyArray<number> = [0]
      private readonly instance: MockIOInstance

      constructor(callback: IntersectionObserverCallback, options?: IntersectionObserverInit) {
        this.root = options?.root ?? null
        this.rootMargin = options?.rootMargin ?? ''
        this.instance = {
          callback,
          options,
          observed: [],
          disconnected: false,
          trigger: (isIntersecting: boolean) => {
            if (this.instance.disconnected) return
            const target = this.instance.observed[0]
            if (!target) return
            callback([{ isIntersecting, target } as IntersectionObserverEntry], this)
          },
        }
        ioInstances.push(this.instance)
      }

      observe(target: Element) {
        this.instance.observed.push(target)
      }

      unobserve(target: Element) {
        this.instance.observed = this.instance.observed.filter((item) => item !== target)
      }

      disconnect() {
        this.instance.disconnected = true
        this.instance.observed = []
      }

      takeRecords(): IntersectionObserverEntry[] {
        return []
      }
    }

    globalThis.IntersectionObserver = MockIntersectionObserver
    globalThis.requestAnimationFrame = (cb) => setTimeout(() => cb(performance.now()), 16) as unknown as number
    globalThis.cancelAnimationFrame = (id) => clearTimeout(id)
  })

  afterEach(() => {
    document.body.innerHTML = ''
    vi.useRealTimers()
    vi.restoreAllMocks()
    globalThis.IntersectionObserver = originalIO
    globalThis.requestAnimationFrame = originalRAF
    globalThis.cancelAnimationFrame = originalCancelRAF
  })

  it('findVerticalScrollRoot 优先选择实际纵向溢出的容器，跳过非溢出 overflow-x/大 max-height 包装层', () => {
    const outerScroller = document.createElement('div')
    outerScroller.style.overflowY = 'auto'
    setScrollMetrics(outerScroller, 600, 1800)

    const nonOverflowMaxHeightWrapper = document.createElement('div')
    nonOverflowMaxHeightWrapper.style.overflowY = 'auto'
    nonOverflowMaxHeightWrapper.style.maxHeight = '2000px'
    setScrollMetrics(nonOverflowMaxHeightWrapper, 1200, 1200)

    const trigger = document.createElement('div')
    nonOverflowMaxHeightWrapper.appendChild(trigger)
    outerScroller.appendChild(nonOverflowMaxHeightWrapper)
    document.body.appendChild(outerScroller)

    expect(findVerticalScrollRoot(trigger)).toBe(outerScroller)

    const fixedScroller = document.createElement('div')
    fixedScroller.style.overflowY = 'auto'
    fixedScroller.style.maxHeight = '560px'
    setScrollMetrics(fixedScroller, 560, 2200)
    const innerTrigger = document.createElement('div')
    fixedScroller.appendChild(innerTrigger)
    nonOverflowMaxHeightWrapper.appendChild(fixedScroller)

    expect(findVerticalScrollRoot(innerTrigger)).toBe(fixedScroller)
  })

  it('使用自动检测到的内层滚动容器作为 IO root，并在相交及滚动接近底部时持续自动加载直至完成', async () => {
    const scroller = document.createElement('div')
    scroller.style.overflowY = 'auto'
    scroller.style.maxHeight = '560px'
    setScrollMetrics(scroller, 560, 2200)
    mockRect(scroller, { top: 100, bottom: 660, width: 740, height: 560 })

    const trigger = document.createElement('div')
    scroller.appendChild(trigger)
    document.body.appendChild(scroller)

    // 初始位于滚动容器底部之外很远，不提前加载
    mockRect(trigger, { top: 2300, bottom: 2332, width: 140, height: 32 })

    const items = ref(Array.from({ length: 120 }, (_, index) => ({ id: index })))
    const scope = effectScope()
    const state = scope.run(() => useProgressiveList(items, 48))!

    state.loadMoreTrigger.value = trigger
    await nextTick()
    vi.advanceTimersByTime(32)

    expect(ioInstances).toHaveLength(1)
    expect(ioInstances[0].options?.root).toBe(scroller)
    expect(ioInstances[0].options?.rootMargin).toBe('0px 0px 480px 0px')
    expect(state.visibleItems.value).toHaveLength(48)

    // 过期 IO 回调（哨兵当前实际不在缓冲区内）不会错误触发加载
    ioInstances[0].trigger(true)
    vi.advanceTimersByTime(20)
    expect(state.visibleItems.value).toHaveLength(48)

    // 哨兵进入 480px 预加载区，IO 与 scroll 同时触发应合并为单次加载
    mockRect(trigger, { top: 900, bottom: 932, width: 140, height: 32 })
    ioInstances[0].trigger(true)
    scroller.dispatchEvent(new Event('scroll'))
    vi.advanceTimersByTime(20)
    expect(state.visibleItems.value).toHaveLength(96)

    // 下一帧复检仍在缓冲区内，继续加载剩余条数至 120，随后自动断开观察器
    await nextTick()
    vi.advanceTimersByTime(20)
    await nextTick()

    expect(state.visibleItems.value).toHaveLength(120)
    expect(state.hasMore.value).toBe(false)
    expect(ioInstances[0].disconnected).toBe(true)

    scope.stop()
  })

  it('隐藏中的哨兵（零尺寸/未渲染）不会误触发自动加载', async () => {
    const trigger = document.createElement('div')
    document.body.appendChild(trigger)
    mockRect(trigger, { top: 0, bottom: 0, width: 0, height: 0 })

    const items = ref(Array.from({ length: 100 }, (_, index) => ({ id: index })))
    const scope = effectScope()
    const state = scope.run(() => useProgressiveList(items, 24))!

    state.loadMoreTrigger.value = trigger
    await nextTick()
    vi.advanceTimersByTime(64)

    expect(state.visibleItems.value).toHaveLength(24)

    scope.stop()
  })

  it('同引用列表重建不重置已加载进度，内容变化时重置并触发 onReset', () => {
    const raw = Array.from({ length: 100 }, (_, index) => ({ id: index }))
    const items = ref(raw)
    const onReset = vi.fn()
    const scope = effectScope()
    const state = scope.run(() => useProgressiveList(items, 24, { onReset }))!

    state.loadMore()
    expect(state.visibleItems.value).toHaveLength(48)

    items.value = [...raw]
    expect(state.visibleItems.value).toHaveLength(48)
    expect(onReset).not.toHaveBeenCalled()

    items.value = raw.toReversed()
    expect(state.visibleItems.value).toHaveLength(24)
    expect(onReset).toHaveBeenCalledTimes(1)

    scope.stop()
  })

  it('KeepAlive 停用时释放观察器与监听，重新激活时恢复绑定', async () => {
    const items = ref(Array.from({ length: 80 }, (_, index) => ({ id: index })))

    const ListComp = defineComponent({
      name: 'ListComp',
      setup() {
        const { visibleItems, hasMore, loadMoreTrigger } = useProgressiveList(items, 24)
        return () =>
          h('div', [
            h('span', String(visibleItems.value.length)),
            hasMore.value ? h('div', { ref: loadMoreTrigger, class: 'sentinel' }, 'more') : null,
          ])
      },
    })

    const OtherComp = defineComponent({
      name: 'OtherComp',
      setup: () => () => h('div', 'other'),
    })

    const showList = ref(true)
    const Host = defineComponent({
      setup() {
        return () => h(KeepAlive, null, () => (showList.value ? h(ListComp) : h(OtherComp)))
      },
    })

    const wrapper = mount(Host, { attachTo: document.body })
    await nextTick()
    expect(ioInstances).toHaveLength(1)
    expect(ioInstances[0].disconnected).toBe(false)

    // 切换走触发 deactivated：必须断开 IO，且期间响应式变化不再重绑
    showList.value = false
    await nextTick()
    expect(ioInstances[0].disconnected).toBe(true)

    items.value = Array.from({ length: 90 }, (_, index) => ({ id: index }))
    await nextTick()
    expect(ioInstances).toHaveLength(1)

    // 重新切回触发 activated：重新建立 IO
    showList.value = true
    await nextTick()
    expect(ioInstances).toHaveLength(2)
    expect(ioInstances[1].disconnected).toBe(false)

    wrapper.unmount()
  })
})
