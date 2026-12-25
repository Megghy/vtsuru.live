import { mount, flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, ref } from 'vue'

import { createExpression, DEFAULT_PNGTUBER_RUNTIME, DEFAULT_PNGTUBER_STATE } from '@/domains/pngtuber/types'
import { PNGTUBER_UI_MODE_STORAGE_KEY } from '@/domains/pngtuber/uiMode'

import PngtuberExpressions from './PngtuberExpressions.vue'
import PngtuberInputSettings from './PngtuberInputSettings.vue'
import PngtuberObsPage from './PngtuberObsPage.vue'
import PngtuberViewer from './PngtuberViewer.vue'
import { usePngtuberHotkeys } from './usePngtuberHotkeys'

const mocks = vi.hoisted(() => ({
  bridge: null as any,
  live: null as any,
  account: null as any,
  route: null as any,
  options: null as any,
  imported: null as any,
}))
vi.mock('@/api/account', () => ({ useAccount: () => mocks.account }))
vi.mock('vue-router', () => ({ useRoute: () => mocks.route, useRouter: () => ({ back: vi.fn() }) }))
vi.mock('@/apps/obs-store/sync', async () => ({
  ...(await vi.importActual('@/apps/obs-store/sync')),
  useObsBridge: (options: unknown) => {
    mocks.options = options
    return mocks.bridge
  },
}))
vi.mock('@/domains/pngtuber/usePngtuberRuntime', () => ({ usePngtuberRuntime: () => mocks.live }))
vi.mock('@/domains/pngtuber/modelPackage', () => ({
  exportPngtuberPackage: vi.fn(),
  importPngtuberPackage: () => mocks.imported,
}))
vi.mock('file-saver', () => ({ saveAs: vi.fn() }))
vi.mock('vue-sonner', () => ({
  toast: { error: vi.fn(), success: vi.fn(), warning: vi.fn(), info: vi.fn() },
}))
const children = [
  'PngtuberDisplay',
  'PngtuberExpressions',
  'PngtuberAppearance',
  'PngtuberMicrophone',
  'PngtuberInputSettings',
]
const stubs = Object.fromEntries(
  [...children, 'Alert', 'AlertDescription', 'Button', 'Input', 'Select', 'Badge'].map((name) => [name, true]),
)
Object.assign(stubs, {
  ManagePageHeader: { props: ['title'], template: '<div data-test="manage-page-header">{{ title }}</div>' },
  Card: { template: '<div><slot/></div>' },
  CardHeader: { template: '<div><slot/></div>' },
  CardTitle: { template: '<div><slot/></div>' },
  CardContent: { template: '<div><slot/></div>' },
})
let wrapper: ReturnType<typeof mount> | undefined
beforeEach(() => {
  window.localStorage.removeItem(PNGTUBER_UI_MODE_STORAGE_KEY)
  mocks.account = ref({ id: 12 })
  mocks.route = { query: {} }
  mocks.bridge = {
    state: ref({}),
    userId: ref(12),
    isReady: ref(false),
    isSyncing: ref(false),
    lastSyncError: ref(false),
    errorMessage: ref(''),
    setState: vi.fn(async () => {}),
    updateState: vi.fn(async () => {}),
    retry: vi.fn(async () => {}),
  }
  mocks.live = {
    runtime: ref({ ...DEFAULT_PNGTUBER_RUNTIME }),
    connected: ref(true),
    error: ref(''),
    control: vi.fn(async () => {}),
    publish: vi.fn(),
    stopPublishing: vi.fn(async () => {}),
    reconnect: vi.fn(),
  }
})
afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
})
function ready(mode = 'microphone') {
  mocks.bridge.state.value = { ...structuredClone(DEFAULT_PNGTUBER_STATE), inputMode: mode }
  mocks.bridge.isReady.value = true
}
describe('PNGTuber Viewer integration', () => {
  it('waits for the remote snapshot and migrates legacy images once without device IDs', async () => {
    wrapper = mount(PngtuberViewer, { global: { stubs } })
    expect(mocks.options.defaultState).toEqual({})
    expect(mocks.bridge.setState).not.toHaveBeenCalled()
    mocks.bridge.state.value = {
      idleImage: 'https://example.com/idle.png',
      speakingImage: 'https://example.com/talk.gif',
      deviceId: 'other-computer',
    }
    mocks.bridge.isReady.value = true
    await flushPromises()
    expect(mocks.bridge.setState).toHaveBeenCalledTimes(1)
    const state = mocks.bridge.setState.mock.calls[0][0]
    expect(state.expressions[0].idleImage).toBe('https://example.com/idle.png')
    expect(state.expressions[0].speakingImage).toBe('https://example.com/talk.gif')
    expect(state).not.toHaveProperty('deviceId')
    expect(state).not.toHaveProperty('idleImage')
    mocks.bridge.state.value = { ...state }
    await flushPromises()
    expect(mocks.bridge.setState).toHaveBeenCalledTimes(1)
  })
  it('sends only edited fields so other windows can update independent settings', async () => {
    ready()
    wrapper = mount(PngtuberViewer, { global: { stubs } })
    wrapper.findComponent({ name: 'PngtuberAppearance' }).vm.$emit('change', { scale: 2 })
    await flushPromises()
    expect(mocks.bridge.updateState).toHaveBeenCalledWith({ scale: 2 })
    expect(mocks.bridge.setState).not.toHaveBeenCalled()
  })
  it('microphone stays local while controller publishes samples', async () => {
    ready()
    wrapper = mount(PngtuberViewer, { global: { stubs } })
    wrapper.findComponent({ name: 'PngtuberMicrophone' }).vm.$emit('sample', 42, true)
    await flushPromises()
    expect(mocks.live.publish).not.toHaveBeenCalled()
    expect(wrapper.findComponent({ name: 'PngtuberDisplay' }).attributes('volume')).toBe('42')
    mocks.bridge.state.value.inputMode = 'controller'
    await flushPromises()
    wrapper.findComponent({ name: 'PngtuberMicrophone' }).vm.$emit('sample', 50, true)
    expect(mocks.live.publish).toHaveBeenCalledWith(50, true, 'controller')
    mocks.bridge.state.value.inputMode = 'client'
    await flushPromises()
    expect(mocks.live.stopPublishing).toHaveBeenCalledTimes(1)
    expect(wrapper.findComponent({ name: 'PngtuberMicrophone' }).exists()).toBe(false)
  })
  it('disables writes and runtime controls without login', async () => {
    ready()
    mocks.account.value.id = 0
    mocks.bridge.userId.value = 0
    wrapper = mount(PngtuberViewer, { global: { stubs } })
    const editor = wrapper.findComponent({ name: 'PngtuberExpressions' })
    expect(editor.attributes('disabled')).toBe('true')
    editor.vm.$emit('change', { scale: 2 })
    editor.vm.$emit('activate', DEFAULT_PNGTUBER_STATE.expressions[0])
    await flushPromises()
    expect(mocks.bridge.setState).not.toHaveBeenCalled()
    expect(mocks.live.control).not.toHaveBeenCalled()
  })
  it('validates the imported state before replacement', async () => {
    ready()
    wrapper = mount(PngtuberViewer, { global: { stubs } })
    mocks.imported = Promise.resolve({ expressions: [] })
    const input = wrapper.find('input[type="file"]')
    Object.defineProperty(input.element, 'files', { value: [new File(['zip'], 'model.zip')] })
    await input.trigger('change')
    await flushPromises()
    expect(mocks.bridge.setState).not.toHaveBeenCalled()
  })
  it('renders as a top-level manage page without standalone padding or back button', async () => {
    ready()
    mocks.route = { name: 'manage-pngtuber', query: {} }
    wrapper = mount(PngtuberViewer, { global: { stubs } })
    await flushPromises()
    expect(wrapper.find('.pngtuber-page').classes()).not.toContain('standalone')
    expect(wrapper.find('.pngtuber-page').classes()).toContain('is-manage')
    expect(wrapper.find('[data-test="manage-page-header"]').text()).toBe('PNGtuber')
    expect(wrapper.text()).not.toContain('返回')
  })
  it('defaults to simple mode for basic config and stays in simple mode during edits', async () => {
    ready()
    wrapper = mount(PngtuberViewer, { global: { stubs } })
    await flushPromises()
    expect(wrapper.findComponent({ name: 'PngtuberExpressions' }).props('advanced')).toBe(false)
    expect(wrapper.findComponent({ name: 'PngtuberAppearance' }).props('advanced')).toBe(false)

    mocks.bridge.state.value = { ...structuredClone(DEFAULT_PNGTUBER_STATE), threshold: 30, shoutThreshold: 85 }
    await flushPromises()
    expect(wrapper.findComponent({ name: 'PngtuberExpressions' }).props('advanced')).toBe(false)
  })
  it('auto-switches to advanced on initial load when existing config uses advanced features', async () => {
    const advancedState = structuredClone(DEFAULT_PNGTUBER_STATE)
    advancedState.expressions.push(createExpression('开心', 'happy'))
    mocks.bridge.state.value = advancedState
    mocks.bridge.isReady.value = true
    wrapper = mount(PngtuberViewer, { global: { stubs } })
    await flushPromises()
    expect(wrapper.findComponent({ name: 'PngtuberExpressions' }).props('advanced')).toBe(true)
    expect(wrapper.findComponent({ name: 'PngtuberAppearance' }).props('advanced')).toBe(true)
  })
  it('keeps end-away button available in simple mode while away is active', async () => {
    ready()
    mocks.live.runtime.value = { ...DEFAULT_PNGTUBER_RUNTIME, away: true }
    wrapper = mount(PngtuberViewer, {
      global: {
        stubs: {
          ...stubs,
          Button: { template: '<button><slot/></button>' },
        },
      },
    })
    await flushPromises()
    expect(wrapper.text()).toContain('结束暂离')
  })
  it('preserves custom closeThreshold and restores default shoutThreshold when editing threshold in simple mode', async () => {
    const customState = { ...structuredClone(DEFAULT_PNGTUBER_STATE), threshold: 30, closeThreshold: 5 }
    wrapper = mount(PngtuberInputSettings, {
      props: { state: customState, disabled: false, advanced: false },
      global: {
        stubs: {
          Alert: { template: '<div><slot/></div>' },
          AlertDescription: { template: '<div><slot/></div>' },
          Select: { template: '<div><slot/></div>' },
          SelectTrigger: { template: '<div><slot/></div>' },
          SelectValue: true,
          SelectContent: { template: '<div><slot/></div>' },
          SelectItem: { template: '<div><slot/></div>' },
          SettingRow: true,
          FormField: {
            name: 'FormField',
            props: ['label', 'type'],
            emits: ['change'],
            template: '<div data-test="field">{{ label }}</div>',
          },
        },
      },
    })
    const field = wrapper.findAllComponents({ name: 'FormField' }).find((c) => c.props('label') === '开口阈值')
    field?.vm.$emit('change', 40)
    expect(wrapper.emitted('change')?.[0]?.[0]).toEqual({ threshold: 40, shoutThreshold: 75 })

    await wrapper.setProps({
      state: { ...structuredClone(DEFAULT_PNGTUBER_STATE), threshold: 85, closeThreshold: 60, shoutThreshold: 85 },
    })
    field?.vm.$emit('change', 30)
    expect(wrapper.emitted('change')?.[1]?.[0]).toEqual({ threshold: 30, closeThreshold: 21, shoutThreshold: 75 })
  })
  it('respects explicit stored ui mode even when advanced config is present', async () => {
    window.localStorage.setItem(PNGTUBER_UI_MODE_STORAGE_KEY, 'simple')
    const advancedState = structuredClone(DEFAULT_PNGTUBER_STATE)
    advancedState.canvasWidth = 800
    mocks.bridge.state.value = advancedState
    mocks.bridge.isReady.value = true
    wrapper = mount(PngtuberViewer, { global: { stubs } })
    await flushPromises()
    expect(wrapper.findComponent({ name: 'PngtuberExpressions' }).props('advanced')).toBe(false)
  })
  it('shows blink image slots in simple mode only when auto blink is enabled', async () => {
    const state = structuredClone(DEFAULT_PNGTUBER_STATE)
    state.blinkEnabled = false
    wrapper = mount(PngtuberExpressions, {
      props: { state, disabled: false, controlDisabled: false, advanced: false },
      global: {
        stubs: {
          Card: { template: '<div><slot/></div>' },
          CardHeader: { template: '<div><slot/></div>' },
          CardTitle: { template: '<div><slot/></div>' },
          CardContent: { template: '<div><slot/></div>' },
          PngtuberImageSlot: { props: ['label'], template: '<div data-test="slot">{{ label }}</div>' },
          SettingRow: { props: ['title'], template: '<div data-test="setting-row">{{ title }}</div>' },
          Button: true,
        },
      },
    })
    expect(wrapper.findAll('[data-test="slot"]').map((n) => n.text())).toEqual(['静止 / 睁眼', '说话 / 睁眼'])

    await wrapper.setProps({ state: { ...state, blinkEnabled: true } })
    expect(wrapper.findAll('[data-test="slot"]').map((n) => n.text())).toEqual([
      '静止 / 睁眼',
      '说话 / 睁眼',
      '静止 / 闭眼',
      '说话 / 闭眼',
    ])
  })
  it('OBS mounts independent auto-start capture only in microphone mode', async () => {
    ready('controller')
    wrapper = mount(PngtuberObsPage, { global: { stubs } })
    expect(mocks.options.role).toBe('viewer')
    expect(wrapper.findComponent({ name: 'PngtuberMicrophone' }).exists()).toBe(false)
    mocks.bridge.state.value.inputMode = 'microphone'
    await flushPromises()
    const mic = wrapper.findComponent({ name: 'PngtuberMicrophone' })
    expect(mic.props('autoStart')).toBe(true)
    expect(mic.props('controls')).toBe(false)
  })
})
describe('PNGTuber browser hotkeys', () => {
  it('toggles the active expression off and forwards timed duration', async () => {
    const base = DEFAULT_PNGTUBER_STATE.expressions[0]
    const expressions = [
      { ...base, id: 'toggle', hotkey: 'Ctrl+KeyT', hotkeyMode: 'toggle' as const },
      { ...base, id: 'timed', hotkey: 'KeyD', hotkeyMode: 'timed' as const, durationMs: 2300 },
    ]
    const control = vi.fn(async () => {})
    wrapper = mount(
      defineComponent({
        setup() {
          usePngtuberHotkeys({
            expressions: () => expressions,
            runtime: () => ({ ...DEFAULT_PNGTUBER_RUNTIME, expressionId: 'toggle' }),
            enabled: () => true,
            control,
          })
          return () => null
        },
      }),
    )
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyT', ctrlKey: true }))
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyD' }))
    await flushPromises()
    expect(control.mock.calls).toEqual([
      ['', 0],
      ['timed', 2300],
    ])
  })
  it('serializes quick hold release, ignores input targets, and releases on blur', async () => {
    const expression = {
      ...DEFAULT_PNGTUBER_STATE.expressions[0],
      id: 'hold',
      hotkey: 'KeyH',
      hotkeyMode: 'hold' as const,
    }
    const control = vi.fn(async () => {})
    wrapper = mount(
      defineComponent({
        setup() {
          usePngtuberHotkeys({
            expressions: () => [expression],
            runtime: () => ({ ...DEFAULT_PNGTUBER_RUNTIME, expressionId: 'previous' }),
            enabled: () => true,
            control,
          })
          return () => null
        },
      }),
    )
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyH' }))
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyH' }))
    await flushPromises()
    expect(control.mock.calls).toEqual([
      ['hold', 0],
      ['previous', 0],
    ])
    control.mockClear()
    const input = document.createElement('input')
    document.body.append(input)
    input.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyH', bubbles: true }))
    input.remove()
    await flushPromises()
    expect(control).not.toHaveBeenCalled()
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyH' }))
    window.dispatchEvent(new Event('blur'))
    await flushPromises()
    expect(control.mock.calls).toEqual([
      ['hold', 0],
      ['previous', 0],
    ])
  })
})
