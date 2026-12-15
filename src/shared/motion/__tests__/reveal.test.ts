// @vitest-environment jsdom
import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'

import MotionContentSwap from '../MotionContentSwap.vue'
import { resetRevealObserverForTest, revealAllIn, vReveal } from '../reveal'

interface MockIOInstance {
  callback: IntersectionObserverCallback
  observed: Set<Element>
  observe: ReturnType<typeof vi.fn>
  unobserve: ReturnType<typeof vi.fn>
  disconnect: ReturnType<typeof vi.fn>
}

let activeIO: MockIOInstance | null = null

function installMockIO() {
  const MockIntersectionObserver = vi.fn(function (callback: IntersectionObserverCallback) {
    const instance: MockIOInstance & IntersectionObserver = {
      callback,
      root: null,
      rootMargin: '',
      scrollMargin: '',
      thresholds: [0.01],
      observed: new Set<Element>(),
      observe: vi.fn((el: Element) => {
        instance.observed.add(el)
      }),
      unobserve: vi.fn((el: Element) => {
        instance.observed.delete(el)
      }),
      disconnect: vi.fn(() => {
        instance.observed.clear()
      }),
      takeRecords: vi.fn(() => []),
    }
    activeIO = instance
    return instance
  })

  vi.stubGlobal('IntersectionObserver', MockIntersectionObserver)
}

function mockMatchMedia(reducedMotion = false) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: query.includes('prefers-reduced-motion: reduce') ? reducedMotion : false,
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

interface MockAnimation {
  listeners: Record<string, Array<() => void>>
  cancel: ReturnType<typeof vi.fn>
  addEventListener: ReturnType<typeof vi.fn>
  finishNow: () => void
}

function createMockAnimate() {
  const animations: Array<{ el: HTMLElement; options: KeyframeAnimationOptions; anim: MockAnimation }> = []

  const spy = vi.fn(function (
    this: HTMLElement,
    _keyframes: Keyframe[] | PropertyIndexedKeyframes | null,
    options?: number | KeyframeAnimationOptions,
  ) {
    const listeners: Record<string, Array<() => void>> = {}
    const anim: MockAnimation = {
      listeners,
      cancel: vi.fn(),
      addEventListener: vi.fn((type: string, cb: () => void) => {
        ;(listeners[type] ??= []).push(cb)
      }),
      finishNow() {
        for (const cb of listeners.finish ?? []) cb()
      },
    }
    animations.push({
      el: this,
      options: (typeof options === 'object' ? options : {}) ?? {},
      anim,
    })
    return anim as unknown as Animation
  })

  Object.defineProperty(HTMLElement.prototype, 'animate', {
    configurable: true,
    writable: true,
    value: spy,
  })

  return { spy, animations }
}

function makeEntry(target: Element, rect: Partial<DOMRectReadOnly>, isIntersecting: boolean): IntersectionObserverEntry {
  const fullRect: DOMRectReadOnly = {
    top: rect.top ?? 0,
    left: rect.left ?? 0,
    bottom: rect.bottom ?? (rect.top ?? 0) + (rect.height ?? 100),
    right: rect.right ?? (rect.left ?? 0) + (rect.width ?? 100),
    width: rect.width ?? 100,
    height: rect.height ?? 100,
    x: rect.left ?? 0,
    y: rect.top ?? 0,
    toJSON: () => ({}),
  }
  return {
    target,
    isIntersecting,
    intersectionRatio: isIntersecting ? 1 : 0,
    boundingClientRect: fullRect,
    intersectionRect: fullRect,
    rootBounds: null,
    time: 0,
  }
}

