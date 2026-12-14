import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { clearBiliVideoResolveCache, resolveBiliVideo } from '@/api/bili-extra'
import RichMessageText from '@/shared/components/RichMessageText.vue'
import { resetMessageLinkPreviewState, useMessageLinkActions } from '@/shared/composables/useMessageLinkActions'
import { openExternalUrl } from '@/shared/platform'
import { TooltipProvider } from '@/shared/ui/tooltip'

vi.mock('@/api/bili-extra', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api/bili-extra')>()
  return {
    ...actual,
    resolveBiliVideo: vi.fn(),
  }
})

vi.mock('@/shared/platform', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/shared/platform')>()
  return {
    ...actual,
    openExternalUrl: vi.fn().mockResolvedValue(undefined),
  }
})

describe('RichMessageText.vue', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    clearBiliVideoResolveCache()
    resetMessageLinkPreviewState()
  })

  it('提取 BV 号并点击后立即打开站内预览同时回填视频标题卡片', async () => {
    vi.mocked(resolveBiliVideo).mockResolvedValue({
      bvid: 'BV1EW411R77n',
      title: '演示视频标题',
      cover: 'https://i0.hdslb.com/bfs/archive/demo.jpg',
      ownerName: '示例UP',
      ownerUid: 1001,
      duration: 185,
      page: 2,
      pageCount: 3,
      startTime: 90,
    })

    const wrapper = mount(
      {
        components: { TooltipProvider, RichMessageText },
        template:
          '<TooltipProvider><RichMessageText text="推荐看 https://www.bilibili.com/video/BV1EW411R77n?p=2&t=90 太强了" /></TooltipProvider>',
      },
      { attachTo: document.body },
    )

    const inlineButton = wrapper.find('.rich-message-text button')
    expect(inlineButton.exists()).toBe(true)
    expect(wrapper.find('.extracted-links-bar').exists()).toBe(true)

    await inlineButton.trigger('click')
    const { previewState } = useMessageLinkActions()
    expect(previewState.open).toBe(true)
    expect(previewState.bvid).toBe('BV1EW411R77n')
    expect(previewState.page).toBe(2)
    expect(previewState.startTime).toBe(90)

    await flushPromises()
    expect(previewState.title).toBe('演示视频标题')
    expect(wrapper.text()).toContain('演示视频标题')
    expect(wrapper.text()).toContain('示例UP')
    wrapper.unmount()
  })

  it('b23 短链解析非视频时自动回退打开原链接', async () => {
    vi.mocked(resolveBiliVideo).mockRejectedValue(new Error('未能从该短链解析出有效的 B 站视频'))

    const wrapper = mount({
      components: { TooltipProvider, RichMessageText },
      template: '<TooltipProvider><RichMessageText text="看看动态 https://b23.tv/nonvideo" /></TooltipProvider>',
    })

    const inlineButton = wrapper.find('.rich-message-text button')
    await inlineButton.trigger('click')
    await flushPromises()

    expect(openExternalUrl).toHaveBeenCalledWith('https://b23.tv/nonvideo')
    expect(useMessageLinkActions().previewState.open).toBe(false)
    wrapper.unmount()
  })

  it('disabled 审核模糊态不渲染链接交互与提取条', () => {
    const wrapper = mount({
      components: { TooltipProvider, RichMessageText },
      template: '<TooltipProvider><RichMessageText text="看看 BV1EW411R77n https://example.com" :disabled="true" /></TooltipProvider>',
    })

    expect(wrapper.find('.extracted-links-bar').exists()).toBe(false)
    expect(wrapper.find('a').exists()).toBe(false)
    expect(wrapper.find('button').exists()).toBe(false)
    expect(wrapper.text()).toContain('BV1EW411R77n')
    wrapper.unmount()
  })

  it('普通外链点击调用 openExternalUrl 并保持安全属性', async () => {
    const wrapper = mount({
      components: { TooltipProvider, RichMessageText },
      template: '<TooltipProvider><RichMessageText text="文档在 https://example.com/guide" /></TooltipProvider>',
    })

    const link = wrapper.find('a[href="https://example.com/guide"]')
    expect(link.exists()).toBe(true)
    expect(link.attributes('rel')).toBe('noopener noreferrer')

    await link.trigger('click')
    expect(openExternalUrl).toHaveBeenCalledWith('https://example.com/guide')
    wrapper.unmount()
  })

  it('先解析含分 P/空降的链接不会污染同视频裸 BV 的播放参数与外跳链接', async () => {
    vi.mocked(resolveBiliVideo).mockResolvedValue({
      bvid: 'BV1EW411R77n',
      title: '缓存测试视频',
      cover: 'https://i0.hdslb.com/bfs/archive/demo.jpg',
      ownerName: '示例UP',
      ownerUid: 1001,
      duration: 300,
      page: 2,
      pageCount: 3,
      startTime: 90,
    })

    const wrapper = mount({
      components: { TooltipProvider, RichMessageText },
      template:
        '<TooltipProvider><RichMessageText text="带参数 https://www.bilibili.com/video/BV1EW411R77n?p=2&t=90 裸号 BV1EW411R77n" /></TooltipProvider>',
    })

    const inlineButtons = wrapper.findAll('.rich-message-text button')
    await inlineButtons[0].trigger('click')
    await flushPromises()

    const { previewState } = useMessageLinkActions()
    expect(previewState.page).toBe(2)
    expect(previewState.startTime).toBe(90)

    await inlineButtons[1].trigger('click')
    expect(previewState.page).toBe(1)
    expect(previewState.startTime).toBeNull()
    wrapper.unmount()
  })

  it('慢短链解析期间切换到其他 BV 时丢弃过期短链回调且不触发意外外跳', async () => {
    let rejectSlowShort!: (err: Error) => void
    const slowPromise = new Promise<never>((_resolve, reject) => {
      rejectSlowShort = reject
    })

    vi.mocked(resolveBiliVideo).mockImplementation((input) => {
      if (input.includes('b23.tv')) return slowPromise
      return Promise.resolve({
        bvid: 'BV1EW411R77n',
        title: '新视频',
        cover: '',
        ownerName: 'UP',
        ownerUid: 1,
        duration: 120,
        page: 1,
        pageCount: 1,
        startTime: null,
      })
    })

    const wrapper = mount({
      components: { TooltipProvider, RichMessageText },
      template:
        '<TooltipProvider><RichMessageText text="慢短链 https://b23.tv/slow 正常 BV1EW411R77n" /></TooltipProvider>',
    })

    const inlineButtons = wrapper.findAll('.rich-message-text button')
    await inlineButtons[0].trigger('click')
    await inlineButtons[1].trigger('click')
    rejectSlowShort(new Error('not a video'))
    await flushPromises()

    expect(openExternalUrl).not.toHaveBeenCalled()
    expect(useMessageLinkActions().previewState.bvid).toBe('BV1EW411R77n')
    expect(useMessageLinkActions().previewState.open).toBe(true)
    wrapper.unmount()
  })
})
