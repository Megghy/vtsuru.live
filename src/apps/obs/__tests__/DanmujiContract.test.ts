import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, nextTick, ref } from 'vue'

import { EventDataTypes } from '@/api/generated/model'
import * as messageTypes from '@/apps/obs/components/blivechat/constants'
import MessageRender from '@/apps/obs/components/blivechat/MessageRender.vue'
import Ticker from '@/apps/obs/components/blivechat/Ticker.vue'
import { useDanmujiConfig } from '@/apps/obs/composables/useDanmujiConfig'
import DanmujiOBS from '@/apps/obs/pages/DanmujiOBS.vue'
import { fetchPublicObsWidget } from '@/domains/obs-widgets/api'
import { normalizeDanmujiConfig } from '@/shared/danmujiConfig'
import { buildDanmujiCss } from '@/shared/danmujiStyle'
import { GuidUtils } from '@/shared/utils'

vi.mock('@/shared/composables/useRouteQueryParam', () => ({ useRouteQueryParam: () => ref(undefined) }))

vi.mock('@/api/query', () => ({
  QueryGetAPI: vi.fn().mockResolvedValue({ code: 200, data: [] }),
}))

const { bannedOuids } = vi.hoisted(() => ({ bannedOuids: new Set<string>() }))

vi.mock('@/domains/obs-widgets/api', () => ({
  fetchPublicObsWidget: vi.fn().mockResolvedValue(null),
  registerObsWidgetDebug: vi.fn(() => () => {}),
}))

vi.mock('@/api/account', () => ({
  useAccount: () => ref({ id: 1, biliBlackList: {} }),
  isInBiliBlackList: (ouid?: string | null) => !!ouid && bannedOuids.has(ouid),
}))

const mockInitOpenlive = vi.fn()
vi.mock('@/domains/danmaku/useDanmakuClient', () => ({
  useDanmakuClient: () => ({
    connected: false,
    initOpenlive: mockInitOpenlive,
    onEvent: vi.fn(),
    offEvent: vi.fn(),
  }),
}))

describe('MessageRender CSS & 消息管理契约', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
    document.head.querySelectorAll('style').forEach((el) => el.remove())
  })

  it('初始挂载时立即在 document.head 注入 customCss', () => {
    const customCss = 'body { background: red; }'
    const wrapper = mount(MessageRender, {
      props: {
        customCss,
      },
    })

    const styles = Array.from(document.head.querySelectorAll('style'))
    const match = styles.find((s) => s.textContent?.includes('background: red'))
    expect(match).toBeDefined()

    wrapper.unmount()
  })

  it('setCss 立即应用传入样式', async () => {
    const wrapper = mount(MessageRender, {
      props: {
        customCss: '.old { color: black; }',
      },
    })

    // 调用 setCss 传入新 CSS
    wrapper.vm.setCss('.new { color: blue; }')

    const styles = Array.from(document.head.querySelectorAll('style'))
    const match = styles.find((s) => s.textContent?.includes('.new { color: blue; }'))
    expect(match).toBeDefined()

    wrapper.unmount()
  })

  it('组件销毁后无残留 style，且后续防抖回调不会重新注入', () => {
    const wrapper = mount(MessageRender, {
      props: {
        customCss: '.destroy-test { color: green; }',
      },
    })

    expect(
      Array.from(document.head.querySelectorAll('style')).some((s) => s.textContent?.includes('.destroy-test')),
    ).toBe(true)

    // 触发一个防抖更新
    wrapper.vm.setCss('.late-update { color: orange; }')

    // 立即销毁组件
    wrapper.unmount()

    // 销毁后 style 应该已被移除
    expect(
      Array.from(document.head.querySelectorAll('style')).some((s) => s.textContent?.includes('.destroy-test')),
    ).toBe(false)

    // 即使定时器走完，也不会有残留或重新注入
    vi.advanceTimersByTime(2000)
    expect(
      Array.from(document.head.querySelectorAll('style')).some((s) => s.textContent?.includes('.late-update')),
    ).toBe(false)
  })

  it('delMessage 与 deleteMessage 能正确删除指定 ID 的消息', async () => {
    const wrapper = mount(MessageRender)
    wrapper.vm.messages = [
      { id: 'msg-1', type: 1, content: 'first', time: new Date() },
      { id: 'msg-2', type: 1, content: 'second', time: new Date() },
    ]

    wrapper.vm.delMessage('msg-1')
    vi.runOnlyPendingTimers()
    await nextTick()
    expect(wrapper.vm.messages.map((m: any) => m.id)).toEqual(['msg-2'])

    wrapper.vm.deleteMessage('msg-2')
    vi.runOnlyPendingTimers()
    await nextTick()
    expect(wrapper.vm.messages).toHaveLength(0)

    wrapper.unmount()
  })

  it('clearMessages 清空所有消息与缓冲队列', () => {
    const wrapper = mount(MessageRender)
    wrapper.vm.messages = [{ id: '1', type: 1, time: new Date() }]
    wrapper.vm.paidMessages = [{ id: '2', type: 2, time: new Date() }]
    wrapper.vm.smoothedMessageQueue = [[{ id: '3', type: 1, time: new Date() }]]
    wrapper.vm.messagesBuffer = [{ id: '4', type: 1, time: new Date() }]

    wrapper.vm.clearMessages()

    expect(wrapper.vm.messages).toHaveLength(0)
    expect(wrapper.vm.paidMessages).toHaveLength(0)
    expect(wrapper.vm.smoothedMessageQueue).toHaveLength(0)
    expect(wrapper.vm.messagesBuffer).toHaveLength(0)

    wrapper.unmount()
  })
})