describe('v-reveal & MotionContentSwap', () => {
  beforeEach(() => {
    resetRevealObserverForTest()
    activeIO = null
    document.documentElement.classList.remove('transparent-shell')
    mockMatchMedia(false)
    installMockIO()
  })

  afterEach(() => {
    resetRevealObserverForTest()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    delete (HTMLElement.prototype as unknown as Record<string, unknown>).animate
  })

  it('staggers intersecting elements in visual reading order, caps delay, and cleans up on finish', () => {
    const { animations } = createMockAnimate()

    const Host = defineComponent({
      directives: { reveal: vReveal },
      template: `
        <div>
          <div id="c" v-reveal="{ preset: 'card', step: 30, maxStagger: 2 }">C</div>
          <div id="a" v-reveal="{ preset: 'card', step: 30, maxStagger: 2 }">A</div>
          <div id="b" v-reveal="{ preset: 'card', step: 30, maxStagger: 2 }">B</div>
          <div id="d" v-reveal="{ preset: 'card', step: 30, maxStagger: 2 }">D</div>
        </div>
      `,
    })

    const wrapper = mount(Host)
    const elA = wrapper.get('#a').element as HTMLElement
    const elB = wrapper.get('#b').element as HTMLElement
    const elC = wrapper.get('#c').element as HTMLElement
    const elD = wrapper.get('#d').element as HTMLElement

    expect(elA.style.opacity).toBe('0')
    expect(activeIO).not.toBeNull()

    // Trigger IO out of visual order: C (row 2), B (row 1 right), A (row 1 left), D (row 2 right)
    activeIO!.callback(
      [
        makeEntry(elC, { top: 200, left: 0 }, true),
        makeEntry(elB, { top: 12, left: 240 }, true),
        makeEntry(elA, { top: 8, left: 0 }, true),
        makeEntry(elD, { top: 204, left: 240 }, true),
      ],
      activeIO as unknown as IntersectionObserver,
    )

    expect(animations.map((item) => item.el.id)).toEqual(['a', 'b', 'c', 'd'])
    // Stagger delays capped at maxStagger = 2 -> 0, 30, 60, 60
    expect(animations.map((item) => item.options.delay)).toEqual([0, 30, 60, 60])

    // Inline opacity cleared immediately so fill:both controls visibility, then finish resets clean
    expect(elA.style.opacity).toBe('')
    animations[0]!.anim.finishNow()
    expect(animations[0]!.anim.cancel).toHaveBeenCalledTimes(1)
    expect(elA.dataset.vtsuruReveal).toBe('done')
    expect(elA.style.opacity).toBe('')
    expect(elA.style.transform).toBe('')

    wrapper.unmount()
  })

  it('skips motion on transparent-shell, reduced motion, or data-motion-disabled ancestor', () => {
    const { spy } = createMockAnimate()

    const Host = defineComponent({
      directives: { reveal: vReveal },
      template: `
        <div data-motion-disabled>
          <div id="inside-disabled" v-reveal>No motion</div>
        </div>
      `,
    })
    const disabledWrapper = mount(Host)
    expect((disabledWrapper.get('#inside-disabled').element as HTMLElement).style.opacity).toBe('')
    expect(spy).not.toHaveBeenCalled()
    disabledWrapper.unmount()

    document.documentElement.classList.add('transparent-shell')
    const ObsHost = defineComponent({
      directives: { reveal: vReveal },
      template: `<div id="obs" v-reveal>OBS</div>`,
    })
    const obsWrapper = mount(ObsHost)
    expect((obsWrapper.get('#obs').element as HTMLElement).style.opacity).toBe('')
    obsWrapper.unmount()
    document.documentElement.classList.remove('transparent-shell')

    mockMatchMedia(true)
    const ReducedHost = defineComponent({
      directives: { reveal: vReveal },
      template: `<div id="rm" v-reveal>RM</div>`,
    })
    const rmWrapper = mount(ReducedHost)
    expect((rmWrapper.get('#rm').element as HTMLElement).style.opacity).toBe('')
    rmWrapper.unmount()
  })

  it('reveals elements already above viewport and supports forced revealAllIn for both pending and animating items', () => {
    const { animations } = createMockAnimate()

    const Host = defineComponent({
      directives: { reveal: vReveal },
      template: `
        <div id="scope">
          <div id="above" v-reveal>Above</div>
          <div id="animating" v-reveal>Animating</div>
          <div id="below" v-reveal>Below</div>
        </div>
      `,
    })
    const wrapper = mount(Host)
    const above = wrapper.get('#above').element as HTMLElement
    const animating = wrapper.get('#animating').element as HTMLElement
    const below = wrapper.get('#below').element as HTMLElement

    activeIO!.callback(
      [
        makeEntry(above, { top: -200, bottom: -50, height: 150 }, false),
        makeEntry(animating, { top: 100, bottom: 200, height: 100 }, true),
        makeEntry(below, { top: 1400, bottom: 1500, height: 100 }, false),
      ],
      activeIO as unknown as IntersectionObserver,
    )

    expect(above.style.opacity).toBe('')
    expect(above.dataset.vtsuruReveal).toBe('done')
    expect(animating.dataset.vtsuruReveal).toBe('animating')
    expect(below.style.opacity).toBe('0')

    revealAllIn(wrapper.get('#scope').element)
    expect(animations[0]!.anim.cancel).toHaveBeenCalledTimes(1)
    expect(animating.dataset.vtsuruReveal).toBe('done')
    expect(below.style.opacity).toBe('')
    expect(below.dataset.vtsuruReveal).toBe('done')

    wrapper.unmount()
  })

  it('renders MotionContentSwap and swaps slot content cleanly', async () => {
    const key = ref('loading')
    const Host = defineComponent({
      setup() {
        return () =>
          h(
            MotionContentSwap,
            { swapKey: key.value },
            {
              default: () => h('p', { id: 'content' }, key.value === 'loading' ? 'Loading' : 'Ready'),
            },
          )
      },
    })

    const wrapper = mount(Host)
    expect(wrapper.text()).toContain('Loading')

    key.value = 'ready'
    await nextTick()
    expect(wrapper.exists()).toBe(true)
    wrapper.unmount()
  })
})
