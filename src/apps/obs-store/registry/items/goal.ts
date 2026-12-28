import { Target } from 'lucide-vue-next'

import type { ObsComponentDefinition } from '../types'

export const goalComponent: ObsComponentDefinition = {
  id: 'goal',
  liveEvents: ['gift', 'sc', 'guard', 'follow', 'like'],
  name: '目标进度与规则化加班机',
  shortDescription: '舰长、营收与单品礼物目标进度条，结合规则化加减时、暴击翻倍与超时正计时耐久加班机',
  description:
    '直播间目标进度条与规则化 Subathon 加班机组件。支持舰长数、营收金额、单品礼物、粉丝与点赞多维度追踪；耐久模式支持礼物/SC/上舰自定义加减时规则表、概率暴击倍率、归零音效提醒与超时正计时，兼容 7 套视觉主题与浅底适配。',
  category: 'widget',
  status: 'ready',
  tags: ['目标进度条', '加班机', '加减时', '暴击', 'Subathon', '里程碑'],
  icon: Target,
  obsPath: '/obs-store/goal',
  requiresAccount: true,
  managePath: '/manage/obs-store?component=goal',
  defaultResolution: { width: 460, height: 170, label: '标准横条 (460×170 px)' },
  supportedResolutions: [
    { width: 460, height: 170, label: '标准尺寸 (460×170 px)' },
    { width: 560, height: 190, label: '宽幅醒目 (560×190 px)' },
    { width: 360, height: 135, label: '紧凑尺寸 (360×135 px)' },
  ],
  features: [
    '支持礼物、SC、上舰自定义加减时规则表，可配置指定礼物减时与按数量翻倍',
    '内置暴击倍率机制、倒计时归零提示音以及归零后自动切换超时正计时',
    '支持舰长数、营收金额、单品礼物数量、粉丝与点赞 6 种目标追踪维度与里程碑预告',
    '提供 7 套跨组件统一视觉主题与浅色背景高对比适配',
  ],
  version: '2.0.0',
  manageComponent: async () => import('@/apps/obs-store/components/goal/GoalViewer.vue'),
}
