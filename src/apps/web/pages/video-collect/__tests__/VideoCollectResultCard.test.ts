import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { nextTick } from 'vue'

import { VideoFrom, VideoStatus } from '@/api/generated/model'
import VideoCollectResultCard from '@/apps/web/pages/video-collect/VideoCollectResultCard.vue'

describe('VideoCollectResultCard.vue', () => {
  const mockItem = {
    info: {
      bvid: 'BV1xx411c7mD',
      status: VideoStatus.Accepted,
      watched: false,
      page: 1,
      senders: [
        {
          sendAt: 1700000000000,
          sender: '热心粉丝小张',
          senderId: 123456,
          description: '主播这个视频真的太好笑了！强烈推荐！',
          from: VideoFrom.Collect,
        },
      ],
    },
    video: {
      id: 'BV1xx411c7mD',
      title: '【高能切片】超搞笑名场面集锦',
      description: '原视频简介内容',
      publistTime: 1700000000000,
      ownerName: '切片UP主',
      ownerUId: 654321,
      cover: 'https://i0.hdslb.com/bfs/archive/test.jpg',
      length: 185,
      partitionId: 1,
      partitionName: '游戏',
      createTime: '',
      updateTime: '',
      isDeleted: false,
      sort: 0,
    },
  }

  it('正确渲染视频标题、UP 主、BV 号以及推荐人与推荐理由', () => {
    const wrapper = mount(VideoCollectResultCard, {
      props: {
        item: mockItem,
        index: 0,
        presentation: 'plain',
        revealed: true,
      },
    })

    expect(wrapper.text()).toContain('【高能切片】超搞笑名场面集锦')
    expect(wrapper.text()).toContain('切片UP主')
    expect(wrapper.text()).toContain('BV1xx411c7mD')
    expect(wrapper.text()).toContain('热心粉丝小张')
    expect(wrapper.text()).toContain('主播这个视频真的太好笑了！强烈推荐！')
    expect(wrapper.text()).toContain('03:05')
  })

  it('点击已看状态切换按钮触发 toggleWatched 事件', async () => {
    const wrapper = mount(VideoCollectResultCard, {
      props: {
        item: mockItem,
        index: 0,
        watched: false,
      },
    })

    const watchBtn = wrapper.find('.watch-toggle-btn')
    expect(watchBtn.exists()).toBe(true)
    await watchBtn.trigger('click')

    expect(wrapper.emitted('toggleWatched')).toBeTruthy()
    expect(wrapper.emitted('toggleWatched')!.length).toBe(1)
  })

  it('翻牌模式下：未揭晓时点击卡片触发 toggleReveal，揭晓后点击触发 select', async () => {
    const wrapper = mount(VideoCollectResultCard, {
      props: {
        item: mockItem,
        index: 0,
        presentation: 'flip',
        revealed: false,
      },
    })

    // 点击未翻开的卡片
    await wrapper.find('.mystery-face').trigger('click')
    expect(wrapper.emitted('toggleReveal')).toBeTruthy()

    // 更新为已翻开
    await wrapper.setProps({ revealed: true })
    await wrapper.find('.video-result-card__content').trigger('click')
    expect(wrapper.emitted('select')).toBeTruthy()

    // 点击盖上按钮
    const flipBackBtn = wrapper.find('.flip-back-btn')
    expect(flipBackBtn.exists()).toBe(true)
    await flipBackBtn.trigger('click')
    expect(wrapper.emitted('toggleReveal')!.length).toBe(2)
  })

  it('展示空降起始时间标签', () => {
    const wrapper = mount(VideoCollectResultCard, {
      props: {
        item: {
          ...mockItem,
          info: {
            ...mockItem.info,
            startTime: 95,
          },
        },
        index: 0,
      },
    })

    expect(wrapper.text()).toContain('空降 01:35')
  })

  it('无推荐人时优雅降级展示原简介或占位，不产生异常', () => {
    const itemWithoutSender = {
      ...mockItem,
      info: {
        ...mockItem.info,
        senders: [],
      },
    }

    const wrapper = mount(VideoCollectResultCard, {
      props: {
        item: itemWithoutSender,
        index: 0,
        featured: true,
      },
    })

    expect(wrapper.text()).toContain('原视频简介内容')
    expect(wrapper.classes()).toContain('is-featured')
  })

  it('焦点单卡滚动态与落定态正确切换 is-rolling 样式类且落定态无截断入口', async () => {
    const longText = '这是一段很长的推荐留言，'.repeat(15)
    const wrapper = mount(VideoCollectResultCard, {
      props: {
        item: {
          ...mockItem,
          info: {
            ...mockItem.info,
            senders: [{ ...mockItem.info.senders[0], description: longText }],
          },
        },
        index: 0,
        featured: true,
        rolling: true,
      },
    })

    expect(wrapper.classes()).toContain('is-featured')
    expect(wrapper.classes()).toContain('is-rolling')

    await wrapper.setProps({ rolling: false })
    await nextTick()
    expect(wrapper.classes()).not.toContain('is-rolling')
    expect(wrapper.find('.sender-popover-trigger').exists()).toBe(false)
    expect(wrapper.text()).toContain(longText)
  })

  it('网格态推荐留言发生截断时显示「查看全文」、点击留言打开浮层不误触跳转，且切换视频后关闭浮层', async () => {
    const longText = '非常长的推荐理由内容，用于验证在多列网格下超出行数时展示全文入口。'.repeat(6)
    const wrapper = mount(VideoCollectResultCard, {
      attachTo: document.body,
      props: {
        item: {
          ...mockItem,
          info: {
            ...mockItem.info,
            senders: [{ ...mockItem.info.senders[0], description: longText }],
          },
        },
        index: 0,
        featured: false,
      },
    })

    try {
      const quoteEl = wrapper.find('.recommend-quote').element as HTMLElement
      Object.defineProperty(quoteEl, 'scrollHeight', { value: 120, configurable: true })
      Object.defineProperty(quoteEl, 'clientHeight', { value: 52, configurable: true })

      await wrapper.setProps({ revealed: false })
      await wrapper.setProps({ revealed: true })
      await nextTick()

      const trigger = wrapper.find('.sender-popover-trigger')
      expect(trigger.exists()).toBe(true)
      expect(trigger.text()).toBe('查看全文')

      await wrapper.find('.recommend-quote').trigger('click')
      await nextTick()
      expect(wrapper.emitted('select')).toBeFalsy()
      expect(document.body.textContent).toContain('推荐留言')
      expect(document.body.textContent).toContain(longText)

      await wrapper.setProps({
        item: {
          ...mockItem,
          info: {
            ...mockItem.info,
            bvid: 'BV1yy411c7mE',
            senders: [{ ...mockItem.info.senders[0], description: '短留言' }],
          },
        },
      })
      await nextTick()
      expect(document.body.querySelector('[data-state="open"]')).toBeNull()
    } finally {
      wrapper.unmount()
    }
  })
})
