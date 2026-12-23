import { Music2 } from 'lucide-vue-next'

import type { ObsComponentDefinition } from '../types'

export const songPickerComponent: ObsComponentDefinition = {
  id: 'song-picker',
  name: '曲库展示与盲抽翻牌',
  shortDescription: '直连站内歌单，支持语种与标签筛选滚屏展示及盲抽翻牌揭晓',
  description:
    '曲库滚屏与盲抽翻牌组件。直接读取站内公开歌单，支持按语种与标签筛选候选池，在歌单滚动与盲抽翻牌两种模式间切换；控制端先锁定结果并同步广播，OBS 端展示滚动减速与翻牌揭晓动效，并自动避免短期重复抽中。',
  category: 'interactive',
  status: 'ready',
  tags: ['歌单', '盲抽翻牌', '歌回互动', '曲库展示', '实时同步'],
  icon: Music2,
  obsPath: '/obs-store/song-picker',
  requiresAccount: true,
  managePath: '/manage/obs-store?component=song-picker',
  defaultResolution: { width: 420, height: 340, label: '标准曲库/翻牌 (420×340 px)' },
  supportedResolutions: [
    { width: 420, height: 340, label: '标准尺寸 (420×340 px)' },
    { width: 480, height: 420, label: '大画幅展示 (480×420 px)' },
    { width: 360, height: 280, label: '紧凑尺寸 (360×280 px)' },
  ],
  features: [
    '自动读取站内公开歌单，支持跳过已禁用歌曲与内置示例歌单预览',
    '支持按语种与自定义标签快速筛选滚动或盲抽候选池',
    '盲抽模式支持减速滚槽与翻牌揭晓动效，内置短期防重复记忆',
    '支持自定义滚屏速度、4 套视觉主题、强调色与字体',
  ],
  version: '1.0.0',
  manageComponent: async () => import('@/apps/obs-store/components/song-picker/SongPickerViewer.vue'),
}
