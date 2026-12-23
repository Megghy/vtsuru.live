import { defineComponent, ref } from 'vue'
import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { ObsFeedbackMode } from '@/apps/obs/core/obsWidgetConfig'
import type { ObsNotificationRecord } from '@/domains/danmaku/useOBSNotification'

import { useObsListFeedback } from '../useObsListFeedback'

let capturedHandler: ((record: ObsNotificationRecord) => void) | null = null
const mockUnsubscribe = vi.fn()

vi.mock('@/domains/danmaku/useOBSNotification', () => ({
  useOBSNotification: () => ({
    subscribe: vi.fn((_sources: string[], handler: (record: ObsNotificationRecord) => void) => {
      capturedHandler = handler
      return mockUnsubscribe
    }),
  }),
}))

function makeRecord(overrides: Partial<ObsNotificationRecord> = {}): ObsNotificationRecord {
  return {
    id: `rec-${Math.random()}`,
    type: 'failed',
    title: '点播',
    message: '观众A 点播失败: 冷却中',
    publicText: '冷却中 (42s)',
    publicSilent: false,
    source: 'live-request',
    userName: '观众A',
    timestamp: Date.now(),
    reasonCode: 'cooldown',
    extras: {},
    ...overrides,
  }
}

describe('useObsListFeedback', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    capturedHandler = null
    mockUnsubscribe.mockClear()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  function mountComposable(modeRef = ref<ObsFeedbackMode>('failed'), isPreview = ref(false)) {
    let exposed!: ReturnType<typeof useObsListFeedback>
    const Comp = defineComponent({
      setup() {
        exposed = useObsListFeedback({
          source: 'live-request',
          targetUserId: ref('42'),
          feedbackMode: modeRef,
          isPreview,
        })
        return () => null
      },
    })
    const wrapper = mount(Comp)
    return { wrapper, exposed }
  }

  it('defaults to failed-only mode, ignores success and publicSilent, and auto-dismisses', () => {
    const mode = ref<ObsFeedbackMode>('failed')
    const { wrapper, exposed } = mountComposable(mode)

    expect(capturedHandler).toBeTruthy()

    // 成功事件在仅失败模式下忽略
    capturedHandler!(makeRecord({ type: 'success', publicText: '已点播《晴天》', reasonCode: undefined }))
    expect(exposed.activeFeedback.value).toBeNull()

    // 黑名单 publicSilent 忽略
    capturedHandler!(makeRecord({ publicSilent: true, reasonCode: 'blacklist', publicText: '处于黑名单中' }))
    expect(exposed.activeFeedback.value).toBeNull()

    // 冷却失败展示
    capturedHandler!(makeRecord({ id: 'cd-1', publicText: '冷却中 (42s)' }))
    expect(exposed.activeFeedback.value).toEqual({
      id: 'cd-1',
      tone: 'danger',
      userName: '观众A',
      text: '冷却中 (42s)',
    })

    // 同用户重复冷却原地更新文本，不换 id
    vi.advanceTimersByTime(3000)
    capturedHandler!(makeRecord({ id: 'cd-2', publicText: '冷却中 (39s)' }))
    expect(exposed.activeFeedback.value).toEqual({
      id: 'cd-1',
      tone: 'danger',
      userName: '观众A',
      text: '冷却中 (39s)',
    })

    // 重新计时满 5 秒后消失
    vi.advanceTimersByTime(4999)
    expect(exposed.activeFeedback.value).not.toBeNull()
    vi.advanceTimersByTime(1)
    expect(exposed.activeFeedback.value).toBeNull()

    wrapper.unmount()
    expect(mockUnsubscribe).toHaveBeenCalledTimes(1)
  })

  it('shows success notifications when feedbackMode is all', () => {
    const mode = ref<ObsFeedbackMode>('all')
    const { wrapper, exposed } = mountComposable(mode)

    capturedHandler!(makeRecord({ id: 'ok-1', type: 'success', publicText: '已点播《晴天》', reasonCode: undefined }))
    expect(exposed.activeFeedback.value).toEqual({
      id: 'ok-1',
      tone: 'success',
      userName: '观众A',
      text: '已点播《晴天》',
    })

    vi.advanceTimersByTime(3500)
    expect(exposed.activeFeedback.value).toBeNull()
    wrapper.unmount()
  })

  it('does not subscribe when feedbackMode is off', () => {
    const mode = ref<ObsFeedbackMode>('off')
    const { wrapper } = mountComposable(mode)
    expect(capturedHandler).toBeNull()
    wrapper.unmount()
  })
})