describe('DanmujiOBS 底层契约与预览隔离', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    mockInitOpenlive.mockClear()
  })

  afterEach(() => {
    bannedOuids.clear()
    document.head.querySelectorAll('style').forEach((el) => el.remove())
  })

  it('preview 模式同步初始化、触发 ready 事件且不建立真实开放平台连接', async () => {
    const wrapper = mount(DanmujiOBS, {
      props: {
        preview: true,
      },
    })

    await nextTick()
    await nextTick()

    // 应该触发 ready 事件
    expect(wrapper.emitted('ready')).toBeTruthy()
    // preview 模式不应调用真实连接
    expect(mockInitOpenlive).not.toHaveBeenCalled()

    // 暴露出的公共方法必须完备
    expect(typeof wrapper.vm.setCss).toBe('function')
    expect(typeof wrapper.vm.testAddMessage).toBe('function')
    expect(typeof wrapper.vm.pushTestEvent).toBe('function')
    expect(typeof wrapper.vm.clearMessages).toBe('function')

    wrapper.unmount()
  })

  it('统一外部配置，优先使用 props.customCss，并正确将 string[] 转换为换行 string', async () => {
    const customCss = '.preview-theme { color: #abcdef; }'
    const wrapper = mount(DanmujiOBS, {
      props: {
        preview: true,
        customCss,
        config: normalizeDanmujiConfig({
          blockUsers: ['banned_one', 'banned_two'],
          blockKeywords: ['blocked_word'],
          showDanmaku: true,
          maxNumber: 50,
        }),
      },
    })

    await nextTick()

    // 确认 MessageRender 正确接收到了 props
    const renderComponent = wrapper.findComponent(MessageRender)
    expect(renderComponent.exists()).toBe(true)
    expect(renderComponent.props('customCss')).toBe(customCss)
    expect(renderComponent.props('maxNumber')).toBe(50)

    wrapper.unmount()
  })

  it('blockUsers 参与消息过滤，屏蔽的用户发送的弹幕不被渲染', async () => {
    const wrapper = mount(DanmujiOBS, {
      props: {
        preview: true,
        config: normalizeDanmujiConfig({ blockUsers: ['blocked_user', '10086'], blockKeywords: ['ad_keyword'] }),
      },
    })

    await nextTick()
    const renderComponent = wrapper.findComponent(MessageRender)

    // 1. 被 blockUsers 屏蔽的用户
    await wrapper.vm.testAddMessage({
      type: EventDataTypes.Message,
      uname: 'blocked_user',
      msg: '正常消息',
      uid: 123,
    })

    // 2. 被 blockUsers (UID) 屏蔽的用户
    await wrapper.vm.testAddMessage({
      type: EventDataTypes.Message,
      uname: 'someone',
      msg: '正常消息',
      uid: 10086,
    })

    // 3. 被 blockKeywords 屏蔽的消息
    await wrapper.vm.testAddMessage({
      type: EventDataTypes.Message,
      uname: 'normal_user',
      msg: '这里包含 ad_keyword 的广告',
      uid: 456,
    })

    // 4. 正常消息
    await wrapper.vm.testAddMessage({
      type: EventDataTypes.Message,
      uname: 'normal_user',
      msg: '友好的弹幕内容',
      uid: 789,
    })

    // 检查所有已加入队列/缓冲/显示的消息
    const allMessages = Array.from(renderComponent.vm.iterRecentMessages(10, false))
    const authors = allMessages.map((m: any) => m.authorName)

    expect(authors).not.toContain('blocked_user')
    expect(authors).not.toContain('someone')
    expect(allMessages.some((m: any) => m.content?.includes('ad_keyword'))).toBe(false)
    expect(authors).toContain('normal_user')

    wrapper.vm.clearMessages()
    expect(Array.from(renderComponent.vm.iterRecentMessages(10, false))).toHaveLength(0)

    wrapper.unmount()
  })

  it('B 站黑名单按 OUId 屏蔽，不按用户名当 key', async () => {
    const bannedOuid = GuidUtils.numToGuid(999)
    bannedOuids.add(bannedOuid)
    const wrapper = mount(DanmujiOBS, {
      props: {
        preview: true,
        config: normalizeDanmujiConfig({ showDanmaku: true, maxNumber: 50 }),
      },
    })
    await nextTick()
    const renderComponent = wrapper.findComponent(MessageRender)

    await wrapper.vm.testAddMessage({
      type: EventDataTypes.Message,
      uname: 'banned_user',
      msg: '应被 OUId 屏蔽',
      uid: 999,
      ouid: bannedOuid,
    })
    await wrapper.vm.testAddMessage({
      type: EventDataTypes.Message,
      uname: 'banned_user',
      msg: '同名但未拉黑',
      uid: 1001,
      ouid: GuidUtils.numToGuid(1001),
    })

    const allMessages = Array.from(renderComponent.vm.iterRecentMessages(10, false))
    expect(allMessages.some((m: any) => m.content?.includes('应被 OUId 屏蔽'))).toBe(false)
    expect(allMessages.some((m: any) => m.content?.includes('同名但未拉黑'))).toBe(true)

    bannedOuids.clear()
    wrapper.unmount()
  })

  it('B 站黑名单在缺 ouid 时由 uid 派生', async () => {
    const wrapper = mount(DanmujiOBS, {
      props: {
        preview: true,
        config: normalizeDanmujiConfig({ showDanmaku: true, maxNumber: 50 }),
      },
    })
    await nextTick()
    bannedOuids.add(GuidUtils.numToGuid(888))
    const renderComponent = wrapper.findComponent(MessageRender)

    await wrapper.vm.testAddMessage({
      type: EventDataTypes.Message,
      uname: 'derived',
      msg: '由 uid 派生 OUId',
      uid: 888,
      ouid: '',
    })
    await wrapper.vm.testAddMessage({
      type: EventDataTypes.Message,
      uname: 'ok',
      msg: '正常',
      uid: 1,
      ouid: '',
    })

    const allMessages = Array.from(renderComponent.vm.iterRecentMessages(10, false))
    expect(allMessages.some((m: any) => m.content?.includes('由 uid 派生 OUId'))).toBe(false)
    expect(allMessages.some((m: any) => m.content?.includes('正常'))).toBe(true)

    bannedOuids.clear()
    wrapper.unmount()
  })
})

