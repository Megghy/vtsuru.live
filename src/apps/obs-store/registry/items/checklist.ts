import { ListChecks } from 'lucide-vue-next'

import type { ObsComponentDefinition } from '../types'

export const checklistComponent: ObsComponentDefinition = {
  id: 'checklist',
  name: '直播话题与待办清单',
  shortDescription: '实时展示今日直播流程、杂谈话题或游戏挑战清单，支持状态高亮与进度同步',
  description:
    '实时待办与话题清单组件。支持在控制台快速增删排序、切换待进行/进行中/已完成三态及推进下一项，内置杂谈、歌回、游戏挑战预设模板，状态实时同步至 OBS 画面。',
  category: 'utility',
  status: 'ready',
  tags: ['待办清单', '直播话题', '歌回流程', '进度条', '实时同步'],
  icon: ListChecks,
  obsPath: '/obs-store/checklist',
  requiresAccount: true,
  managePath: '/manage/obs-store?component=checklist',
  defaultResolution: { width: 360, height: 380, label: '标准清单 (360×380 px)' },
  supportedResolutions: [
    { width: 360, height: 380, label: '标准尺寸 (360×380 px)' },
    { width: 420, height: 480, label: '多条目展开 (420×480 px)' },
    { width: 320, height: 260, label: '紧凑尺寸 (320×260 px)' },
  ],
  features: [
    '支持待进行、进行中、已完成三态切换与当前项高亮',
    '支持回车快捷添加、上下排序、推进下一项与一键重置',
    '内置杂谈话题、歌回流程、游戏挑战 3 套预设模板',
    '支持隐藏已完成项、限制最大可见条数与 4 套视觉主题自定义',
  ],
  version: '1.0.0',
  manageComponent: async () => import('@/apps/obs-store/components/checklist/ChecklistViewer.vue'),
}
