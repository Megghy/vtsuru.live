import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, ref } from 'vue'

import { DuplicateVideoPolicy } from '@/api/generated/model'

const mockGetApiVideoCollectGet = vi.fn()
const mockPostApiVideoCollectAdd = vi.fn()
const mockResolveVideoCollectVideo = vi.fn()

vi.mock('vue-router', () => ({
  useRoute: () => ({
    params: { id: 'collect-1' },
    fullPath: '/video-collect/collect-1',
  }),
  useRouter: () => ({
    push: vi.fn(),
  }),
}))

vi.mock('@/api/generated/video-collect/video-collect', () => ({
  getApiVideoCollectGet: (...args: unknown[]) => mockGetApiVideoCollectGet(...args),
  postApiVideoCollectAdd: (...args: unknown[]) => mockPostApiVideoCollectAdd(...args),
}))

vi.mock('@/api/video-collect-extra', () => ({
  resolveVideoCollectVideo: (...args: unknown[]) => mockResolveVideoCollectVideo(...args),
  fetchMyVideoCollectSubmissions: vi.fn().mockResolvedValue([]),
  withdrawMyVideoCollectSubmission: vi.fn().mockResolvedValue(undefined),
}))

vi.mock('@/domains/auth/useBiliAuth', () => ({
  useBiliAuth: () => ({
    isAuthed: false,
    biliAuth: null,
    getBiliAuthHeaders: vi.fn().mockResolvedValue(new Map()),
  }),
}))

vi.mock('@/apps/web/pages/video-collect/VideoCollectPageShell.vue', () => ({
  default: defineComponent({
    template: '<div><slot /></div>',
  }),
}))

vi.mock('@/domains/auth/CaptchaWidget.vue', () => ({
  default: defineComponent({
    props: {
      modelValue: { type: String, default: '' },
    },
    emits: ['update:modelValue'],
    setup(_, { emit, expose }) {
      emit('update:modelValue', 'test-captcha-token')
      expose({
        reset: vi.fn(),
        remove: vi.fn(),
        refresh: vi.fn(),
      })
      return {}
    },
    template: '<div data-test="captcha" />',
  }),
}))

vi.mock('@/shared/utils', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/shared/utils')>()
  return {
    ...actual,
    toast: {
      error: vi.fn(),
      warning: vi.fn(),
      success: vi.fn(),
    },
  }
})

import VideoCollectPublic from '@/apps/web/pages/video-collect/VideoCollectPublic.vue'

function makeTable() {
  const now = Date.now()
  return {
    id: 'collect-1',
    shortId: 'collect-1',
    name: '测试视频征集',
    description: '欢迎投稿',
    startAt: now - 60_000,
    endAt: now + 3_600_000,
    isFinish: false,
    videoCount: 2,
    maxVideoCount: 20,
    maxVideoPerUser: 0,
    minVideoDuration: 0,
    maxVideoDuration: 0,
    requireDescription: false,
    allowUnregisteredUser: true,
    duplicatePolicy: DuplicateVideoPolicy.MergeRecommendations,
    allowedPartitions: [],
    owner: {
      id: 1,
      name: '测试主播',
    },
  }
}

function makePreview(bvid: string, options?: { length?: number; page?: number; startTime?: number | null }) {
  return {
    video: {
      id: bvid,
      title: `视频 ${bvid}`,
      description: '',
      publistTime: 1700000000000,
      ownerName: 'UP主',
      ownerUId: 1001,
      cover: '',
      length: options?.length ?? 300,
      partitionId: 1,
      partitionName: '游戏',
      createTime: '',
      updateTime: '',
      isDeleted: false,
      sort: 0,
    },
    page: options?.page ?? 1,
    pageCount: 3,
    eligible: true,
    ruleError: null,
    alreadyExists: false,
    startTime: options?.startTime ?? null,
  }
}