describe('云端外观与消息生命周期', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.clearAllMocks()
  })

  it('配置预览响应参数与自定义覆盖，切换预设不改写 CSS', async () => {
    setActivePinia(createPinia())
    const config = normalizeDanmujiConfig({ style: { customCss: '#message { color: red !important; }' } })
    const wrapper = mount(DanmujiOBS, { props: { preview: true, config } })
    const render = wrapper.findComponent(MessageRender)
    expect(render.props('customCss')).toBe(buildDanmujiCss(config.style))
    const changed = { ...config, style: { ...config.style, preset: 'bubble' as const, fontSize: 28, opacity: 0.5 } }
    await wrapper.setProps({ config: changed })
    expect(render.props('customCss')).toContain('--danmuji-font-size: 28px')
    expect(render.props('customCss')).toContain('border-radius: 12px')
    expect(render.props('customCss').trim().endsWith(config.style.customCss)).toBe(true)
    wrapper.unmount()
  })

  it('消息反序、礼物置顶阈值和到期清理复用同一消息源', async () => {
    vi.useFakeTimers()
    const appearance = normalizeDanmujiConfig({
      style: { reverse: false, autoHide: 2, pinned: true, pinnedMinPrice: 30 },
    }).style
    const wrapper = mount(MessageRender, { props: { appearance } })
    for (const [id, type, price] of [
      ['text', messageTypes.MESSAGE_TYPE_TEXT, 0],
      ['small', messageTypes.MESSAGE_TYPE_GIFT, 10],
      ['large', messageTypes.MESSAGE_TYPE_GIFT, 50],
    ] as const) {
      wrapper.vm.handleAddMessage({ id, type, price, time: new Date(), content: id })
    }
    expect(wrapper.vm.paidMessages.map((m: any) => m.id)).toEqual(['large'])
    wrapper.vm.messages = [...wrapper.vm.messagesBuffer]
    wrapper.vm.messagesBuffer = []
    expect(wrapper.vm.displayMessages.map((m: any) => m.id)).toEqual(['large', 'small', 'text'])
    await vi.advanceTimersByTimeAsync(3000)
    expect(wrapper.vm.messages).toEqual([])
    expect(wrapper.vm.paidMessages).toEqual([])
    wrapper.unmount()
  })

  it('首次读取配置、五秒同步变更，提交哈希变化时更新样式，卸载停止轮询', async () => {
    vi.useFakeTimers()
    vi.mocked(fetchPublicObsWidget).mockReset()
    vi.mocked(fetchPublicObsWidget).mockResolvedValue({
      module: 'danmuji',
      mode: 'preset',
      config: { style: { fontSize: 25 } },
      customCss: '',
      template: '',
      assets: [],
      commitId: 'first',
    })
    const Host = defineComponent({
      setup: () => ({ config: useDanmujiConfig({ preview: false }) }),
      template: '<div>{{ config.style.fontSize }}</div>',
    })
    const wrapper = mount(Host)
    await vi.advanceTimersByTimeAsync(0)
    expect(wrapper.text()).toBe('25')
    await vi.advanceTimersByTimeAsync(5000)
    expect(fetchPublicObsWidget).toHaveBeenCalledTimes(2)
    vi.mocked(fetchPublicObsWidget).mockResolvedValue({
      module: 'danmuji',
      mode: 'preset',
      config: { style: { fontSize: 32 } },
      customCss: '',
      template: '',
      assets: [],
      commitId: 'second',
    })
    await vi.advanceTimersByTimeAsync(5000)
    expect(wrapper.text()).toBe('32')
    wrapper.unmount()
    await vi.advanceTimersByTimeAsync(10000)
    expect(fetchPublicObsWidget).toHaveBeenCalledTimes(3)
  })
})

