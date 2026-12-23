import {
  Gamepad2 as GameControllerOutline,
  Layers as LayersOutline,
  LayoutGrid as Apps24Regular,
  Sparkles as SparklesOutline,
  Wrench as ConstructOutline,
} from 'lucide-vue-next'

import type { ObsCategory, ObsCategoryMeta } from './types'

export const OBS_CATEGORIES: ObsCategoryMeta[] = [
  {
    id: 'all',
    name: '全部组件',
    description: '查看所有独立 OBS 浏览器源组件',
    icon: Apps24Regular,
  },
  {
    id: 'input',
    name: '外设输入',
    description: '手柄、按键、鼠标等物理设备输入捕获与高帧率投屏',
    icon: GameControllerOutline,
  },
  {
    id: 'widget',
    name: '画面挂件',
    description: '时钟、目标进度、日程表等画面挂件',
    icon: LayersOutline,
  },
  {
    id: 'utility',
    name: '实用辅助',
    description: '计数器、待办清单等辅助直播流程的工具',
    icon: ConstructOutline,
  },
  {
    id: 'interactive',
    name: '本地互动',
    description: '大转盘、盲盒、播报弹窗等互动挂件',
    icon: SparklesOutline,
  },
]

export function getCategoryMeta(categoryId: ObsCategory): ObsCategoryMeta | undefined {
  return OBS_CATEGORIES.find((c) => c.id === categoryId)
}
