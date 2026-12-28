import { Keyboard } from 'lucide-vue-next'

import type { ObsComponentDefinition } from '../types'

export const giftTypewriterComponent: ObsComponentDefinition = {
  id: 'gift-typewriter',
  liveEvents: ['gift', 'sc', 'guard'],
  name: '礼物打字机',
  shortDescription: '复古机械滚筒逐字敲击播报，含 4 款皮肤、随机评语池、傲娇划改、连击 PS 续写与 SSR 稀有金箔纸',
  description:
    '复古机械滚筒打字机风格的互动礼物播报组件。内置奶油棉纸、复古双色、深夜黑金与薄荷方格 4 款机身皮肤，搭配合成机械敲击音效与评级红墨印章；支持按金额/关键词配置多条随机评语池、傲娇口误划改彩蛋、同观众连击 PS. 续写以及烫金流光 SSR 稀有限定纸。',
  category: 'interactive',
  status: 'ready',
  tags: ['礼物打字机', '复古手账', '随机评语', '傲娇彩蛋', '连击续写', 'SSR'],
  icon: Keyboard,
  obsPath: '/obs-store/gift-typewriter',
  requiresAccount: true,
  managePath: '/manage/obs-store?component=gift-typewriter',
  defaultResolution: { width: 560, height: 460, label: '标准画幅 (560×460 px)' },
  supportedResolutions: [
    { width: 560, height: 460, label: '标准画幅 (560×460 px)' },
    { width: 640, height: 520, label: '宽松画幅 (640×520 px)' },
  ],
  features: [
    '内置奶油棉纸、复古双色、深夜黑金、薄荷方格 4 款高定机身皮肤与浅色底自动适配',
    '按金额档位与礼物关键词匹配多条随机评语池、自定义贴纸与红墨评级印章',
    '支持傲娇错字划改彩蛋、同观众短时间连击 PS. 同纸续写与可调概率 SSR 金箔稀有纸',
    '内置 Web Audio 合成清脆机械敲击与归位铃声，无需额外音频素材',
  ],
  version: '1.0.0',
  manageComponent: async () => import('@/apps/obs-store/components/gift-typewriter/GiftTypewriterViewer.vue'),
}
