import { ReceiptText } from 'lucide-vue-next'

import type { ObsComponentDefinition } from '../types'

export const giftReceiptComponent: ObsComponentDefinition = {
  id: 'gift-receipt',
  liveEvents: ['gift', 'sc', 'guard'],
  name: '心意小票机',
  shortDescription: '热敏打印机逐行吐纸动画，内置 3 套皮肤、分档贴纸、大额特别回执与本地收据册 PNG/JSON 导出',
  description:
    '模拟热敏收银打印机出票效果的互动礼物流水挂件。支持经典暖纸、晴昼诗帧票根与深岚虹彩长笺 3 套高定皮肤及 4 套色盘；可针对礼物、SC、大航海独立配置触发门槛，大额及提督/总督自动升级特别回执并支持按档位配图贴纸；本地完整保存收据册，支持高清长小票 PNG 与 JSON 备份导入导出。',
  category: 'interactive',
  status: 'ready',
  tags: ['心意小票', '热敏打印机', '礼物回执', '票根', 'SC记录', 'PNG导出'],
  icon: ReceiptText,
  obsPath: '/obs-store/gift-receipt',
  requiresAccount: true,
  managePath: '/manage/obs-store?component=gift-receipt',
  defaultResolution: { width: 500, height: 800, label: '竖版小票 (500×800 px)' },
  supportedResolutions: [
    { width: 500, height: 800, label: '竖版小票 (500×800 px)' },
    { width: 420, height: 960, label: '加长小票 (420×960 px)' },
  ],
  features: [
    '内置经典暖纸、晴昼诗帧演唱会票根、深岚虹彩棱镜长笺 3 套皮肤与 4 套色盘，支持浅色底适配与闲置自动收纸',
    '支持礼物 / SC / 大航海独立开关、金额门槛、忽略免费礼物及总督/提督/大额加框特别回执',
    '可按金额档位配置表情包/贴纸（支持上传与外链），与抬头、标语、合计栏、寄语等自定义文案共同印出',
    '本地 IndexedDB 留存完整收据册，一键导出高清长小票 PNG 以及 JSON 备份导入恢复',
  ],
  version: '1.0.0',
  manageComponent: async () => import('@/apps/obs-store/components/gift-receipt/GiftReceiptViewer.vue'),
}
