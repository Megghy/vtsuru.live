import { Gift } from 'lucide-vue-next'

import type { ObsComponentDefinition } from '../types'

export const pointShowcaseComponent: ObsComponentDefinition = {
  id: 'point-showcase',
  name: '积分商城与签到榜',
  shortDescription: '直连积分商城可兑换商品轮播与弹幕签到排行榜，底部附带签到提示',
  description:
    '将直播间积分商城与弹幕签到排行榜接入 OBS 画面。支持商品轮播卡片（封面、折扣价、库存与限购标签）、签到连签或积分排行榜，以及商品与榜单按秒数自动交替轮播。',
  category: 'interactive',
  status: 'ready',
  tags: ['积分商城', '签到榜', '轮播展示', '弹幕互动', '自动同步'],
  icon: Gift,
  obsPath: '/obs-store/point-showcase',
  requiresAccount: true,
  managePath: '/manage/obs-store?component=point-showcase',
  defaultResolution: { width: 380, height: 320, label: '标准卡片 (380×320 px)' },
  supportedResolutions: [
    { width: 380, height: 320, label: '标准卡片 (380×320 px)' },
    { width: 440, height: 360, label: '宽幅展示 (440×360 px)' },
    { width: 320, height: 280, label: '紧凑角落 (320×280 px)' },
  ],
  features: [
    '直接拉取公开积分商品与签到排行数据，OBS 端定时刷新，无需保持管理页打开',
    '支持仅商品轮播、仅签到排行榜、商品与榜单自动交替轮播三种模式',
    '展示商品封面、限时折扣原价对比、库存/限兑标签及底部签到提示语',
    '提供悬浮卡片、极简透明、赛博霓虹、玻璃拟态 4 套视觉主题与自定义配色字体',
  ],
  version: '1.0.0',
  manageComponent: async () => import('@/apps/obs-store/components/point-showcase/PointShowcaseViewer.vue'),
}