describe('VideoCollectPublic.vue startTime state & submission', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    mockGetApiVideoCollectGet.mockReset().mockResolvedValue({
      code: 200,
      data: { table: makeTable() },
    })
    mockPostApiVideoCollectAdd.mockReset().mockResolvedValue({
      code: 200,
      message: 'ok',
    })
    mockResolveVideoCollectVideo.mockReset()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  async function mountPage() {
    const wrapper = mount(VideoCollectPublic, {
      global: {
        directives: {
          reveal: () => {},
        },
        stubs: {
          MotionContentSwap: {
            template: '<div><slot /></div>',
          },
        },
      },
    })
    await flushPromises()
    return wrapper
  }

  it('未触碰开始时间提交 undefined，显式清空后提交 0', async () => {
    mockResolveVideoCollectVideo.mockResolvedValue(makePreview('BV1aa411c7mD', { startTime: null }))
    const wrapper = await mountPage()

    const videoInput = wrapper.find('input[placeholder*="BV 号"]')
    await videoInput.setValue('https://www.bilibili.com/video/BV1aa411c7mD')
    await vi.advanceTimersByTimeAsync(500)
    await flushPromises()

    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(mockPostApiVideoCollectAdd).toHaveBeenCalledTimes(1)
    expect(mockPostApiVideoCollectAdd.mock.calls[0][0].startTime).toBeUndefined()

    // 再投一个带 ?t=45 的视频并显式清空，应提交 startTime: 0
    await wrapper.findAll('button').find((b) => b.text().includes('再推荐一个'))!.trigger('click')
    mockResolveVideoCollectVideo.mockResolvedValue(makePreview('BV1bb411c7mD', { startTime: 45 }))
    await wrapper.find('input[placeholder*="BV 号"]').setValue('https://www.bilibili.com/video/BV1bb411c7mD?t=45')
    await vi.advanceTimersByTimeAsync(500)
    await flushPromises()

    await wrapper.find('button[aria-label="清空开始时间"]').trigger('click')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(mockPostApiVideoCollectAdd).toHaveBeenCalledTimes(2)
    expect(mockPostApiVideoCollectAdd.mock.calls[1][0].startTime).toBe(0)
  })

  it('切换链接立即清除旧时间并在解析完成前阻止提交', async () => {
    const pendingResolve = ref<((val: ReturnType<typeof makePreview>) => void) | null>(null)
    mockResolveVideoCollectVideo
      .mockResolvedValueOnce(makePreview('BV1aa411c7mD', { length: 300 }))
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            pendingResolve.value = resolve
          }),
      )

    const wrapper = await mountPage()
    const videoInput = wrapper.find('input[placeholder*="BV 号"]')

    await videoInput.setValue('BV1aa411c7mD')
    await vi.advanceTimersByTimeAsync(500)
    await flushPromises()

    // 展开并手动输入 90 秒
    await wrapper.find('button[aria-expanded]').trigger('click')
    await wrapper.find('input[aria-label="精确开始时间"]').setValue('01:30')

    // 切换到视频 B，未等解析完成即尝试提交
    await videoInput.setValue('BV1bb411c7mD')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(mockPostApiVideoCollectAdd).not.toHaveBeenCalled()

    // 完成视频 B 的防抖与解析
    await vi.advanceTimersByTimeAsync(500)
    pendingResolve.value?.(makePreview('BV1bb411c7mD', { length: 120, startTime: 15 }))
    await flushPromises()

    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(mockPostApiVideoCollectAdd).toHaveBeenCalledTimes(1)
    expect(mockPostApiVideoCollectAdd.mock.calls[0][0].video).toBe('BV1bb411c7mD')
    expect(mockPostApiVideoCollectAdd.mock.calls[0][0].startTime).toBe(15)
  })

  it('清空链接或同一 BV 切换分 P 会完整重置手动时间与非法输入错误', async () => {
    mockResolveVideoCollectVideo
      .mockResolvedValueOnce(makePreview('BV1aa411c7mD', { page: 1, length: 300 }))
      .mockResolvedValueOnce(makePreview('BV1aa411c7mD', { page: 2, length: 180, startTime: 20 }))
      .mockResolvedValueOnce(makePreview('BV1cc411c7mD', { page: 1, length: 240, startTime: 35 }))

    const wrapper = await mountPage()
    const videoInput = wrapper.find('input[placeholder*="BV 号"]')

    await videoInput.setValue('https://www.bilibili.com/video/BV1aa411c7mD?p=1')
    await vi.advanceTimersByTimeAsync(500)
    await flushPromises()

    await wrapper.find('button[aria-expanded]').trigger('click')
    await wrapper.find('input[aria-label="精确开始时间"]').setValue('02:00')

    // 同一 BV 切到 p=2&t=20
    await videoInput.setValue('https://www.bilibili.com/video/BV1aa411c7mD?p=2&t=20')
    await vi.advanceTimersByTimeAsync(500)
    await flushPromises()

    expect(wrapper.find('input[aria-label="精确开始时间"]').element).toHaveProperty('value', '00:20')

    // 输入非法格式，再清空链接并换新视频
    await wrapper.find('input[aria-label="精确开始时间"]').setValue('bad-time')
    expect(wrapper.text()).toContain('时间格式无效')

    await videoInput.setValue('')
    expect(wrapper.text()).not.toContain('时间格式无效')

    await videoInput.setValue('https://www.bilibili.com/video/BV1cc411c7mD?t=35')
    await vi.advanceTimersByTimeAsync(500)
    await flushPromises()

    expect(wrapper.find('input[aria-label="精确开始时间"]').element).toHaveProperty('value', '00:35')
  })
})
