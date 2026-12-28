import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import ObsWidgetWorkbench from '../components/store/ObsWidgetWorkbench.vue'
import ObsChannelSwitcher from '../components/store/ObsChannelSwitcher.vue'
import { useLiveTracking } from '../sync/useLiveTracking'

import ObsComponentWorkbench from '../components/store/ObsComponentWorkbench.vue'
import { getObsComponentById } from '../registry'

const DummyIcon = defineComponent({
  render() {
    return h('svg', { class: 'dummy-icon' })
  },
})

describe('ObsComponentWorkbench', () => {
  it('嵌套工作台只保留一组频道、预览与复制操作', async () => {
    const widget = defineComponent(() => () => h(ObsWidgetWorkbench, {
      componentId: 'checklist', title: '清单', channelId: 'default', obsPath: '/obs-store/checklist', recommendedSize: '400 × 300',
    }))
    const wrapper = mount(ObsComponentWorkbench, {
      props: { component: { ...getObsComponentById('checklist')!, manageComponent: async () => ({ __esModule: true, default: widget }) } },
      global: { stubs: { Spin: { template: '<slot />' }, SimpleTooltip: { template: '<slot />' } } },
    })
    await flushPromises()
    expect(wrapper.findComponent(ObsWidgetWorkbench).exists()).toBe(true)
    expect(wrapper.findAllComponents(ObsChannelSwitcher)).toHaveLength(1)
    expect(wrapper.text().match(/复制 OBS/g)).toHaveLength(1)
    expect(wrapper.text().match(/预览画面/g)).toHaveLength(1)
    expect(wrapper.find('[aria-label="直播事件联动测试"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('盲盒显示礼物与弹幕查询模拟按钮', () => {
    const wrapper = mount(ObsComponentWorkbench, {
      props: { component: { ...getObsComponentById('mystery-box')!, manageComponent: undefined }, guestPreview: true },
      global: { stubs: { SimpleTooltip: { template: '<slot />' } } },
    })
    const buttons = wrapper.get('[aria-label="直播事件联动测试"]').findAll('button')
    expect(buttons.map(button => button.text())).toEqual(['模拟礼物 (¥10)', '模拟弹幕'])
    wrapper.unmount()
  })

  it('自动追踪跨挂载恢复并按组件和频道隔离', async () => {
    const channel = ref('first')
    const probe = defineComponent({
      setup() {
        const enabled = useLiveTracking('goal', channel)
        const other = useLiveTracking('gift-board', channel)
        return () => h('button', { onClick: () => { enabled.value = !enabled.value } }, `${enabled.value}/${other.value}`)
      },
    })
    const wrapper = mount(probe)
    await flushPromises()
    expect(wrapper.text()).toBe('false/false')
    await wrapper.trigger('click')
    await flushPromises()
    wrapper.unmount()
    const restored = mount(probe)
    await vi.waitFor(() => expect(restored.text()).toBe('true/false'))
    channel.value = 'second'
    await vi.waitFor(() => expect(restored.text()).toBe('false/false'))
    restored.unmount()
  })

  it('正确渲染组件标题、状态、分类与返回按钮', async () => {
    const clock = getObsComponentById('clock')!
    expect(clock).toBeDefined()

    const wrapper = mount(ObsComponentWorkbench, {
      props: {
        component: clock,
      },
      global: {
        stubs: {
          Spin: { template: '<div><slot /></div>' },
          TooltipProvider: { template: '<div><slot /></div>' },
          Tooltip: { template: '<div><slot /></div>' },
          TooltipTrigger: { template: '<div><slot /></div>' },
          TooltipContent: { template: '<div><slot /></div>' },
        },
      },
    })

    // 标题渲染
    expect(wrapper.text()).toContain(clock.name)
    // 状态
    expect(wrapper.text()).toContain('已就绪')
    // 返回按钮
    const backBtn = wrapper.find('button')
    expect(backBtn.text()).toContain('返回组件库')

    // 触发点击返回
    await backBtn.trigger('click')
    expect(wrapper.emitted('back')).toBeTruthy()
    expect(wrapper.emitted('back')!.length).toBe(1)

    wrapper.unmount()
  })

  it('规划中组件能够展示占位提示', () => {
    const plannedComponent = {
      id: 'test-planned',
      name: '测试规划中挂件',
      shortDescription: '测试说明',
      description: '详细测试说明',
      category: 'widget' as const,
      status: 'planned' as const,
      tags: ['测试'],
      icon: DummyIcon,
      features: ['特性 1'],
    }

    const wrapper = mount(ObsComponentWorkbench, {
      props: {
        component: plannedComponent,
      },
      global: {
        stubs: {
          Spin: { template: '<div><slot /></div>' },
          TooltipProvider: { template: '<div><slot /></div>' },
          Tooltip: { template: '<div><slot /></div>' },
          TooltipTrigger: { template: '<div><slot /></div>' },
          TooltipContent: { template: '<div><slot /></div>' },
        },
      },
    })

    expect(wrapper.text()).toContain('该组件规划中，暂未开放配置台')
    expect(wrapper.text()).toContain('规划中')
    wrapper.unmount()
  })
})
