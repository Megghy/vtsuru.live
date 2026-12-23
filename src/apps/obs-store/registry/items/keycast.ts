import { Grid3x3 as KeypadOutline } from 'lucide-vue-next'

import type { ObsComponentDefinition } from '../types'

export const keycastComponent: ObsComponentDefinition = {
  id: 'keycast',
  name: '键鼠映射与按键投屏',
  shortDescription:
    '透明背景键盘与鼠标同步高亮（支持 WASD、MOBA、60%、TKL 布局与热力染色），并保留按键弹幕流模式',
  description:
    '用于游戏操作展示与打字演示的键鼠可视化组件。支持透明背景实时展示多套键盘布局与联动鼠标，包含按键余晖、点击波纹、高频热力染色、KPS/APM 统计、滚轮与侧键高亮及鼠标移动光轨，同时保留按键弹幕流模式。仅捕获浏览器窗口焦点内的输入。',
  category: 'input',
  status: 'ready',
  tags: ['键鼠映射', '键盘', '鼠标', '热力图', 'KPS', '按键投屏'],
  icon: KeypadOutline,
  obsPath: '/obs-store/keycast',
  requiresAccount: true,
  managePath: '/manage/obs-store?component=keycast',
  defaultResolution: { width: 460, height: 280, label: 'WASD / MOBA 键鼠映射 (460×280 px)' },
  supportedResolutions: [
    { width: 460, height: 280, label: 'WASD / MOBA 键鼠映射 (460×280 px)' },
    { width: 780, height: 280, label: '60% 机械键盘 + 鼠标 (780×280 px)' },
    { width: 940, height: 320, label: '80% TKL 标准键盘 + 鼠标 (940×320 px)' },
    { width: 500, height: 200, label: '按键弹幕流横条 (500×200 px)' },
  ],
  features: [
    '仅捕获当前浏览器窗口焦点内的键盘与鼠标输入',
    '提供 WASD、MOBA、60%、80% TKL 四套键盘布局与联动鼠标（含侧键、滚轮与光轨）',
    '支持按键松开余晖渐消、点击扩散波纹、高频热力染色与单键敲击计数',
    '内置实时 KPS 与 APM 统计，支持整体不透明度与 5 套主题切换',
    '保留组合按键弹幕流模式，支持画布点按测试与模拟预览',
  ],
  version: '2.0.0',
  manageComponent: async () => import('@/apps/obs-store/components/keycast/KeycastViewer.vue'),
}