it('初次下载失败向 Vue 错误边界报错，下一周期仍重新拉取恢复', async () => {
  vi.useFakeTimers()
  vi.clearAllMocks()
  const errorHandler = vi.fn()
  vi.mocked(fetchPublicObsWidget)
    .mockRejectedValueOnce(new Error('暂时无法下载'))
    .mockResolvedValue({
      module: 'danmuji',
      mode: 'preset',
      config: { style: { fontSize: 36 } },
      customCss: '',
      template: '',
      assets: [],
      commitId: 'unchanged',
    })
  const Host = defineComponent({
    setup: () => ({ config: useDanmujiConfig({ preview: false }) }),
    template: '<div>{{ config.style.fontSize }}</div>',
  })
  const wrapper = mount(Host, { global: { config: { errorHandler } } })
  try {
    await vi.advanceTimersByTimeAsync(0)
    expect(errorHandler).toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(5000)
    expect(fetchPublicObsWidget).toHaveBeenCalledTimes(2)
    expect(wrapper.text()).toBe('36')
  } finally {
    wrapper.unmount()
    vi.useRealTimers()
  }
})

it('30 元礼物在置顶栏保留，源消息撤回后关闭已展开的详情', async () => {
  vi.useFakeTimers()
  const message = {
    id: 'gift-30',
    type: messageTypes.MESSAGE_TYPE_GIFT,
    price: 30,
    addTime: new Date(),
    time: new Date(),
    authorName: '观众',
    giftName: '礼物',
    num: 1,
  }
  const wrapper = mount(Ticker, { props: { messages: [message], minGiftPrice: 30 } })
  try {
    await vi.advanceTimersByTimeAsync(1000)
    const item = wrapper.find('yt-live-chat-ticker-paid-message-item-renderer')
    expect(item.exists()).toBe(true)
    await item.trigger('click')
    expect(wrapper.find('yt-live-chat-paid-message-renderer').exists()).toBe(true)
    await wrapper.setProps({ messages: [] })
    expect(wrapper.find('yt-live-chat-paid-message-renderer').exists()).toBe(false)
  } finally {
    wrapper.unmount()
    vi.useRealTimers()
  }
})


