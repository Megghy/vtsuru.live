import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'

import QuestionDisplayCard from '@/domains/obs-widgets/components/QuestionDisplayCard.vue'
import { createMockQuestion, createMockQuestionDisplaySetting, createMockUploadFile } from '@/test/testUtils'

describe('QuestionDisplayCard.vue', () => {
  it('正确渲染提问正文、提问者昵称与品牌标识', () => {
    const question = createMockQuestion({
      question: { message: '你好！请问今晚播什么？' },
      sender: { id: 10, name: '热心观众小明', isBiliAuthed: false },
    })
    const setting = createMockQuestionDisplaySetting({
      showUserName: true,
      showBrand: true,
    })

    const wrapper = mount(QuestionDisplayCard, {
      props: {
        question,
        setting,
      },
    })

    expect(wrapper.text()).toContain('你好！请问今晚播什么？')
    expect(wrapper.text()).toContain('热心观众小明')
    expect(wrapper.text()).toContain('vtsuru.live')
  })

  it('无提问或 status 为 empty 时展示空状态指示器', () => {
    const setting = createMockQuestionDisplaySetting()
    const wrapper = mount(QuestionDisplayCard, {
      props: {
        question: undefined,
        setting,
        status: 'empty',
      },
    })

    expect(wrapper.find('.question-display-empty').exists()).toBe(true)
    expect(wrapper.find('.question-display-text').exists()).toBe(false)
  })

  it('关闭 showUserName 时不显示昵称栏', () => {
    const question = createMockQuestion({
      sender: { id: 10, name: '热心观众小明', isBiliAuthed: false },
    })
    const setting = createMockQuestionDisplaySetting({
      showUserName: false,
    })

    const wrapper = mount(QuestionDisplayCard, {
      props: {
        question,
        setting,
      },
    })

    expect(wrapper.find('.question-display-user-name').exists()).toBe(false)
  })

  it('渲染图片并在图片失败时触发隐藏容错', async () => {
    const question = createMockQuestion({
      questionImages: [
        createMockUploadFile({ id: 1, path: 'https://example.com/img1.png' }),
        createMockUploadFile({ id: 2, path: 'https://example.com/img2.png' }),
      ],
    })
    const setting = createMockQuestionDisplaySetting({
      showImage: true,
    })

    const wrapper = mount(QuestionDisplayCard, {
      props: {
        question,
        setting,
      },
    })

    const images = wrapper.findAll('.question-display-image')
    expect(images.length).toBe(2)

    // 模拟第一张图片加载失败
    await images[0].trigger('error')

    // 失败后仅保留第二张
    expect(wrapper.findAll('.question-display-image').length).toBe(1)
  })

  it('按需控制滚动条类名切换', async () => {
    const question = createMockQuestion()
    const setting = createMockQuestionDisplaySetting()

    const wrapper = mount(QuestionDisplayCard, {
      props: { question, setting },
    })

    const content = wrapper.find('.question-display-content')
    expect(content.classes()).toContain('no-scrollbar')
    expect(content.classes()).not.toContain('scrollbar-thin')

    await wrapper.setProps({ showScrollbar: true })
    expect(content.classes()).toContain('scrollbar-thin')
    expect(content.classes()).not.toContain('no-scrollbar')
  })

  it('同步滚动进度时调用平滑滚动', () => {
    const question = createMockQuestion()
    const setting = createMockQuestionDisplaySetting()

    const wrapper = mount(QuestionDisplayCard, {
      props: { question, setting },
    })

    const contentEl = wrapper.find('.question-display-content').element as HTMLElement
    Object.defineProperty(contentEl, 'scrollHeight', { value: 1000, configurable: true })
    Object.defineProperty(contentEl, 'clientHeight', { value: 400, configurable: true })
    const scrollToSpy = vi.fn()
    contentEl.scrollTo = scrollToSpy

    ;(wrapper.vm as unknown as { setScrollProgress: (p: number) => void }).setScrollProgress(0.5)

    expect(scrollToSpy).toHaveBeenCalledWith({
      top: 300,
      behavior: 'smooth',
    })
  })

  it('支持纯语音提问展示并透传语音播控点击事件', async () => {
    const question = createMockQuestion({
      question: { message: '' },
      questionVoice: createMockUploadFile({ id: 9, path: 'https://example.com/voice.m4a', name: 'voice.m4a' }),
      questionVoiceDurationSeconds: 28,
    })
    const setting = createMockQuestionDisplaySetting()

    const wrapper = mount(QuestionDisplayCard, {
      props: {
        question,
        setting,
        interactiveVoice: true,
        playingVoiceRole: 'question',
        playingVoiceProgress: 0.4,
      },
    })

    expect(wrapper.find('.question-display-text').exists()).toBe(false)
    const voiceCard = wrapper.find('.question-display-voice')
    expect(voiceCard.exists()).toBe(true)
    expect(voiceCard.classes()).toContain('is-playing')
    expect(voiceCard.text()).toContain('0:28')

    await voiceCard.trigger('click')
    expect(wrapper.emitted('voiceToggle')).toEqual([['question']])
  })
})
