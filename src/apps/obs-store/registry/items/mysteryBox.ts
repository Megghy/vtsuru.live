import { PackageOpen } from 'lucide-vue-next'

import type { ObsComponentDefinition } from '../types'

export const mysteryBoxComponent: ObsComponentDefinition = {
  id: 'mystery-box',
  liveEvents: ['gift', 'danmaku'],
  name: '盲盒拆盒与盈亏统计',
  shortDescription: '盲盒实时盈亏记账、弹幕自助查战绩、高价大爆高亮、云端日/周/月/年多周期拉取与误清撤销',
  description:
    '直播间盲盒盈亏记账组件。自动识别盲盒礼物并核算投入成本、开出价值与净盈亏，支持观众发弹幕自助查询个人战绩浮卡、高价大爆庆祝横幅、定时欧皇/非酋播报、从云端拉取今日/本周/本月/今年多周期汇总以及误清空一键撤销。',
  category: 'interactive',
  status: 'ready',
  tags: ['盲盒统计', '盈亏追踪', '欧皇榜', '弹幕查询', '多周期汇总', '误清撤销'],
  icon: PackageOpen,
  obsPath: '/obs-store/mystery-box',
  requiresAccount: true,
  managePath: '/manage/obs-store?component=mystery-box',
  defaultResolution: { width: 380, height: 360, label: '标准完整 (380×360 px)' },
  supportedResolutions: [
    { width: 380, height: 360, label: '标准完整 (380×360 px)' },
    { width: 440, height: 400, label: '宽幅明细 (440×400 px)' },
    { width: 360, height: 180, label: '紧凑账单 (360×180 px)' },
  ],
  features: [
    '自动监听盲盒礼物并实时更新欧皇榜、非酋榜与各礼物出货统计',
    '支持观众发送弹幕关键词自助弹出个人盈亏与排名卡片，内置防刷屏冷却',
    '支持从后端云端一键拉取本场/今日/本周/本月/今年盲盒汇总数据',
    '支持高价大爆金色庆祝、定时欧皇/非酋播报及误清空本地快照撤销恢复',
  ],
  version: '2.0.0',
  manageComponent: async () => import('@/apps/obs-store/components/mystery-box/MysteryBoxViewer.vue'),
}