describe('多引擎弹幕姬切换契约', () => {
  it('支持切换 youtube / semantic / laplace 渲染引擎并保留 customCss 末端覆盖优先', async () => {
    setActivePinia(createPinia())
    const config = normalizeDanmujiConfig({
      style: {
        renderMode: 'laplace',
        preset: 'bare-stroke',
        customCss: '@layer custom-css { .event { color: pink; } }',
      },
    })
    const wrapper = mount(DanmujiOBS, { props: { preview: true, config } })
    const render = wrapper.findComponent(MessageRender)
    expect(render.props('customCss')).toContain('@layer template, remote-css, custom-css;')
    expect(render.props('customCss').trim().endsWith(config.style.customCss)).toBe(true)
    expect(wrapper.find('.laplace-chat').exists()).toBe(true)

    await wrapper.setProps({
      config: normalizeDanmujiConfig({
        style: { renderMode: 'semantic', preset: 'bare-stroke' },
      }),
    })
    expect(wrapper.find('.vtsuru-danmuji-root').exists()).toBe(true)
    wrapper.unmount()
  })

  it('MessageRender 在 semantic 与 laplace 模式下渲染对应 DOM 节点', async () => {
    const sampleMsg = {
      id: 'tx-1',
      type: messageTypes.MESSAGE_TYPE_TEXT,
      time: new Date(),
      authorName: '测试观众',
      authorType: 0,
      privilegeType: 3,
      medalName: '小牌子',
      medalLevel: 21,
      contentParts: [{ type: messageTypes.CONTENT_TYPE_TEXT, text: '晚上好' }],
      repeated: 1,
    }
    const wrapper = mount(MessageRender, {
      props: {
        appearance: normalizeDanmujiConfig({ style: { renderMode: 'laplace' } }).style,
      },
    })
    wrapper.vm.messages = [sampleMsg]
    await nextTick()
    const laplaceEl = wrapper.find('.event.event--message[data-type="chat"]')
    expect(laplaceEl.exists()).toBe(true)
    expect(laplaceEl.find('.event-username').text()).toBe('测试观众')
    expect(laplaceEl.find('.fans-medal-name').text()).toBe('小牌子')

    await wrapper.setProps({
      appearance: normalizeDanmujiConfig({ style: { renderMode: 'semantic', preset: 'bare-stroke' } }).style,
    })
    await nextTick()
    expect(wrapper.find('.vtsuru-danmuji-root[data-preset="bare-stroke"] .vd-item-text').exists()).toBe(true)
    wrapper.unmount()
  })

  it('onAddText 将官方表情与文本表情正确写入 contentParts 并渲染图片', async () => {
    setActivePinia(createPinia())
    const wrapper = mount(DanmujiOBS, {
      props: {
        preview: true,
        config: normalizeDanmujiConfig({
          showDanmaku: true,
          emoticons: [{ keyword: '[赞]', url: 'https://example.com/zan.png' }],
          style: { renderMode: 'semantic' },
        }),
      },
    })
    await nextTick()
    const render = wrapper.findComponent(MessageRender)

    // 官方表情 (event.emoji)
    await wrapper.vm.testAddMessage({
      type: EventDataTypes.Message,
      uname: '观众A',
      msg: '贴纸',
      uid: 101,
      emoji: 'https://example.com/sticker.png',
    })

    // 文本表情 (emoticons trie) — 在 jsdom 下触发 img.onerror 以立即结束尺寸探测
    const origCreateElement = document.createElement.bind(document)
    const createSpy = vi.spyOn(document, 'createElement').mockImplementation((tagName: string, options?: any) => {
      const el = origCreateElement(tagName, options)
      if (tagName.toLowerCase() === 'img') {
        queueMicrotask(() => el.onerror?.(new Event('error')))
      }
      return el
    })
    try {
      await wrapper.vm.testAddMessage({
        type: EventDataTypes.Message,
        uname: '观众B',
        msg: '太强了[赞]',
        uid: 102,
      })
    } finally {
      createSpy.mockRestore()
    }

    const recent = Array.from(render.vm.iterRecentMessages(10, false)) as any[]
    const emojiMsg = recent.find((m) => m.authorName === '观众A')
    const textEmoticonMsg = recent.find((m) => m.authorName === '观众B')

    expect(emojiMsg.contentParts).toEqual([
      expect.objectContaining({
        type: messageTypes.CONTENT_TYPE_IMAGE,
        text: '贴纸',
        url: 'https://example.com/sticker.png@256w_256h_1e_1c',
      }),
    ])
    expect(textEmoticonMsg.contentParts).toEqual([
      { type: messageTypes.CONTENT_TYPE_TEXT, text: '太强了' },
      expect.objectContaining({
        type: messageTypes.CONTENT_TYPE_IMAGE,
        text: '[赞]',
        url: 'https://example.com/zan.png',
      }),
    ])

    render.vm.messages = [emojiMsg, textEmoticonMsg]
    await nextTick()
    const imgs = wrapper.findAll('.vd-message img')
    expect(imgs.map((i) => i.attributes('src'))).toEqual([
      'https://example.com/sticker.png@256w_256h_1e_1c',
      'https://example.com/zan.png',
    ])
    wrapper.unmount()
  })

  it('mergeSimilarText 遇到礼物或上舰消息时不抛 TypeError', () => {
    const wrapper = mount(MessageRender)
    wrapper.vm.messages = [
      { id: 'gift-1', type: messageTypes.MESSAGE_TYPE_GIFT, giftName: '小心心', price: 0.1, num: 1, time: new Date() },
      { id: 'member-1', type: messageTypes.MESSAGE_TYPE_MEMBER, title: '新舰长', time: new Date() },
    ]
    expect(() => wrapper.vm.mergeSimilarText('你好')).not.toThrow()
    expect(wrapper.vm.mergeSimilarText('你好')).toBe(false)
    wrapper.unmount()
  })

  it('handleAddMessage 将舰长消息纳入 paidMessages 置顶列表', () => {
    const wrapper = mount(MessageRender)
    wrapper.vm.handleAddMessage({
      id: 'member-1',
      type: messageTypes.MESSAGE_TYPE_MEMBER,
      authorName: '新舰长观众',
      title: '新舰长',
      time: new Date(),
    })
    expect(wrapper.vm.paidMessages.map((m: any) => m.id)).toEqual(['member-1'])
    wrapper.unmount()
  })

  it('preview 模式使用 @scope 隔离注入样式且卸载后彻底移除', () => {
    const wrapper = mount(MessageRender, {
      props: {
        preview: true,
        customCss: '@layer template, remote-css, custom-css;\nbody { background: red; }',
      },
    })
    const scopeId = wrapper.find('yt-live-chat-renderer').attributes('data-danmuji-scope')
    expect(scopeId).toBeTruthy()
    const styleEl = document.head.querySelector(`style[data-danmuji-preview="${scopeId}"]`)
    expect(styleEl).not.toBeNull()
    expect(styleEl?.textContent).toContain(`@scope ([data-danmuji-scope="${scopeId}"])`)
    expect(styleEl?.textContent).toContain('@layer template, remote-css, custom-css;')

    wrapper.unmount()
    expect(document.head.querySelector(`style[data-danmuji-preview="${scopeId}"]`)).toBeNull()
  })
})
