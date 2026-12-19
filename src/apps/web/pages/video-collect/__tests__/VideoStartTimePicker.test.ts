import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import VideoStartTimePicker from '@/apps/web/pages/video-collect/VideoStartTimePicker.vue'
import { parseVideoStartTimeInput } from '@/shared/utils/videoCollect'

describe('parseVideoStartTimeInput', () => {
  it('解析空字符串、纯秒数、MM:SS、HH:MM:SS 与中文时间格式', () => {
    expect(parseVideoStartTimeInput('')).toBe(0)
    expect(parseVideoStartTimeInput('   ')).toBe(0)
    expect(parseVideoStartTimeInput('95')).toBe(95)
    expect(parseVideoStartTimeInput('95.8')).toBe(95)
    expect(parseVideoStartTimeInput('01:35')).toBe(95)
    expect(parseVideoStartTimeInput('1：05')).toBe(65)
    expect(parseVideoStartTimeInput('1:02:03')).toBe(3723)
    expect(parseVideoStartTimeInput('2分15秒')).toBe(135)
    expect(parseVideoStartTimeInput('1小时2分3秒')).toBe(3723)
    expect(parseVideoStartTimeInput('45秒')).toBe(45)
  })

  it('拒绝非法格式与越界值', () => {
    expect(parseVideoStartTimeInput('abc')).toBeNull()
    expect(parseVideoStartTimeInput('1:75')).toBeNull()
    expect(parseVideoStartTimeInput('1:60:00')).toBeNull()
    expect(parseVideoStartTimeInput('-10')).toBeNull()
    expect(parseVideoStartTimeInput('90000')).toBeNull()
  })
})

describe('VideoStartTimePicker.vue', () => {
  it('默认收起不展示时间轴面板，点击后展开', async () => {
    const wrapper = mount(VideoStartTimePicker, {
      props: {
        duration: 240,
      },
    })

    const toggleBtn = wrapper.find('button[aria-expanded]')
    expect(toggleBtn.attributes('aria-expanded')).toBe('false')
    expect(wrapper.find('[aria-label="指定开始时间进度条"]').exists()).toBe(false)

    await toggleBtn.trigger('click')
    expect(toggleBtn.attributes('aria-expanded')).toBe('true')
    expect(wrapper.find('[aria-label="指定开始时间进度条"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('04:00')
  })

  it('未解析视频时长时隐藏拖动条并允许手动输入时间', async () => {
    const wrapper = mount(VideoStartTimePicker, {
      props: {
        open: true,
        duration: 0,
      },
    })

    expect(wrapper.find('[aria-label="指定开始时间进度条"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('解析视频链接后可拖动时间轴定位')

    const input = wrapper.find('input[aria-label="精确开始时间"]')
    await input.setValue('01:30')

    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([90])
    expect(wrapper.emitted('touch')).toBeTruthy()
    expect(wrapper.emitted('inputError')?.at(-1)).toBeUndefined()
  })

  it('支持 -5s / +5s 步进微调与一键清空', async () => {
    const wrapper = mount(VideoStartTimePicker, {
      props: {
        open: true,
        modelValue: 30,
        duration: 180,
      },
    })

    const buttons = wrapper.findAll('button')
    const plusBtn = buttons.find((b) => b.text().trim() === '+5s')
    const minusBtn = buttons.find((b) => b.text().trim() === '-5s')
    const resetBtn = buttons.find((b) => b.text().includes('从头播放'))

    expect(plusBtn).toBeDefined()
    expect(minusBtn).toBeDefined()
    expect(resetBtn).toBeDefined()

    await plusBtn!.trigger('click')
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([35])

    await minusBtn!.trigger('click')
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([25])

    await resetBtn!.trigger('click')
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([undefined])
  })

  it('收起状态下已设置时间会显示徽章并可一键清空', async () => {
    const wrapper = mount(VideoStartTimePicker, {
      props: {
        open: false,
        modelValue: 95,
        duration: 300,
      },
    })

    expect(wrapper.text()).toContain('01:35')
    const clearBtn = wrapper.find('button[aria-label="清空开始时间"]')
    expect(clearBtn.exists()).toBe(true)

    await clearBtn.trigger('click')
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([undefined])
    expect(wrapper.emitted('touch')).toBeTruthy()
  })

  it('非法格式输入上报错误并展示提示，外部 error 变化时自动展开', async () => {
    const wrapper = mount(VideoStartTimePicker, {
      props: {
        open: false,
        duration: 120,
      },
    })

    await wrapper.setProps({ error: '起始时间须小于视频总时长（02:00）' })
    expect(wrapper.emitted('update:open')?.at(-1)).toEqual([true])

    await wrapper.setProps({ open: true, error: null })
    const input = wrapper.find('input[aria-label="精确开始时间"]')
    await input.setValue('1:99')
    expect(wrapper.emitted('inputError')?.at(-1)).toEqual(['时间格式无效，示例：01:30 或 90'])
    expect(wrapper.text()).toContain('时间格式无效')
  })
})
