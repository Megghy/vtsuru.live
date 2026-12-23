import { CirclePlus as AddCircleOutline } from 'lucide-vue-next'

import type { ObsComponentDefinition } from '../types'

export const counterComponent: ObsComponentDefinition = {
  id: 'counter',
  name: '直播挑战计数器',
  shortDescription: '记录游戏死亡数、胜负场次与挑战重试次数，网页端调整后实时同步至 OBS 画面',
  description:
    '轻量计数与目标进度组件。支持记录死亡次数、胜负场次、挑战重试数与目标进度，通过云端频道实时同步至 OBS 画面，场景切换或刷新不丢失，支持 4 套视觉主题与自定义颜色。',
  category: 'utility',
  status: 'ready',
  tags: ['计数器', '受苦计数', '目标进度', '实时同步', '云端同步'],
  icon: AddCircleOutline,
  obsPath: '/obs-store/counter',
  requiresAccount: true,
  managePath: '/manage/obs-store?component=counter',
  defaultResolution: { width: 360, height: 140, label: '标准尺寸 (360×140 px)' },
  supportedResolutions: [
    { width: 360, height: 140, label: '标准尺寸 (360×140 px)' },
    { width: 480, height: 180, label: '大字号 (480×180 px)' },
    { width: 280, height: 100, label: '紧凑迷你 (280×100 px)' },
  ],
  features: [
    '通过云端频道实时同步至 OBS，网页端调整后画面即时更新，场景切换或刷新不丢失',
    '支持悬浮卡片、极简透明、赛博霓虹、玻璃拟态 4 套主题',
    '支持 +1 / +5 / -1 快捷加减与数字跳动动效',
    '支持目标数值设定与进度条百分比展示',
  ],
  version: '1.0.0',
  manageComponent: async () => import('@/apps/obs-store/components/counter/CounterViewer.vue'),
}
