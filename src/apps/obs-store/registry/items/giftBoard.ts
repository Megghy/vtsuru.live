import { Trophy } from 'lucide-vue-next'

import type { ObsComponentDefinition } from '../types'

export const giftBoardComponent: ObsComponentDefinition = {
  id: 'gift-board',
  liveEvents: ['gift', 'sc', 'guard'],
  name: '本场感谢榜与舰长墙',
  shortDescription: '投喂排行、实时感谢流、舰长墙与极简单行连击条，支持高并发连击升档与浅底适配',
  description:
    '直播间投喂感谢与大航海展示看板。支持本场付费排行（榜首皇冠高亮与金银铜徽章）、实时礼物/SC/上舰高并发连击合并升档感谢流、本场新舰长墙、定时轮播以及低遮挡极简单行展示条（420×64 px），兼容 7 套主题与浅色背景适配。',
  category: 'widget',
  status: 'ready',
  tags: ['感谢榜', '舰长墙', '极简单行条', '连击升档', '投喂排行', '实时同步'],
  icon: Trophy,
  obsPath: '/obs-store/gift-board',
  requiresAccount: true,
  managePath: '/manage/obs-store?component=gift-board',
  defaultResolution: { width: 360, height: 440, label: '标准竖版榜单 (360×440 px)' },
  supportedResolutions: [
    { width: 360, height: 440, label: '标准竖版 (360×440 px)' },
    { width: 420, height: 64, label: '极简单行条 (420×64 px)' },
    { width: 420, height: 520, label: '大号榜单 (420×520 px)' },
    { width: 300, height: 380, label: '紧凑侧栏 (300×380 px)' },
  ],
  features: [
    '支持投喂排行、实时感谢流、舰长墙、定时轮播与极简单行连击条 5 种形态',
    '同观众同礼物高并发投喂自动合并数量并触发连击升档特效标签',
    '榜首皇冠置顶高亮，第 2/3 名显示银铜徽章，区分总督、提督、舰长等级色标',
    '兼容 7 套跨组件统一视觉主题与浅色直播背景高对比适配',
  ],
  version: '2.0.0',
  manageComponent: async () => import('@/apps/obs-store/components/gift-board/GiftBoardViewer.vue'),
}
