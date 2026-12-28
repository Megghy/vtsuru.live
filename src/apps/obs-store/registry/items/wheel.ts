import { Sparkles as Sparkle24Regular } from 'lucide-vue-next'

import type { ObsComponentDefinition } from '../types'

export const wheelComponent: ObsComponentDefinition = {
  id: 'wheel',
  liveEvents: ['gift', 'sc', 'guard'],
  name: '分档抽奖与跑马灯转盘',
  shortDescription: '支持圆形大转盘与逐灯跑马灯双形态、T1–T10 金额分档入队、限量库存与积分奖励一键直发',
  description:
    '用于直播互动惩罚、歌回盲抽与分层福利抽奖的 OBS 组件。支持圆形转盘与九宫格跑马灯逐灯两种视觉形态，最多 10 个触发档位（单次或累计满额自动入队）、限量库存自动扣减与余量加权概率，并支持将中奖记录一键直发至 VTsuru 积分商城待领奖励或导出核销表。',
  category: 'interactive',
  status: 'ready',
  tags: ['大转盘', '跑马灯抽奖', '分档抽奖', '积分核销', '库存概率', '实时同步'],
  icon: Sparkle24Regular,
  obsPath: '/obs-store/wheel',
  requiresAccount: true,
  managePath: '/manage/obs-store?component=wheel',
  defaultResolution: { width: 480, height: 540, label: '标准方形 (480×540 px)' },
  supportedResolutions: [
    { width: 480, height: 540, label: '标准尺寸 (480×540 px)' },
    { width: 600, height: 660, label: '高清大图 (600×660 px)' },
    { width: 420, height: 420, label: '跑马灯方阵 (420×420 px)' },
  ],
  features: [
    '支持圆形物理阻尼转盘与九宫格跑马灯逐灯两种开奖形态，跨端同步落点与音效',
    '支持最多 10 个档位规则，按礼物/SC/上舰单次或累计满额及粉丝牌等级自动入队',
    '支持奖品限量库存自动扣减、按余量分配概率及惊喜大奖/优先核销分级标签',
    '内置中奖核销待办、CSV 导出与一键直发至 VTsuru 积分商城待领奖励',
  ],
  version: '2.0.0',
  manageComponent: async () => import('@/apps/obs-store/components/wheel/WheelViewer.vue'),
}
